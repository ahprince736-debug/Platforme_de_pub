import { del, head } from "@vercel/blob";
import { db } from "./db";
import { decrypt } from "./crypto";

const base = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

// refus clair de Meta = échec ; toute autre incertitude = résultat inconnu
class Rejected extends Error {
  constructor(message: string, readonly expired = false) { super(message); }
}

async function call(path: string, params: Record<string, string>, method = "POST") {
  const body = new URLSearchParams(params);
  const res = await fetch(method === "GET" ? `${base}/${path}?${body}` : `${base}/${path}`,
    { method, body: method === "GET" ? undefined : body, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (res.status >= 400 && res.status < 500) {
    const code = (await res.json().catch(() => null))?.error?.code;
    throw new Rejected(code === 190 ? "Reconnectez le compte : autorisation expirée." : `Meta a refusé la demande (${res.status}).`, code === 190);
  }
  if (!res.ok) throw new Error("Réponse incertaine");
  return (await res.json()) as { id: string; post_id?: string; status_code?: string };
}

export async function checkMedia(url: string, companyId: string) {
  const info = await head(url); // échoue si le fichier n'est pas dans notre stockage
  if (!info.pathname.startsWith(`media/${companyId}/`)) throw new Error("Fichier refusé");
  const res = await fetch(info.url, { headers: { Range: "bytes=0-11" }, cache: "no-store" });
  const b = Buffer.from(await res.arrayBuffer());
  const mime = b.subarray(0, 3).toString("hex") === "ffd8ff" ? "image/jpeg"
    : b.subarray(4, 8).toString() === "ftyp" ? "video/mp4" : null;
  if (!mime || info.size > (mime === "image/jpeg" ? 8 : 100) * 1024 * 1024) {
    await del(info.url);
    throw new Error("Fichier refusé");
  }
  return { url: info.url, mime, size: info.size };
}

const finish = (id: string, data: object) =>
  db.publicationTarget.update({ where: { id }, data: { completedAt: new Date(), ...data } });

const failure = async (id: string, e: unknown) => {
  if (e instanceof Rejected && e.expired) {
    await db.socialAccount.updateMany({ where: { targets: { some: { id } } }, data: { status: "EXPIRED" } });
  }
  return finish(id, e instanceof Rejected
    ? { status: "FAILED", safeErrorMessage: e.message }
    : { status: "UNKNOWN", safeErrorMessage: "Vérifiez sur le réseau avant de republier." });
};

export async function sendTarget(id: string) {
  const claim = await db.publicationTarget.updateMany({ where: { id, status: "READY" }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
  if (!claim.count) return;
  const t = await db.publicationTarget.findUniqueOrThrow({
    where: { id }, include: { socialAccount: true, publication: { include: { tempMedia: true } } },
  });
  try {
    const access_token = decrypt(t.socialAccount.encryptedAccessToken!);
    const url = t.publication.tempMedia!.storageKey;
    const video = t.publication.mediaMimeType === "video/mp4";
    const account = t.socialAccount.externalAccountId;
    const caption = t.publication.caption;
    if (t.platform === "FACEBOOK") {
      const r = video
        ? await call(`${account}/videos`, { file_url: url, description: caption, access_token })
        : await call(`${account}/photos`, { url, caption, access_token });
      await finish(id, { status: "PUBLISHED", externalPostId: r.post_id ?? r.id });
    } else {
      const media: Record<string, string> = video ? { video_url: url, media_type: "REELS" } : { image_url: url };
      const container = await call(`${account}/media`, { ...media, caption, access_token });
      await db.publicationTarget.update({ where: { id }, data: { externalPostId: container.id } });
      await completeInstagram(id);
    }
  } catch (e) {
    await failure(id, e);
  }
}

export async function completeInstagram(id: string) {
  const t = await db.publicationTarget.findUniqueOrThrow({ where: { id }, include: { socialAccount: true } });
  if (t.platform !== "INSTAGRAM" || t.status !== "IN_PROGRESS" || !t.externalPostId) return;
  try {
    const access_token = decrypt(t.socialAccount.encryptedAccessToken!);
    const { status_code } = await call(t.externalPostId, { fields: "status_code", access_token }, "GET");
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Rejected("Instagram n’a pas pu traiter le média.");
    if (status_code !== "FINISHED") return; // à vérifier plus tard depuis l'historique
    const claim = await db.publicationTarget.updateMany({ where: { id, status: "IN_PROGRESS" }, data: { status: "UNKNOWN" } });
    if (!claim.count) return;
    const r = await call(`${t.socialAccount.externalAccountId}/media_publish`, { creation_id: t.externalPostId, access_token });
    await finish(id, { status: "PUBLISHED", externalPostId: r.id, safeErrorMessage: null });
  } catch (e) {
    await failure(id, e);
  }
}
