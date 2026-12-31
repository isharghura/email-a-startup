interface Env { DB: D1Database }

export const onRequestGet: PagesFunction<Env> = async ({ env, params }) => {
  const row = await env.DB.prepare("SELECT type, data FROM logos WHERE id = ?1").bind(String(params.id)).first<{ type: string; data: string }>();
  if (!row) return new Response("No logo", { status: 404 });
  return new Response(Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)), {
    headers: {
      "content-type": row.type,
      "cache-control": "public, max-age=604800",
      // An SVG can carry scripts, so it's never allowed to run one here.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
};
