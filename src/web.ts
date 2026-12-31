// Asking other sites for things, politely.
export const SITE = process.env.SITE ?? "https://emailastartup.pages.dev";
export const UA = `email-a-startup/1.0 (+${SITE})`;

export async function json<T>(url: string, tries = 3): Promise<T> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return await res.json() as T;
  } catch (e) {
    // A missing board won't appear by asking again. A dropped connection might.
    if (tries <= 1 || / answered 4/.test((e as Error).message)) throw e;
    await sleep(2_000);
    return json<T>(url, tries - 1);
  }
}

export async function page(url: string): Promise<{ url: string; html: string } | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(6_000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text")) return null;
    return { url: res.url, html: (await res.text()).slice(0, 600_000) };
  } catch {
    return null;
  }
}

export async function each<T>(items: T[], at: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: at }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) await run(i);
  }));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Lets one request through every so many milliseconds, whoever is asking. */
export function every(ms: number): () => Promise<void> {
  let next = 0;
  return async () => {
    const wait = Math.max(0, next - Date.now());
    next = Math.max(next, Date.now()) + ms;
    await sleep(wait);
  };
}

export const send = (feed: string, data: unknown, more = "") => fetch(`${SITE}/api/ingest?feed=${feed}${more}`, {
  method: "POST", body: JSON.stringify(data),
  headers: { "content-type": "application/json", authorization: `Bearer ${process.env.REFRESH_SECRET}` },
});
