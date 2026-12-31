interface Env { DB: D1Database; REFRESH_SECRET: string }

const FEEDS = ["yc", "vc", "hn", "raises"];

async function same(a: string, b: string): Promise<boolean> {
  const hash = (s: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [x, y] = (await Promise.all([hash(a), hash(b)])).map((h) => new Uint8Array(h));
  return x.every((v, i) => v === y[i]);
}

/** Takes [{ id, type, data }] with the image in base64, and forgets logos not sent for a month. */
async function logos(request: Request, env: Env): Promise<Response> {
  const now = new Date();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO logos (id, type, data, updated)
      SELECT value ->> 'id', value ->> 'type', value ->> 'data', ?2 FROM json_each(?1) WHERE true
      ON CONFLICT (id) DO UPDATE SET type = excluded.type, data = excluded.data, updated = excluded.updated`).bind(await request.text(), now.toISOString()),
    env.DB.prepare("DELETE FROM logos WHERE updated < ?1").bind(new Date(now.getTime() - 30 * 86_400_000).toISOString()),
  ]);
  return new Response("ok");
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.REFRESH_SECRET || !(await same(request.headers.get("authorization") ?? "", `Bearer ${env.REFRESH_SECRET}`))) {
    return new Response("No", { status: 401 });
  }
  const name = new URL(request.url).searchParams.get("feed") ?? "";
  if (name === "logos") return logos(request, env);
  if (!FEEDS.includes(name)) return new Response("Unknown feed", { status: 400 });
  const data = await request.text();
  try {
    if (!Array.isArray(JSON.parse(data))) throw new Error();
  } catch {
    return new Response("Not a list", { status: 400 });
  }
  await env.DB.prepare("INSERT INTO feeds (name, data, updated) VALUES (?1, ?2, ?3) ON CONFLICT (name) DO UPDATE SET data = ?2, updated = ?3")
    .bind(name, data, new Date().toISOString()).run();
  return new Response("ok");
};
