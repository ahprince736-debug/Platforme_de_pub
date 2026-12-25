import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { companyScope } from "@/lib/access";
import { checkTarget } from "../actions";

const labels = { READY: "prêt", IN_PROGRESS: "en cours", PUBLISHED: "publié", FAILED: "échec", ACTION_REQUIRED: "action requise", UNKNOWN: "résultat inconnu" };

export default async function History({ searchParams }: {
  searchParams: Promise<Record<"entreprise" | "auteur" | "reseau" | "statut" | "du" | "au", string | undefined>>;
}) {
  const user = await requireUser();
  const q = await searchParams;
  const reseau = (["FACEBOOK", "INSTAGRAM"] as const).find((v) => v === q.reseau);
  const statut = (Object.keys(labels) as (keyof typeof labels)[]).find((v) => v === q.statut);
  const day = (v: string | undefined, time: string) => (v && !isNaN(Date.parse(v)) ? new Date(`${v}T${time}+01:00`) : undefined);
  const companies = await db.company.findMany({ where: companyScope(user), orderBy: { name: "asc" } });
  const authors = await db.user.findMany({ where: { publications: { some: { company: companyScope(user) } } }, select: { id: true, fullName: true } });
  const items = await db.publication.findMany({
    where: {
      company: companyScope(user), companyId: q.entreprise || undefined, createdById: q.auteur || undefined,
      createdAt: { gte: day(q.du, "00:00:00"), lte: day(q.au, "23:59:59") },
      targets: { some: { platform: reseau, status: statut } },
    }, orderBy: { createdAt: "desc" }, take: 50,
    include: { company: true, createdBy: { select: { fullName: true } }, targets: true },
  });
  return (
    <main>
      <p><Link href="/entreprises">Toutes les entreprises</Link></p>
      <h1>Historique</h1>
      <form>
        <label>Entreprise <select name="entreprise" defaultValue={q.entreprise}><option value="">Toutes</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Auteur <select name="auteur" defaultValue={q.auteur}><option value="">Tous</option>{authors.map((a) => <option key={a.id} value={a.id}>{a.fullName}</option>)}</select></label>
        <label>Réseau <select name="reseau" defaultValue={q.reseau}><option value="">Tous</option><option>FACEBOOK</option><option>INSTAGRAM</option></select></label>
        <label>Statut <select name="statut" defaultValue={q.statut}><option value="">Tous</option>{Object.entries(labels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Du <input type="date" name="du" defaultValue={q.du} /></label>
        <label>Au <input type="date" name="au" defaultValue={q.au} /></label>
        <button>Filtrer</button>
      </form>
      {items.length === 0 && <p>Aucune publication.</p>}
      {items.map((p) => (
        <section key={p.id}>
          <h2>{p.company.name}</h2>
          <p>{p.createdAt.toLocaleString("fr-FR", { timeZone: "Africa/Porto-Novo" })}, par {p.createdBy.fullName}</p>
          <p>{p.caption}</p>
          {p.targets.map((t) => (
            <div key={t.id}>
              <p>{t.platform} : {labels[t.status]} {t.safeErrorMessage}</p>
              {t.platform === "INSTAGRAM" && t.status === "IN_PROGRESS" && (
                <form action={checkTarget.bind(null, t.id)}><button>Vérifier et terminer</button></form>
              )}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
