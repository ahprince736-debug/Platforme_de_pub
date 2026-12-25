import { login } from "../actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return (
    <main>
      <h1>Connexion</h1>
      {erreur && <p role="alert">E-mail ou mot de passe incorrect.</p>}
      <form action={login}>
        <label>E-mail <input name="email" type="email" required /></label>
        <label>Mot de passe <input name="password" type="password" required /></label>
        <button>Se connecter</button>
      </form>
      <p>Mot de passe oublié ? Demandez un lien à votre administrateur.</p>
    </main>
  );
}
