import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const derive = promisify(scrypt) as (p: string, s: string, n: number) => Promise<Buffer>;
export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt, 64)).toString("hex")}`;
}
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, "hex"));
}
export async function openSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + 7 * 86400_000);
  await db.session.create({ data: { userId, tokenHash: sha256(token), expiresAt } });
  (await cookies()).set("session", token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt,
    secure: process.env.NODE_ENV === "production",
  });
}
export async function requireUser() {
  const token = (await cookies()).get("session")?.value;
  const session = token
    ? await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } })
    : null;
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") redirect("/login");
  return session.user;
}
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/entreprises");
  return user;
}
