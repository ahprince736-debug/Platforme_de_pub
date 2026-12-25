import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { disableUser, enableUser, setMembership } from "../actions";
import { InviteForm, ResetForm } from "./invite-form";

export default async function Team() {
  await requireAdmin();
  const [users, companies] = await Promise.all([
    db.user.findMany({
      where: { role: "COLLABORATOR" },
      include: { memberships: { where: { status: "ACTIVE" }, include: { company: true } } },
    }),
    db.company.findMany({ where: { status: "ACTIVE" } }),
  ]);
  const status = { ACTIVE: "actif", INVITED: "invitation en attente", DISABLED: "désactivé" };
  return (
    <main>
      <h1>Équipe</h1>
      <p><Link href="/entreprises">Voir les entreprises</Link></p>
      <InviteForm />
      {users.map((u) => (
        <section key={u.id}>
          <h2>{u.fullName} ({status[u.status]})</h2>
          <p>Entreprises : {u.memberships.map((m) => m.company.name).join(", ") || "aucune"}</p>
          <form action={setMembership}>
            <input type="hidden" name="userId" value={u.id} />
            <label>Entreprise
              <select name="companyId" required>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <button name="intent" value="add">Attribuer</button>
            <button name="intent" value="remove">Retirer</button>
          </form>
          {u.status !== "DISABLED" && <ResetForm userId={u.id} />}
          {u.status !== "DISABLED" && (
            <form action={disableUser}>
              <input type="hidden" name="userId" value={u.id} />
              <button>Désactiver le compte</button>
            </form>
          )}
          {u.status === "DISABLED" && (
            <form action={enableUser}>
              <input type="hidden" name="userId" value={u.id} />
              <button>Réactiver le compte</button>
            </form>
          )}
        </section>
      ))}
    </main>
  );
}
