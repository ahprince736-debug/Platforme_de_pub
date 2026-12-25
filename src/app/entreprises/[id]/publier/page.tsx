import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeCompany } from "@/lib/access";
import { PublishForm } from "./form";

export const maxDuration = 60;

export default async function Publish({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const company = await activeCompany(user, (await params).id);
  if (!company) notFound();
  const accounts = await db.socialAccount.findMany({ where: { companyId: company.id, status: "CONNECTED", platform: { not: "TIKTOK" } } });
  return (
    <main>
      <h1>Publier pour {company.name}</h1>
      {accounts.length === 0
        ? <p>Aucun compte connecté. Demandez à l’administrateur d’en connecter un.</p>
        : <PublishForm companyId={company.id} companyName={company.name}
            accounts={accounts.map((a) => ({ id: a.id, label: `${a.platform} : ${a.accountName}` }))} />}
    </main>
  );
}
