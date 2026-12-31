interface Env { DB: D1Database }

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare("SELECT name, data, updated FROM feeds").all<{ name: string; data: string; updated: string }>();
  const feed = (name: string) => results.find((r) => r.name === name)?.data ?? "[]";
  const updated = results.map((r) => r.updated).sort().at(-1) ?? null;
  // The rows are already JSON, so they're joined as text rather than read and written again.
  const body = `{"updated":${JSON.stringify(updated)},"yc":${feed("yc")},"vc":${feed("vc")},"hn":${feed("hn")},"raises":${feed("raises")}}`;
  return new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } });
};
