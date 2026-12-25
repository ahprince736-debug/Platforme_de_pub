import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { newToken, requireAdmin, sha256 } from "@/lib/auth";
import { dialogUrl } from "@/lib/meta";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  const companyId = req.nextUrl.searchParams.get("companyId") ?? "";
  const pageId = req.nextUrl.searchParams.get("pageId")?.trim() ?? "";
  const company = await db.company.findFirst({ where: { id: companyId, status: "ACTIVE" } });
  if (!company || !/^\d+$/.test(pageId)) redirect("/entreprises");
  const state = newToken();
  await db.oAuthState.create({ data: {
    userId: admin.id, companyId, platform: "FACEBOOK", stateHash: sha256(state),
    expiresAt: new Date(Date.now() + 600_000),
  } });
  (await cookies()).set("meta_page", pageId, {
    httpOnly: true, sameSite: "lax", maxAge: 600, secure: process.env.NODE_ENV === "production",
  });
  redirect(dialogUrl(state));
}
