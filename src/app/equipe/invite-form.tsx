"use client";
import { useActionState } from "react";
import { invite, resetLink } from "../actions";

export function InviteForm() {
  const [message, action, pending] = useActionState(invite, "");
  return (
    <form action={action}>
      <label>Nom complet <input name="fullName" required /></label>
      <label>E-mail <input name="email" type="email" required /></label>
      <button disabled={pending}>Inviter</button>
      <p role="status">{message}</p>
    </form>
  );
}

export function ResetForm({ userId }: { userId: string }) {
  const [message, action, pending] = useActionState(resetLink, "");
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <button disabled={pending}>Créer un lien de mot de passe</button>
      <p role="status">{message}</p>
    </form>
  );
}
