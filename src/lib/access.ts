import type { User } from "@/generated/prisma/client";
import { db } from "./db";

export const companyScope = (user: User) =>
  user.role === "ADMIN" ? {} : { status: "ACTIVE" as const, members: { some: { userId: user.id, status: "ACTIVE" as const } } };

export const activeCompany = (user: User, id: string) =>
  db.company.findFirst({ where: { AND: [{ id, status: "ACTIVE" }, companyScope(user)] } });
