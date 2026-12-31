import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../utils/ApiError.js";

const mockUsers = new Map();
const refreshLifetime = parseDuration(env.jwtRefreshExpiresIn);
if (env.adminEmail && env.adminPassword) {
  mockUsers.set(env.adminEmail.toLowerCase(), {
    id: "admin-local",
    name: "Administrator",
    email: env.adminEmail.toLowerCase(),
    passwordHash: await bcrypt.hash(env.adminPassword, 12),
    role: "ADMIN"
  });
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function refreshTokenExpiresAt() {
  return new Date(Date.now() + refreshLifetime);
}

function parseDuration(value) {
  const match = /^([1-9]\d*)(ms|s|m|h|d)$/.exec(value);
  if (!match) throw new Error("JWT_REFRESH_EXPIRES_IN must be a duration such as 15m or 7d");
  const units = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return Number(match[1]) * units[match[2]];
}

function signPair(user) {
  const accessToken = jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
  const refreshToken = randomUUID();
  return { accessToken, refreshToken };
}

async function findUser(email) {
  if (env.databaseMode === "postgres") {
    return prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  }
  return mockUsers.get(email.toLowerCase());
}

export const authService = {
  async register(payload) {
    const email = payload.email.toLowerCase();
    if (await findUser(email)) throw new ApiError(409, "Email already registered");
    const passwordHash = await bcrypt.hash(payload.password, 12);
    let user;
    if (env.databaseMode === "postgres") {
      try {
        user = await prisma.user.create({
          data: { name: payload.name, email, phone: payload.phone, passwordHash, role: "USER" }
        });
      } catch (error) {
        if (error.code === "P2002") throw new ApiError(409, "Email already registered");
        throw error;
      }
    } else {
      user = { id: randomUUID(), name: payload.name, email, phone: payload.phone, passwordHash, role: "USER" };
    }
    if (env.databaseMode !== "postgres") mockUsers.set(email, user);
    const pair = signPair(user);
    if (env.databaseMode === "postgres") {
      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(pair.refreshToken),
          expiresAt: refreshTokenExpiresAt()
        }
      });
    }
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role }, ...pair };
  },

  async login(payload) {
    const user = await findUser(payload.email);
    if (!user) throw new ApiError(401, "Invalid email or password");
    if (!(await bcrypt.compare(payload.password, user.passwordHash))) {
      throw new ApiError(401, "Invalid email or password");
    }
    const pair = signPair(user);
    if (env.databaseMode === "postgres") {
      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(pair.refreshToken),
          expiresAt: refreshTokenExpiresAt()
        }
      });
    }
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role }, ...pair };
  },

  async me(userId) {
    const user = env.databaseMode === "postgres"
      ? await prisma.user.findUnique({ where: { id: userId } })
      : [...mockUsers.values()].find((item) => item.id === userId);
    if (!user) throw new ApiError(404, "User not found");
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  },

  async refresh(refreshToken) {
    if (!refreshToken) throw new ApiError(400, "Refresh token is required");
    if (env.databaseMode !== "postgres") throw new ApiError(501, "Refresh tokens require PostgreSQL mode");
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(refreshToken) } });
    if (!record || record.revokedAt || record.expiresAt <= new Date()) {
      throw new ApiError(401, "Refresh token is invalid or expired");
    }
    const user = await prisma.user.findUnique({ where: { id: record.userId } });
    if (!user) throw new ApiError(401, "Refresh token is invalid");
    const pair = signPair(user);
    await prisma.$transaction(async (tx) => {
      const rotation = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { revokedAt: new Date(), replacedBy: hashToken(pair.refreshToken) }
      });
      if (rotation.count !== 1) throw new ApiError(401, "Refresh token is invalid or expired");
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(pair.refreshToken),
          expiresAt: refreshTokenExpiresAt()
        }
      });
    });
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role }, ...pair };
  },

  async logout(refreshToken) {
    if (!refreshToken) return;
    if (env.databaseMode === "postgres") {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
  }
};
