"use client";
import { upload } from "@vercel/blob/client";
import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import { publish } from "../../../actions";

export function PublishForm({ companyId, companyName, accounts }: {
  companyId: string; companyName: string; accounts: { id: string; label: string }[];
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [preview, setPreview] = useState<{ url: string; video: boolean }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const file = data.get("file") as File;
    const targets = accounts.filter((a) => data.getAll("account").includes(a.id));
    const caption = String(data.get("caption")).trim();
    if (!caption || !targets.length) return setMessage("Ajoutez une description et choisissez au moins un réseau.");
    if (!confirm(`Publier pour ${companyName} ?\nFichier : ${file.name}\nRéseaux : ${targets.map((a) => a.label).join(", ")}\n\n${caption}`)) return;
    setBusy(true);
    setMessage("Envoi en cours…");
    try {
      const blob = await upload(`media/${companyId}/${key}`, file, { access: "public", handleUploadUrl: "/api/upload",
        onUploadProgress: ({ percentage }) => setMessage(`Envoi en cours : ${Math.round(percentage)} %`),
      });
      data.delete("file");
      data.set("url", blob.url);
      data.set("name", file.name);
      data.set("key", key);
      data.set("companyId", companyId);
      await publish(data);
    } catch (error) {
      unstable_rethrow(error);
      setMessage("L’envoi a échoué. Consultez l’historique avant de recommencer.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send}>
      <label>Image JPEG (8 Mo) ou vidéo MP4 (100 Mo)
        <input name="file" type="file" accept="image/jpeg,video/mp4" required onChange={(e) => {
          const f = e.target.files?.[0];
          setPreview(f && { url: URL.createObjectURL(f), video: f.type === "video/mp4" });
        }} />
      </label>
      {preview && (preview.video
        ? <video src={preview.url} controls width="320" />
        : <img src={preview.url} alt="Aperçu" width="320" />)}
      <label>Description <textarea name="caption" rows={5} maxLength={2200} required /></label>
      {accounts.map((a) => <p key={a.id}><input type="checkbox" name="account" value={a.id} id={a.id} /> <label htmlFor={a.id} style={{ display: "inline" }}>{a.label}</label></p>)}
      <p>TikTok n’est pas encore disponible pour la publication directe. Publiez depuis l’application TikTok.</p>
      <button disabled={busy}>Publier</button>
      <p role="status">{message}</p>
    </form>
  );
}
