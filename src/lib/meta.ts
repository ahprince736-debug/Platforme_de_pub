const version = process.env.META_GRAPH_VERSION || "v27.0";
export const redirectUri = () => `${process.env.APP_URL}/api/meta/callback`;
export const scopes = [
  "pages_show_list", "pages_read_engagement", "pages_manage_posts",
  "instagram_basic", "instagram_content_publish", "business_management",
];
export const dialogUrl = (state: string) =>
  `https://www.facebook.com/${version}/dialog/oauth?` + new URLSearchParams({
    client_id: process.env.META_APP_ID!, redirect_uri: redirectUri(),
    state, scope: scopes.join(","), response_type: "code",
  });

export async function graph<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`https://graph.facebook.com/${version}/${path}?${new URLSearchParams(params)}`, { cache: "no-store" });
  // ne jamais journaliser l'URL : elle contient des secrets
  if (!res.ok) throw new Error(`Erreur Meta ${res.status}`);
  return res.json() as Promise<T>;
}
