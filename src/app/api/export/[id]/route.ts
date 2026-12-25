import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const company = await db.company.findUnique({
    where: { id },
    include: {
      socialAccounts: { select: { platform: true, accountName: true, externalAccountId: true, scopes: true, status: true } },
      publications: { include: { targets: true } },
      auditLogs: true,
    },
  });
  if (!company) return new Response("Introuvable", { status: 404 });
  const json = JSON.stringify(company, (_k, v) => (typeof v === "bigint" ? Number(v) : v), 2);
  return new Response(json, { headers: {
    "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="entreprise.json"', "Cache-Control": "no-store",
  } });
}
