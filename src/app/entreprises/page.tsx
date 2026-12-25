import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createCompany, logout } from "../actions";

export default async function Companies() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const companies = await db.company.findMany({
    where: isAdmin ? {} : { status: "ACTIVE", members: { some: { userId: user.id, status: "ACTIVE" } } },
    orderBy: { name: "asc" },
  });
  return (
    <main>
      <h1>Entreprises</h1>
      <p><Link href="/parametres">Paramètres</Link> | <Link href="/tableau-de-bord">Tableau de bord</Link> | <Link href="/historique">Historique</Link></p>
      {isAdmin && <p><Link href="/equipe">Gérer l’équipe</Link></p>}
      {companies.length === 0 && <p>Aucune entreprise pour le moment.</p>}
      <ul>{companies.map((c) => <li key={c.id}><Link href={`/entreprises/${c.id}`}>{c.name}</Link></li>)}</ul>
      {isAdmin && (
        <form action={createCompany}>
          <label>Nom de l’entreprise <input name="name" required /></label>
          <button>Ajouter l’entreprise</button>
        </form>
      )}
      <form action={logout}><button>Se déconnecter</button></form>
    </main>
  );
}
