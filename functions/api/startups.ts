interface Env { DB: D1Database }

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare("SELECT name, data, updated FROM feeds WHERE name NOT LIKE 'boards-%' ORDER BY name").all<{ name: string; data: string; updated: string }>();
  // The rows are already JSON, so they're joined as text rather than read and written again.
  const feed = (name: string) => `[${results.filter((r) => r.name === name || r.name.startsWith(`${name}.`)).map((r) => r.data.slice(1, -1)).filter(Boolean).join(",")}]`;
  const updated = results.map((r) => r.updated).sort().at(-1) ?? null;
  const body = `{"updated":${JSON.stringify(updated)},"yc":${feed("yc")},"vc":${feed("vc")},"hn":${feed("hn")},"raises":${feed("raises")}}`;
  return new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } });
};
