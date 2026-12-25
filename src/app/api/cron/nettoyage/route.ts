import { del, list } from "@vercel/blob";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Refusé", { status: 401 });
  const limit = Date.now() - 86400_000;
  const { blobs } = await list({ prefix: "media/" });
  const old = blobs.filter((b) => b.uploadedAt.getTime() < limit).map((b) => b.url);
  if (old.length) {
    await del(old);
    await db.tempMedia.updateMany({ where: { storageKey: { in: old } }, data: { deletedAt: new Date() } });
  }
  return Response.json({ supprimes: old.length });
}
