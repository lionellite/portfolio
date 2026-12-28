import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COOKIE_NAME } from "../shared/const";
import {
  ADMIN_OPEN_ID,
  authenticateRequest,
  createAdminSessionToken,
  hashPassword,
  resetLoginRateLimiter,
  verifyAdminCredentials,
} from "./_core/auth";
import type { TrpcContext } from "./_core/context";
import { ENV } from "./_core/env";
import { appRouter } from "./routers";

type SetCookieCall = {
  name: string;
  value: string;
  options: Record<string, unknown>;
};

function createLoginContext(ip = "203.0.113.10") {
  const cookies: SetCookieCall[] = [];
  const ctx: TrpcContext = {
    user: null,
    req: {
      ip,
      protocol: "https",
      headers: { "x-forwarded-proto": "https" },
    } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => {
        cookies.push({ name, value, options });
      },
      clearCookie: () => undefined,
    } as TrpcContext["res"],
  };
  return { ctx, cookies };
}

describe("authentification locale admin", () => {
  const snapshot = {
    adminEmail: ENV.adminEmail,
    adminPassword: ENV.adminPassword,
    adminPasswordHash: ENV.adminPasswordHash,
    adminName: ENV.adminName,
    cookieSecret: ENV.cookieSecret,
  };

  beforeEach(() => {
    resetLoginRateLimiter();
    ENV.adminEmail = "admin@example.com";
    ENV.adminPassword = "super-secret-password";
    ENV.adminPasswordHash = "";
    ENV.adminName = "Lionel Admin";
    ENV.cookieSecret = "test-jwt-secret-key-at-least-32-chars";
  });

  afterEach(() => {
    resetLoginRateLimiter();
    Object.assign(ENV, snapshot);
  });

  it("signale auth.status.configured = false si les variables manquent", async () => {
    ENV.adminPassword = "";
    const { ctx } = createLoginContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.auth.status()).resolves.toEqual({ configured: false });
    await expect(
      caller.auth.login({ email: "admin@example.com", password: "x" })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("connecte l’admin, pose un cookie HttpOnly SameSite=Lax et valide la session JWT", async () => {
    const { ctx, cookies } = createLoginContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.auth.login({
      email: "ADMIN@example.com",
      password: "super-secret-password",
    });

    expect(result.user).toMatchObject({
      openId: ADMIN_OPEN_ID,
      email: "admin@example.com",
      name: "Lionel Admin",
      role: "admin",
    });
    expect(cookies).toHaveLength(1);
    expect(cookies[0]?.name).toBe(COOKIE_NAME);
    expect(cookies[0]?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
    });

    const authenticated = await authenticateRequest({
      headers: { cookie: `${COOKIE_NAME}=${cookies[0]?.value}` },
    } as TrpcContext["req"]);
    expect(authenticated).toMatchObject({
      openId: ADMIN_OPEN_ID,
      email: "admin@example.com",
      role: "admin",
    });
  });

  it("prend en charge un mot de passe haché scrypt dans ADMIN_PASSWORD_HASH", () => {
    ENV.adminPassword = "";
    ENV.adminPasswordHash = hashPassword("hashed-secret-123");
    expect(verifyAdminCredentials("admin@example.com", "hashed-secret-123")).toBe(true);
    expect(verifyAdminCredentials("admin@example.com", "wrong")).toBe(false);
  });

  it("rejette les mauvais identifiants et limite les tentatives répétées", async () => {
    const { ctx } = createLoginContext("198.51.100.7");
    const caller = appRouter.createCaller(ctx);

    for (let i = 0; i < 10; i++) {
      await expect(
        caller.auth.login({ email: "admin@example.com", password: "wrong" })
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }

    await expect(
      caller.auth.login({ email: "admin@example.com", password: "super-secret-password" })
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("rejette un jeton JWT falsifié", async () => {
    const token = await createAdminSessionToken({
      email: "admin@example.com",
      name: "Lionel",
    });
    const tampered = `${token.slice(0, -2)}xx`;
    const authenticated = await authenticateRequest({
      headers: { cookie: `${COOKIE_NAME}=${tampered}` },
    } as TrpcContext["req"]);
    expect(authenticated).toBeNull();
  });
});
