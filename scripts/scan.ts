// Reads every public job board on one host and keeps the small companies that name an investor.
// GitHub runs this once a week. The daily job then reads only the boards kept here.
//   node --experimental-strip-types scripts/scan.ts ashby|greenhouse|lever [--out folder]
import { mkdir, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { type Found, isLate, isStartup, MOST_OPEN, roundIn, shortName, siteInPosts, siteOf, slugsIn } from "../src/boards.ts";
import { type Board, boardPage, boardUrl, jobsFrom } from "../src/jobs.ts";
import { plain } from "../src/sources.ts";
import { each, every, json, page, send, SITE, sleep, UA } from "../src/web.ts";

const [host, flag, out] = process.argv.slice(2) as [Board["host"], string?, string?];
// Lever asks for a second between requests. Greenhouse stops answering anyone who asks much faster than this.
const { at, gap, least, domains }: { at: number; gap: number; least: number; domains: string[] } = {
  ashby: { at: 10, gap: 0, least: 150, domains: ["com,ashbyhq,jobs)/"] },
  greenhouse: { at: 4, gap: 250, least: 60, domains: ["io,greenhouse,boards)/", "io,greenhouse,job-boards)/"] },
  // Common Crawl has no Lever pages.
  lever: { at: 1, gap: 1_000, least: 20, domains: [] },
}[host];
const turn = every(gap);

/** Companies mapped to their boards by LastRound AI, CC BY 4.0. */
async function directory(): Promise<Map<string, string>> {
  const res = await fetch("https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data/_r/-/ats-directory/lastroundai-ats-company-directory-2026-08.csv", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`the directory answered ${res.status}`);
  const rows = (await res.text()).trim().split("\n").slice(1).map((l) => l.trim().match(/^(\w+),(?:"((?:[^"]|"")*)"|([^,]*)),([^,]+),/)).filter((m) => m !== null);
  return new Map(rows.filter((m) => m[1] === host).map((m) => [m[4], (m[2]?.replace(/""/g, '"') ?? m[3]).trim()]));
}

const CC = "https://data.commoncrawl.org/";
async function range(path: string, from: number, to: number): Promise<Buffer> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(CC + path, { headers: { "user-agent": UA, range: `bytes=${from}-${to}` }, signal: AbortSignal.timeout(60_000) });
      if (res.status !== 206) throw new Error(`Common Crawl answered ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await sleep(3_000 * (i + 1));
    }
  }
}

/** Boards in the newest Common Crawl. Its index is sorted, so only the few pieces that matter are read. */
async function crawled(): Promise<string[]> {
  const [{ id }] = await json<{ id: string }[]>("https://index.commoncrawl.org/collinfo.json");
  const base = `cc-index/collections/${id}/indexes/`;
  const size = Number((await fetch(`${CC}${base}cluster.idx`, { method: "HEAD", headers: { "user-agent": UA } })).headers.get("content-length"));
  if (!size) throw new Error("Common Crawl gave no index");
  const found = new Set<string>();
  for (const domain of domains) {
    // Finds the last piece that starts before the domain, then reads on until one starts after it.
    let lo = 0, hi = size;
    while (hi - lo > 60_000) {
      const mid = Math.floor((lo + hi) / 2);
      const line = (await range(`${base}cluster.idx`, mid, mid + 6_000)).toString("latin1").split("\n")[1] ?? "";
      if (line < domain) lo = mid; else hi = mid;
    }
    const lines = (await range(`${base}cluster.idx`, lo, Math.min(size - 1, lo + 400_000))).toString("latin1").split("\n").slice(lo ? 1 : 0, -1);
    const first = Math.max(0, lines.findIndex((l) => l >= domain) - 1);
    for (const l of lines.slice(first)) {
      if (l > domain && !l.startsWith(domain)) break;
      const [, file, from, length] = l.split("\t");
      const piece = gunzipSync(await range(base + file, Number(from), Number(from) + Number(length) - 1)).toString("utf8");
      for (const s of slugsIn(piece)) found.add(s);
    }
  }
  return [...found];
}

const names = await directory();
const known = new Set([...names.keys()].map((s) => s.toLowerCase()));
const before = out ? [] : (await json<Record<string, Found[]>>(`${SITE}/api/boards`))[host] ?? [];
const extra = new Map<string, string>();
const add = (slug: string) => { if (!known.has(slug.toLowerCase())) extra.set(slug.toLowerCase(), slug); };
before.forEach((b) => add(b.board.split(":")[1]));
try { if (domains.length) (await crawled()).forEach(add); } catch (e) {
  // New boards can wait a week. The ones already known can't.
  console.error(`${host}: no new boards this time, ${(e as Error).message}`);
}
const slugs = [...names.keys(), ...extra.values()];
console.log(`${host}: ${names.size} boards in the directory, ${extra.size} more from Common Crawl and last week`);

const kept: Found[] = [];
const dropped = { gone: 0, empty: 0, elsewhere: 0, big: 0, late: 0, name: 0 };
let failed = 0, refused = 0;
/** Asks again after a pause when told to slow down, and gives up on the whole host if that keeps happening. */
async function ask(url: string): Promise<Response> {
  for (;;) {
    await turn();
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(45_000) });
    if (![403, 406, 429].includes(res.status)) return res;
    if (++refused > 20) throw new Error(`${host} is refusing us with ${res.status}`);
    await sleep(Math.min(300, Number(res.headers.get("retry-after")) || 60) * 1_000);
  }
}
await each(slugs, at, async (slug) => {
  const board: Board = { host, slug };
  let jobs: ReturnType<typeof jobsFrom>, raw = "";
  try {
    const res = await ask(boardUrl(board));
    if (res.status === 404) { dropped.gone++; return; }
    if (!res.ok) throw new Error(String(res.status));
    raw = await res.text();
    jobs = jobsFrom(host, JSON.parse(raw));
  } catch (e) {
    if (/refusing/.test((e as Error).message)) throw e;
    failed++;
    return;
  }
  const investors = [...new Set(jobs.flatMap((j) => j.investors))];
  if (jobs.length === 0) { dropped.empty++; return; }
  // Y Combinator has its own source, which knows when each company joined.
  if (!investors.some((i) => i !== "Y Combinator")) return;
  if (jobs.every((j) => j.cities.length === 0)) { dropped.elsewhere++; return; }
  if (jobs.length > MOST_OPEN) { dropped.big++; return; }
  if (isLate(roundIn(jobs.map((j) => j.text)))) { dropped.late++; return; }
  await turn();
  const html = (host !== "greenhouse" || !names.has(slug) ? (await page(boardPage(board)))?.html : null) ?? "";
  const title = plain(html.match(/<title>([^<]*)/)?.[1] ?? "").replace(/^Jobs at | Jobs$/g, "");
  const name = shortName(names.get(slug) || title || slug);
  if (!isStartup(name)) { dropped.name++; return; }
  kept.push({ name, site: siteOf(host, html, name, jobs) || siteInPosts(raw, [name, slug]), board: `${host}:${slug}`, investors });
});
console.log(`${host}: kept ${kept.length}, ${kept.filter((k) => k.site).length} with a site. Left out:`, dropped, `${failed} couldn't be read`);
if (failed > slugs.length / 10) throw new Error(`${failed} boards couldn't be read, so last week's list stays`);
if (kept.length < least) throw new Error(`only ${kept.length} found, so last week's list stays`);
if (flag === "--out" && out) {
  await mkdir(out, { recursive: true });
  await writeFile(`${out}/boards-${host}.json`, JSON.stringify(kept));
} else {
  const res = await send(`boards-${host}`, kept);
  if (!res.ok) throw new Error(`the site answered ${res.status}`);
  console.log(`${host}: sent`);
}
