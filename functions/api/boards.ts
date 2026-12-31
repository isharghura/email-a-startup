interface Env { DB: D1Database }

/** The job boards the weekly scan kept, for the daily job to read again. */
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare("SELECT name, data FROM feeds WHERE name LIKE 'boards-%'").all<{ name: string; data: string }>();
  const body = `{${results.map((r) => `${JSON.stringify(r.name.slice(7))}:${r.data}`).join(",")}}`;
  return new Response(body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};
