import crypto from "node:crypto";
import { COOKIE_NAME } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";

export const ADMIN_OPEN_ID = "admin-local";
export const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const failedAttempts = new Map<string, number[]>();

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function safeEqualText(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function verifyScryptHash(password: string, encodedHash: string): boolean {
  const parts = encodedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, "hex");
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(password, salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function isLocalAuthConfigured(): boolean {
  const hasPassword = Boolean(
    ENV.adminPassword.trim() || ENV.adminPasswordHash.trim()
  );
  return Boolean(ENV.adminEmail.trim() && hasPassword && ENV.cookieSecret.trim());
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  if (!isLocalAuthConfigured()) return false;

  const normalizedInputEmail = email.trim().toLowerCase();
  const normalizedExpectedEmail = ENV.adminEmail.trim().toLowerCase();
  const emailMatches = safeEqualText(normalizedInputEmail, normalizedExpectedEmail);

  let passwordMatches = false;
  if (ENV.adminPasswordHash.trim()) {
    passwordMatches = verifyScryptHash(password, ENV.adminPasswordHash.trim());
  } else if (ENV.adminPassword) {
    passwordMatches = safeEqualText(password, ENV.adminPassword);
  }

  return emailMatches && passwordMatches;
}

function pruneAttempts(key: string, now: number): number[] {
  const recent = (failedAttempts.get(key) ?? []).filter(
    timestamp => now - timestamp < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length === 0) {
    failedAttempts.delete(key);
  } else {
    failedAttempts.set(key, recent);
  }
  return recent;
}

export function isRateLimited(key: string): boolean {
  return pruneAttempts(key, Date.now()).length >= RATE_LIMIT_MAX_ATTEMPTS;
}

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const recent = pruneAttempts(key, now);
  recent.push(now);
  failedAttempts.set(key, recent);
}

export function clearFailedLogins(key: string): void {
  failedAttempts.delete(key);
}

export function resetLoginRateLimiter(): void {
  failedAttempts.clear();
}

function getSecretKey(): Uint8Array {
  if (!ENV.cookieSecret.trim()) {
    throw new Error("JWT_SECRET is not configured");
  }
  return new TextEncoder().encode(ENV.cookieSecret);
}

export async function createAdminSessionToken(params: {
  openId?: string;
  email: string;
  name: string;
  expiresInMs?: number;
}): Promise<string> {
  const expiresInMs = params.expiresInMs ?? ADMIN_SESSION_TTL_MS;
  const expirationSeconds = Math.floor((Date.now() + expiresInMs) / 1000);

  return new SignJWT({
    role: "admin",
    email: params.email,
    name: params.name,
    loginMethod: "password",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(params.openId ?? ADMIN_OPEN_ID)
    .setIssuedAt()
    .setExpirationTime(expirationSeconds)
    .sign(getSecretKey());
}

export async function verifyAdminSessionToken(token: string): Promise<{
  openId: string;
  email: string;
  name: string;
  role: "admin";
} | null> {
  if (!token || !ENV.cookieSecret.trim()) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    const openId = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    const name = typeof payload.name === "string" ? payload.name : "";
    const role = payload.role;

    if (!openId || !email || role !== "admin") {
      return null;
    }

    return {
      openId,
      email,
      name: name || ENV.adminName || "Admin",
      role: "admin",
    };
  } catch {
    return null;
  }
}

export function extractSessionToken(req: Request): string | null {
  const cookies = parseCookieHeader(req.headers.cookie ?? "");
  const cookieToken = cookies[COOKIE_NAME];
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

export async function upsertOrBuildAdminUser(params: {
  email: string;
  name: string;
}): Promise<User> {
  const now = new Date();
  const fallbackUser: User = {
    id: 0,
    openId: ADMIN_OPEN_ID,
    name: params.name,
    email: params.email,
    loginMethod: "password",
    role: "admin",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };

  try {
    const database = await db.getDb();
    if (!database) return fallbackUser;

    await db.upsertUser({
      openId: ADMIN_OPEN_ID,
      name: params.name,
      email: params.email,
      loginMethod: "password",
      role: "admin",
      lastSignedIn: now,
    });
    const persisted = await db.getUserByOpenId(ADMIN_OPEN_ID);
    if (persisted) {
      return { ...persisted, role: "admin" };
    }
  } catch (error) {
    console.warn("[Auth] Database unavailable during admin upsert; continuing with signed JWT session:", error);
  }

  return fallbackUser;
}

export async function authenticateRequest(req: Request): Promise<User | null> {
  const token = extractSessionToken(req);
  if (!token) return null;

  const session = await verifyAdminSessionToken(token);
  if (!session) return null;

  try {
    const persisted = await db.getUserByOpenId(session.openId);
    if (persisted) {
      return { ...persisted, role: "admin" };
    }
  } catch (error) {
    console.warn("[Auth] Database lookup skipped for admin session:", error);
  }

  const now = new Date();
  return {
    id: 0,
    openId: session.openId,
    name: session.name,
    email: session.email,
    loginMethod: "password",
    role: "admin",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
}
