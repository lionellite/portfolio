import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { clearAdminSession, createAdminSession, hashAdminPassword, isRateLimited, isValidAdminSession, recordFailedAttempt, setAdminPasswordHash, verifyAdminPassword } from "./localAuth";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.post("/api/admin/login", async (req, res) => {
    const key = String(req.ip ?? "unknown");
    if (isRateLimited(key)) { res.status(429).json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }); return; }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!password || !(await verifyAdminPassword(password))) { recordFailedAttempt(key); res.status(401).json({ error: "Mot de passe incorrect." }); return; }
    createAdminSession(res, req); res.json({ success: true });
  });
  app.post("/api/admin/logout", (_req, res) => { clearAdminSession(res); res.json({ success: true }); });
  app.post("/api/admin/password", async (req, res) => {
    if (!isValidAdminSession(req)) { res.status(401).json({ error: "Session administrateur requise." }); return; }
    const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (newPassword.length < 14) { res.status(400).json({ error: "Le nouveau mot de passe doit contenir au moins 14 caractères." }); return; }
    if (!(await verifyAdminPassword(currentPassword))) { res.status(401).json({ error: "Mot de passe actuel incorrect." }); return; }
    await setAdminPasswordHash(hashAdminPassword(newPassword)); res.json({ success: true });
  });
  app.get("/api/health", (_req, res) => { res.status(200).json({ ok: true, service: "portfolio-api" }); });
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
