import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, sha256 } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import { graph, redirectUri, scopes } from "@/lib/meta";

type Token = { access_token: string };
type Page = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username: string } };

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  const q = req.nextUrl.searchParams;
  const state = await db.oAuthState.findUnique({ where: { stateHash: sha256(q.get("state") ?? "") } });
  if (!state || state.userId !== admin.id || state.usedAt || state.expiresAt < new Date()) redirect("/entreprises");
  await db.oAuthState.update({ where: { id: state.id }, data: { usedAt: new Date() } });

  const back = `/entreprises/${state.companyId}`;
  const pageId = (await cookies()).get("meta_page")?.value;
  const code = q.get("code");
  if (!code || !pageId) redirect(`${back}?meta=refus`);

  let result = "ok";
  try {
    const app = { client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET! };
    const short = await graph<Token>("oauth/access_token", { ...app, code, redirect_uri: redirectUri() });
    const long = await graph<Token>("oauth/access_token", { ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
    const page = await graph<Page>(pageId, {
      fields: "id,name,access_token,instagram_business_account{id,username}", access_token: long.access_token,
    });
    const accounts = [{ platform: "FACEBOOK" as const, externalAccountId: page.id, accountName: page.name }];
    const ig = page.instagram_business_account;
    const all = ig ? [...accounts, { platform: "INSTAGRAM" as const, externalAccountId: ig.id, accountName: ig.username }] : accounts;
    for (const a of all) {
      const where = { platform_externalAccountId: { platform: a.platform, externalAccountId: a.externalAccountId } };
      const existing = await db.socialAccount.findUnique({ where });
      if (existing && existing.companyId !== state.companyId) throw new Error("Compte déjà lié à une autre entreprise");
      const data = { accountName: a.accountName, encryptedAccessToken: encrypt(page.access_token), scopes, status: "CONNECTED" as const };
      await db.socialAccount.upsert({ where, create: { ...a, ...data, companyId: state.companyId }, update: data });
    }
    await db.auditLog.create({ data: {
      actorUserId: admin.id, companyId: state.companyId, action: "social.connect", targetType: "page", targetId: page.id,
    } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Erreur Meta");
    result = "erreur";
  }
  redirect(`${back}?meta=${result}`);
}
