import "dotenv/config";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error("Définir ADMIN_EMAIL et ADMIN_PASSWORD (12 caractères minimum) dans .env");
}
await db.user.create({ data: {
  email: ADMIN_EMAIL.toLowerCase(), fullName: "Administrateur", role: "ADMIN", status: "ACTIVE",
  passwordHash: await hashPassword(ADMIN_PASSWORD),
} });
console.log("Administrateur créé.");
await db.$disconnect();
