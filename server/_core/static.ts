import express, { type Express } from "express";
import fs from "fs";
import path from "path";

const STATIC_ASSET_EXT_RE =
  /\.(?:css|js|mjs|cjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|otf|json|txt|xml|webmanifest)$/i;

function resolveDistPublicPath(): string {
  const candidates = [
    path.resolve(import.meta.dirname, "public"),
    path.resolve(import.meta.dirname, "../..", "dist", "public"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "index.html"))) {
      return candidate;
    }
  }

  return candidates[0];
}

export function serveStatic(app: Express) {
  const distPath = resolveDistPublicPath();
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // Serve hashed build assets with long-term caching; missing files fall through to the 404 handler below
  app.use(
    "/assets",
    express.static(path.join(distPath, "assets"), {
      fallthrough: true,
      immutable: true,
      maxAge: "1y",
    })
  );

  // Serve remaining public static files (favicon, robots, etc.)
  app.use(
    express.static(distPath, {
      index: false,
      maxAge: "1h",
    })
  );

  // Never fall back to index.html for missing API endpoints or static asset files
  app.use("*", (req, res) => {
    const pathname = req.originalUrl.split("?")[0] ?? "/";
    if (
      pathname.startsWith("/api/") ||
      pathname.startsWith("/assets/") ||
      STATIC_ASSET_EXT_RE.test(pathname)
    ) {
      res.status(404).type("text/plain").send("Not Found");
      return;
    }

    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
