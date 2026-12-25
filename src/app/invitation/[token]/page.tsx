import { acceptInvitation } from "../../actions";

export default async function Invitation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main>
      <h1>Choisir votre mot de passe</h1>
      <form action={acceptInvitation.bind(null, token)}>
        <label>Mot de passe (12 caractères minimum)
          <input name="password" type="password" minLength={12} required />
        </label>
        <button>Enregistrer le mot de passe</button>
      </form>
    </main>
  );
}
