"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { checkPassword, hashPassword, newToken, openSession, requireAdmin, requireUser, sha256 } from "@/lib/auth";
import { activeCompany, companyScope } from "@/lib/access";
import { checkMedia, completeInstagram, sendTarget } from "@/lib/publish";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function login(f: FormData) {
  // sur Vercel, x-forwarded-for est renseigné par la plateforme
  const ipHash = sha256((await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local");
  const since = new Date(Date.now() - 15 * 60_000);
  if ((await db.loginAttempt.count({ where: { ipHash, createdAt: { gt: since } } })) >= 20) redirect("/login?erreur=1");
  const user = await db.user.findUnique({ where: { email: text(f, "email").toLowerCase() } });
  const locked = !!user?.lockedUntil && user.lockedUntil > new Date();
  const ok = !locked && user?.status === "ACTIVE" && user.passwordHash
    && (await checkPassword(String(f.get("password")), user.passwordHash));
  if (!user || !ok) {
    await db.loginAttempt.create({ data: { ipHash } });
    if (user) await db.auditLog.create({ data: { actorUserId: user.id, action: "login.failure", targetType: "user", targetId: user.id } });
    if (user && !locked) {
      const { failedLogins } = await db.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
      if (failedLogins >= 5) await db.user.update({
        where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) },
      });
    }
    redirect("/login?erreur=1");
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await openSession(user.id);
  redirect("/entreprises");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get("session")?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete("session");
  redirect("/login");
}

export async function invite(_: string, f: FormData) {
  await requireAdmin();
  const email = text(f, "email").toLowerCase();
  const fullName = text(f, "fullName");
  if (!email || !fullName) return "Nom et e-mail obligatoires.";
  if (await db.user.findUnique({ where: { email } })) return "Cet e-mail existe déjà.";
  const token = newToken();
  await db.user.create({
    data: { email, fullName, tokens: { create: {
      type: "INVITATION", tokenHash: sha256(token), expiresAt: new Date(Date.now() + 48 * 3600_000),
    } } },
  });
  revalidatePath("/equipe");
  return `Lien à transmettre (valable 48 h) : /invitation/${token}`;
}

export async function acceptInvitation(token: string, f: FormData) {
  const password = String(f.get("password"));
  if (password.length < 12) redirect(`/invitation/${token}?erreur=1`);
  const found = await db.userToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!found || found.usedAt || found.expiresAt < new Date()
    || found.user.status === "DISABLED") redirect("/login");
  const used = await db.userToken.updateMany({ where: { id: found.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!used.count) redirect("/login");
  await db.user.update({
    where: { id: found.userId },
    data: { status: "ACTIVE", passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null },
  });
  await db.session.deleteMany({ where: { userId: found.userId }
  });
  await openSession(found.userId);
  redirect("/entreprises");
}

export async function createCompany(f: FormData) {
  const admin = await requireAdmin();
  const name = text(f, "name");
  if (name) await db.company.create({ data: { name, createdById: admin.id } });
  revalidatePath("/entreprises");
}

export async function setMembership(f: FormData) {
  const admin = await requireAdmin();
  const userId = text(f, "userId");
  const companyId = text(f, "companyId");
  const status = f.get("intent") === "remove" ? "REVOKED" as const : "ACTIVE" as const;
  await db.$transaction([
    db.companyMember.upsert({
      where: { userId_companyId: { userId, companyId } },
      create: { userId, companyId, status, assignedById: admin.id },
      update: { status, assignedById: admin.id, assignedAt: new Date() },
    }),
    db.auditLog.create({ data: {
      actorUserId: admin.id, companyId, action: `membership.${status}`, targetType: "user", targetId: userId,
    } }),
  ]);
  revalidatePath("/equipe");
}

export async function disableUser(f: FormData) {
  const admin = await requireAdmin();
  const id = text(f, "userId");
  if (id === admin.id) return;
  await db.$transaction([
    db.user.update({ where: { id }, data: { status: "DISABLED" } }),
    db.session.deleteMany({ where: { userId: id } }),
    db.userToken.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: new Date() } }),
    db.auditLog.create({ data: { actorUserId: admin.id, action: "user.disable", targetType: "user", targetId: id } }),
  ]);
  revalidatePath("/equipe");
}

export async function resetLink(_: string, f: FormData) {
  await requireAdmin();
  const userId = text(f, "userId");
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status === "DISABLED") return "Compte indisponible.";
  const token = newToken();
  await db.userToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  await db.userToken.create({ data: {
    userId, type: user.status === "INVITED" ? "INVITATION" : "PASSWORD_RESET",
    tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000),
  } });
  return `Lien valable 1 h : /invitation/${token}`;
}

export async function updateCompany(id: string, f: FormData) {
  await requireAdmin();
  const name = text(f, "name");
  if (!name) return;
  await db.company.update({ where: { id }, data: {
    name, legalName: text(f, "legalName") || null, description: text(f, "description") || null,
    contactInfo: text(f, "contactInfo") || null,
    status: f.get("archived") ? "ARCHIVED" : "ACTIVE",
  } });
  revalidatePath(`/entreprises/${id}`);
}

export async function publish(f: FormData) {
  const user = await requireUser();
  const companyId = text(f, "companyId");
  const caption = text(f, "caption");
  const key = `${user.id}:${text(f, "key")}`;
  const ids = f.getAll("account").map(String);
  if (!(await activeCompany(user, companyId)) || !caption || caption.length > 2200 || !ids.length) throw new Error("Demande invalide");
  if (await db.publication.findUnique({ where: { idempotencyKey: key } })) redirect("/historique");
  const accounts = await db.socialAccount.findMany({ where: { id: { in: ids }, companyId, status: "CONNECTED", platform: { in: ["FACEBOOK", "INSTAGRAM"] } } });
  if (accounts.length !== ids.length) throw new Error("Compte indisponible");
  const media = await checkMedia(text(f, "url"), companyId);
  const publication = await db.publication.create({
    data: {
      companyId, createdById: user.id, idempotencyKey: key, caption,
      mediaOriginalName: text(f, "name"), mediaMimeType: media.mime, mediaSize: media.size,
      tempMedia: { create: { storageKey: media.url, verifiedAt: new Date(), expiresAt: new Date(Date.now() + 86400_000) } },
      targets: { create: accounts.map((a) => ({ socialAccount: { connect: { id_companyId: { id: a.id, companyId } } }, platform: a.platform })) },
    },
    include: { targets: true },
  });
  await db.auditLog.create({ data: { actorUserId: user.id, companyId, action: "publication.create", targetType: "publication", targetId: publication.id } });
  await Promise.all(publication.targets.map((t) => sendTarget(t.id)));
  redirect("/historique");
}

export async function checkTarget(id: string) {
  const user = await requireUser();
  const found = await db.publicationTarget.findFirst({ where: { id, publication: { company: companyScope(user) } } });
  if (found) await completeInstagram(id);
  revalidatePath("/historique");
}

export async function disconnect(id: string) {
  const admin = await requireAdmin();
  const a = await db.socialAccount.update({ where: { id }, data: { status: "DISCONNECTED", encryptedAccessToken: null } });
  await db.auditLog.create({ data: { actorUserId: admin.id, companyId: a.companyId, action: "social.disconnect", targetType: "account", targetId: id } });
  revalidatePath(`/entreprises/${a.companyId}`);
}

export async function enableUser(f: FormData) {
  const admin = await requireAdmin();
  const id = text(f, "userId");
  const user = await db.user.findUniqueOrThrow({ where: { id } });
  if (user.status !== "DISABLED") return;
  await db.$transaction([
    db.user.update({ where: { id }, data: { status: user.passwordHash ? "ACTIVE" : "INVITED", failedLogins: 0, lockedUntil: null } }),
    db.auditLog.create({ data: { actorUserId: admin.id, action: "user.enable", targetType: "user", targetId: id } }),
  ]);
  revalidatePath("/equipe");
}

export async function changePassword(f: FormData) {
  const user = await requireUser();
  const next = String(f.get("next"));
  if (next.length < 12 || !(await checkPassword(String(f.get("current")), user.passwordHash!))) redirect("/parametres?etat=erreur");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  await db.session.deleteMany({ where: { userId: user.id } });
  await openSession(user.id);
  redirect("/parametres?etat=ok");
}
