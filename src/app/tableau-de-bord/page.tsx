import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { companyScope } from "@/lib/access";

export default async function Dashboard() {
  const user = await requireUser();
  const company = companyScope(user);
  const [companies, recent, failures, accounts] = await Promise.all([
    db.company.count({ where: company }),
    db.publication.findMany({ where: { company }, include: { company: true }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.publicationTarget.count({ where: { publication: { company }, status: { in: ["FAILED", "UNKNOWN"] } } }),
    db.socialAccount.findMany({ where: { company, status: { in: ["EXPIRED", "REVOKED"] } }, include: { company: true } }),
  ]);
  return (
    <main>
      <h1>Tableau de bord</h1>
      <p><Link href="/entreprises">Entreprises accessibles : {companies}</Link></p>
      <p><Link href="/historique">Envois en échec ou incertains : {failures}</Link></p>
      <h2>Comptes à reconnecter</h2>
      {accounts.length === 0 && <p>Aucun.</p>}
      <ul>{accounts.map((a) => <li key={a.id}><Link href={`/entreprises/${a.companyId}`}>{a.company.name} : {a.platform}</Link></li>)}</ul>
      <h2>Publications récentes</h2>
      {recent.length === 0 && <p>Aucune publication.</p>}
      <ul>{recent.map((p) => <li key={p.id}>{p.company.name} : {p.caption.slice(0, 80)}</li>)}</ul>
    </main>
  );
}
