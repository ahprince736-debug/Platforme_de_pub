import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { changePassword } from "../actions";

export default async function Settings({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  const user = await requireUser();
  const { etat } = await searchParams;
  return (
    <main>
      <p><Link href="/entreprises">Toutes les entreprises</Link></p>
      <h1>Paramètres</h1>
      <p>{user.fullName}, {user.email}</p>
      {etat && <p role="status">{etat === "ok" ? "Mot de passe modifié." : "Vérifiez le mot de passe actuel. Le nouveau doit avoir 12 caractères minimum."}</p>}
      <form action={changePassword}>
        <label>Mot de passe actuel <input name="current" type="password" required /></label>
        <label>Nouveau mot de passe <input name="next" type="password" minLength={12} required /></label>
        <button>Modifier le mot de passe</button>
      </form>
    </main>
  );
}
