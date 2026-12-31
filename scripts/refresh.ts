// Collects everything the site shows and sends it there. GitHub runs this once a day.
//   node --experimental-strip-types scripts/refresh.ts [yc] [hn] [raises] [--out folder]
// DAYS sets how far back to read SEC filings.
// With --out it writes files and sends nothing.
import { mkdir, writeFile } from "node:fs/promises";
import { filingsIn, raiseFrom, xmlUrl } from "../src/formd.ts";
import { type Board, boardIn, boardUrl, fundedIn, job, jobLinks, jobsFrom, jobsInPost, visaIn } from "../src/jobs.ts";
import { disallowed } from "../src/robots.ts";
import { fromHn, fromYc, plain, type HnPost, type YcCompany } from "../src/sources.ts";
import type { Job, Listing, Raise, Startup } from "../src/types.ts";
import { CITIES } from "../public/static/cities.js";
import { skillsIn } from "../public/static/skills.js";

const SITE = process.env.SITE ?? "https://founderskeepers.pages.dev";
const UA = `founderskeepers/1.0 (+${SITE})`;
const MAX_AGE_MONTHS = 13;
const RAISE_DAYS = 120;
const now = new Date();

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
const wanted = args.length ? args : ["yc", "hn", "raises"];

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json() as Promise<T>;
}

async function page(url: string): Promise<{ url: string; html: string } | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text")) return null;
    return { url: res.url, html: (await res.text()).slice(0, 600_000) };
  } catch {
    return null;
  }
}

async function each<T>(items: T[], at: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: at }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) await run(i);
  }));
}

/** What a startup's own site says about its jobs: a public job board, or a careers page. */
async function ownSite(website: string): Promise<{ jobs: Job[]; careers: string }> {
  const none = { jobs: [], careers: "" };
  let origin: string;
  try { origin = new URL(website).origin; } catch { return none; }
  const robots = await page(`${origin}/robots.txt`);
  const no = robots && !/<html/i.test(robots.html) ? disallowed(robots.html) : [];
  const allowed = (u: string) => new URL(u).origin !== origin || !no.some((p) => new URL(u).pathname.startsWith(p));
  if (!allowed(website)) return none;
  const home = await page(website);
  if (!home) return none;
  let board = boardIn(home.html);
  let careers = "";
  let careersPage: { url: string; html: string } | null = null;
  if (!board) {
    const link = [...home.html.matchAll(/href=["']([^"'#]+)["']/gi)]
      .map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), home.url); } catch { return null; } })
      .find((u) => u && /^https?:$/.test(u.protocol) && u.host.replace(/^www\./, "") === new URL(home.url).host.replace(/^www\./, "") && /career|jobs|join|hiring/i.test(u.pathname));
    const p = link && allowed(link.href) ? await page(link.href) : null;
    if (p) {
      board = boardIn(p.html);
      careersPage = p;
      careers = readable(p.html);
    }
  }
  if (board) return { jobs: await fromBoard(board), careers };
  const jobs: Job[] = [];
  await each(careersPage ? jobLinks(careersPage.html, careersPage.url).filter((l) => allowed(l.url)) : [], 3, async (l) => {
    const p = await page(l.url);
    const text = p ? readable(p.html) : "";
    // Their own pages have no field for the place, so it's read from the top of the job page.
    const place = CITIES.filter((c) => c.re.test(text.slice(0, 600))).map((c) => c.label).join("; ");
    jobs.push(job(l.title, l.url, place, text));
  });
  return { jobs, careers };
}

const readable = (html: string) => plain(html.replace(/<(script|style|svg|noscript|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")).replace(/\s+/g, " ").slice(0, 20_000);

async function fromBoard(board: Board): Promise<Job[]> {
  try { return jobsFrom(board.host, await json(boardUrl(board))); } catch { return []; }
}

/** Role inboxes a company put on its own careers page. A person's address there is left alone. */
function inboxIn(text: string, website: string): string | null {
  const host = (() => { try { return new URL(website).host.replace(/^www\./, ""); } catch { return ""; } })();
  const hits = text.match(/[\w.+-]+@[\w-]+(?:\.[a-z]{2,})+/gi) ?? [];
  return hits.map((e) => e.toLowerCase()).find((e) => e.endsWith(`@${host}`) && /^(jobs?|careers?|hiring|talent|recruiting|people|join|work|founders?|team|hello|hi|contact)@/.test(e)) ?? null;
}

const short = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= 170 ? t : `${t.slice(0, 167).replace(/\s+\S*$/, "")}...`;
};

/** The line of a Hacker News post that says what the company does, past the header and links. */
const pitch = (text: string) =>
  text.split("\n").slice(1).map((l) => l.trim()).find((l) => l.length > 50 && !/^(https?:|apply|location|email|about the role)/i.test(l)) ?? "";

const listing = (s: Startup, what: string, jobs: Job[], extra: string, contact: string | null): Listing => ({
  id: s.id, name: s.name, source: s.source, link: s.link, website: s.website,
  what: short(what), cities: s.cities, when: s.when, age: s.ageMonths, team: s.teamSize,
  hiring: s.hiring || jobs.length > 0, funded: s.source === "hn" ? fundedIn(s.text) : null, contact,
  visa: visaIn(`${s.source === "hn" ? s.text : ""}\n${extra}`), skills: skillsIn(s.text), jobs: jobs.slice(0, 25),
});

async function yc(): Promise<Listing[]> {
  const all = (await json<YcCompany[]>("https://yc-oss.github.io/api/companies/all.json")).filter((c) => c.status === "Active");
  const picked = all.map((c) => ({ c, s: fromYc(c, now) })).filter(({ s }) => s.ageMonths <= MAX_AGE_MONTHS && s.cities.length > 0);
  const rows: Listing[] = [];
  await each(picked, 40, async ({ c, s }) => {
    const own = await ownSite(s.website);
    rows.push(listing(s, c.one_liner || c.long_description, own.jobs, own.careers, inboxIn(own.careers, s.website)));
  });
  console.log(`yc: ${rows.length} startups, ${rows.filter((r) => r.jobs.length).length} with jobs we can read, ${rows.filter((r) => r.contact).length} with an inbox`);
  return rows;
}

async function hn(): Promise<Listing[]> {
  const threads = await json<{ hits: { title: string; objectID: string }[] }>("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=9");
  const rows: Listing[] = [];
  const seen = new Set<string>();
  for (const [age, t] of threads.hits.filter((h) => h.title.includes("Who is hiring")).slice(0, 2).entries()) {
    const month = t.title.match(/\((.+)\)/)?.[1] ?? "";
    const item = await json<{ children: HnPost[] }>(`https://hn.algolia.com/api/v1/items/${t.objectID}`);
    const posts = item.children.flatMap((p) => {
      const s = fromHn(p, month, age);
      const key = s?.name.toLowerCase();
      if (!s || !key || s.cities.length === 0 || seen.has(key)) return [];
      seen.add(key);
      return [s];
    });
    await each(posts, 12, async (s) => {
      // Many posts name no roles and point to a job board instead.
      const inPost = jobsInPost(s.text, s.link);
      const board = inPost.length ? null : boardIn(s.text);
      rows.push(listing(s, pitch(s.text), board ? await fromBoard(board) : inPost, "", s.contact));
    });
  }
  console.log(`hn: ${rows.length} posts`);
  return rows;
}

async function raises(): Promise<Raise[] | null> {
  // The SEC turns away tools that don't say who runs them, so this waits for a real address.
  const contact = process.env.SEC_CONTACT;
  if (!contact) { console.log("raises: skipped, SEC_CONTACT isn't set"); return null; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim())) throw new Error("SEC_CONTACT isn't an email address, so nothing was asked of the SEC");
  const headers = { "user-agent": `Founders Keepers ${contact.trim()}` };
  let next = 0;
  // The SEC allows 10 a second. This stays at 7.
  const sec = async (url: string) => {
    const wait = Math.max(0, next - Date.now());
    next = Math.max(next, Date.now()) + 143;
    await new Promise((r) => setTimeout(r, wait));
    return fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  };
  const day = (ago: number) => new Date(now.getTime() - ago * 86_400_000).toISOString().slice(0, 10);
  const known: Raise[] = out ? [] : (await json<{ raises: Raise[] }>(`${SITE}/api/startups`)).raises;
  // The first run reads the whole period. After that a week is enough to catch late lists.
  const span = Math.min(RAISE_DAYS, Number(process.env.DAYS) || (known.length ? 7 : RAISE_DAYS));
  const kept = new Map(known.filter((r) => r.date >= day(RAISE_DAYS)).map((r) => [r.id, r]));
  let read = 0, lists = 0, failed = 0;
  for (let ago = span; ago >= 0; ago--) {
    const d = day(ago);
    if ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) continue;
    const quarter = Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1;
    const res = await sec(`https://www.sec.gov/Archives/edgar/daily-index/${d.slice(0, 4)}/QTR${quarter}/form.${d.replace(/-/g, "")}.idx`);
    if (!res.ok) continue; // Holidays, and today before the list is out.
    lists++;
    await each(filingsIn(await res.text()), 6, async (f) => {
      try {
        const xml = await sec(xmlUrl(f));
        if (!xml.ok) throw new Error(`${xml.status}`);
        const r = raiseFrom(await xml.text(), f, d);
        read++;
        // A company can file months after it raised. That money isn't fresh.
        if (r && r.date >= day(RAISE_DAYS)) kept.set(r.id, r);
      } catch { failed++; }
    });
  }
  if (lists === 0) throw new Error("the SEC gave no daily lists, so it may be refusing us");
  if (failed > read) throw new Error(`${failed} filings couldn't be read, ${read} could`);
  console.log(`raises: ${lists} daily lists, ${read} filings read, ${failed} failed, ${kept.size} startups kept`);
  return [...kept.values()];
}

const LEAST: Record<string, number> = { yc: 300, hn: 20, raises: 0 };
let bad = false;
await Promise.all(Object.entries({ yc, hn, raises }).filter(([name]) => wanted.includes(name)).map(async ([name, run]) => {
  try {
    const rows = await run();
    if (!rows) return;
    // A half-empty answer means a source changed or broke, so the site keeps yesterday's.
    if (rows.length < LEAST[name]) throw new Error(`only ${rows.length} found`);
    if (out) {
      await mkdir(out, { recursive: true });
      await writeFile(`${out}/${name}.json`, JSON.stringify(rows));
    } else {
      const res = await fetch(`${SITE}/api/ingest?feed=${name}`, {
        method: "POST", body: JSON.stringify(rows),
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.REFRESH_SECRET}` },
      });
      if (!res.ok) throw new Error(`the site answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
      console.log(`${name}: sent`);
    }
  } catch (e) {
    bad = true;
    console.error(`${name}: ${(e as Error).message}`);
  }
}));
if (bad) process.exitCode = 1;
