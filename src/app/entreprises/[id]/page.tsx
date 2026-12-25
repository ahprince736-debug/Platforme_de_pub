import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { disconnect, updateCompany } from "../../actions";

export default async function CompanyPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ meta?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const { meta } = await searchParams;
  const isAdmin = user.role === "ADMIN";
  const company = await db.company.findFirst({
    where: { id, ...(isAdmin ? {} : { status: "ACTIVE", members: { some: { userId: user.id, status: "ACTIVE" } } }) },
    include: { socialAccounts: { select: { id: true, platform: true, accountName: true, status: true } } },
  });
  if (!company) notFound();
  return (
    <main>
      <p><Link href="/entreprises">Toutes les entreprises</Link></p>
      <h1>{company.name}</h1>
      {meta && <p role="status">{meta === "ok" ? "Compte connecté." : "La connexion a échoué. Vérifiez l’ID de la Page et les autorisations."}</p>}
      {company.status === "ACTIVE" && <p><Link href={`/entreprises/${company.id}/publier`}>Nouvelle publication</Link></p>}
      <h2>Comptes sociaux</h2>
      {company.socialAccounts.length === 0 && <p>Aucun compte connecté.</p>}
      <ul>{company.socialAccounts.map((a) => <li key={a.id}>{a.platform} : {a.accountName} ({a.status})
        {isAdmin && a.status === "CONNECTED" && <form action={disconnect.bind(null, a.id)}><button>Déconnecter</button></form>}</li>)}</ul>
      {isAdmin && (
        <>
          <form action="/api/meta/connect">
            <input type="hidden" name="companyId" value={company.id} />
            <label>ID de la Page Facebook <input name="pageId" inputMode="numeric" pattern="[0-9]+" required /></label>
            <button>Connecter Facebook et Instagram</button>
          </form>
          <p><a href={`/api/export/${company.id}`}>Exporter les données</a></p>
          <h2>Fiche</h2>
          <form action={updateCompany.bind(null, company.id)}>
            <label>Nom commercial <input name="name" defaultValue={company.name} required /></label>
            <label>Nom légal <input name="legalName" defaultValue={company.legalName ?? ""} /></label>
            <label>Description <input name="description" defaultValue={company.description ?? ""} /></label>
            <label>Coordonnées <input name="contactInfo" defaultValue={company.contactInfo ?? ""} /></label>
            <label>Archiver <input type="checkbox" name="archived" defaultChecked={company.status === "ARCHIVED"} /></label>
            <button>Enregistrer la fiche</button>
          </form>
        </>
      )}
    </main>
  );
}
