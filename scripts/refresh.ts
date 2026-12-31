// Collects everything the site shows and sends it there. GitHub runs this once a day.
//   node --experimental-strip-types scripts/refresh.ts [yc] [vc] [hn] [raises] [--out folder]
// DAYS sets how far back to read SEC filings.
// With --out it writes files and sends nothing.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { type Found as Scanned, hostOf, isLate, isStartup, laterRound, MOST_OPEN, roundIn, shortName, siteInPosts } from "../src/boards.ts";
import { filingsIn, raiseFrom, xmlUrl } from "../src/formd.ts";
import { type Board, boardIn, boardPage, boardUrl, fundedIn, introIn, job, jobLinks, jobsFrom, jobsInPost, visaIn } from "../src/jobs.ts";
import { type Funding, funding } from "../src/funding.ts";
import { investorsIn } from "../src/investors.ts";
import { aboutIn, iconsIn, imageType } from "../src/logos.ts";
import { aboutLink, addressIn, foundersInData, foundersInPosts, foundersOnPage, together } from "../src/people.ts";
import { disallowed } from "../src/robots.ts";
import { fromHn, fromYc, plain, type HnPost, type YcCompany } from "../src/sources.ts";
import type { Job, Listing, Raise, Startup } from "../src/types.ts";
import { each, every, json, page, send, SITE, UA } from "../src/web.ts";
import { CITIES } from "../public/static/cities.js";
import { nameKey } from "../public/static/match.js";
import { skillsIn } from "../public/static/skills.js";

const MAX_AGE_MONTHS = 13;
const RAISE_DAYS = 120;
const now = new Date();

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
const wanted = args.length ? args : ["yc", "vc", "hn", "raises"];

type Found = ReturnType<typeof job>;
interface Own { jobs: Found[]; careers: string; about: string; logo: boolean; board?: Board | null; founders?: string[]; pages?: string; noMail?: boolean }
interface Logo { id: string; type: string; data: string }
const logos: Logo[] = [];

/** Keeps the first of a site's icons that turns out to be a real image of a sensible size. */
async function keepLogo(id: string, urls: string[]): Promise<boolean> {
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(4_000) });
      const bytes = res.ok ? new Uint8Array(await res.arrayBuffer()) : new Uint8Array();
      const type = imageType(bytes);
      if (!type || bytes.length < 150 || bytes.length > 100_000) continue;
      logos.push({ id, type, data: Buffer.from(bytes).toString("base64") });
      return true;
    } catch { /* The next one may work. */ }
  }
  return false;
}

/** Whether a site's domain has no mail server at all. Unsure counts as fine. */
async function cantReceive(url: string): Promise<boolean> {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?type=MX&name=${new URL(url).host.replace(/^www\./, "")}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5_000) });
    const answer = await res.json() as { Status: number; Answer?: { type: number }[] };
    return answer.Status === 0 && !answer.Answer?.some((a) => a.type === 15);
  } catch { return false; }
}

/** What a startup's own site says: its logo, its description, and jobs from a job board or careers page. */
async function ownSite(id: string, name: string, website: string, known: Board | null = null): Promise<Own> {
  const own: Own = { jobs: known ? await fromBoard(known) : [], careers: "", about: "", logo: false };
  let origin: string;
  try { origin = new URL(website).origin; } catch { return own; }
  const robots = await page(`${origin}/robots.txt`);
  const no = robots && !/<html/i.test(robots.html) ? disallowed(robots.html) : [];
  const allowed = (u: string) => new URL(u).origin !== origin || !no.some((p) => new URL(u).pathname.startsWith(p));
  if (!allowed(website)) return own;
  const home = await page(website);
  own.logo = await keepLogo(id, (home ? iconsIn(home.html, home.url) : [`${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`]).filter(allowed));
  if (!home) return own;
  own.about = plain(aboutIn(home.html));
  const team = aboutLink(home.html, home.url);
  const [teamPage, noMail] = await Promise.all([team && allowed(team) ? page(team) : null, cantReceive(home.url)]);
  const listed = together(foundersInData(home.html, name), teamPage ? foundersInData(teamPage.html, name) : []);
  const shown = teamPage ? foundersOnPage(teamPage.html, name) : [];
  // When the site names a founder in its data, a page that leaves them out is showing someone else's.
  own.founders = listed.length && together(listed, shown).length === listed.length + shown.length ? listed : together(listed, shown);
  own.pages = `${home.html}\n${teamPage?.html ?? ""}`;
  own.noMail = noMail;
  if (known) return own;
  let board = boardIn(home.html);
  let careersPage: { url: string; html: string } | null = null;
  if (!board) {
    const link = [...home.html.matchAll(/href=["']([^"'#]+)["']/gi)]
      .map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), home.url); } catch { return null; } })
      .find((u) => u && /^https?:$/.test(u.protocol) && u.host.replace(/^www\./, "") === new URL(home.url).host.replace(/^www\./, "") && /career|jobs|join|hiring/i.test(u.pathname));
    careersPage = link && allowed(link.href) ? await page(link.href) : null;
    if (careersPage) {
      board = boardIn(careersPage.html);
      own.careers = readable(careersPage.html);
      own.pages += careersPage.html;
    }
  }
  own.board = board;
  if (board) own.jobs = await fromBoard(board);
  else {
    await each(careersPage ? jobLinks(careersPage.html, careersPage.url).filter((l) => allowed(l.url)) : [], 3, async (l) => {
      const p = await page(l.url);
      const text = p ? readable(p.html) : "";
      // Their own pages have no field for the place, so it's read from the top of the job page.
      const place = CITIES.filter((c) => c.re.test(text.slice(0, 600))).map((c) => c.label).join("; ");
      own.jobs.push(job(l.title, l.url, place, text));
    });
  }
  return own;
}

const readable = (html: string) => plain(html.replace(/<(script|style|svg|noscript|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")).replace(/\s+/g, " ").slice(0, 20_000);

const NO_BOARD: Board = { host: "ashby", slug: "" };

const boardKey = (b: Board) => `${b.host}:${b.slug}`.toLowerCase();

// Lever asks for a second between requests.
const leverTurn = every(1_000);

/** What each board said, for finding the company's site when the board doesn't name it. */
const said = new Map<string, string>();

async function fromBoard(board: Board, keep = false): Promise<Found[]> {
  if (!board.slug) return [];
  try {
    if (board.host === "lever") await leverTurn();
    const data = await json(boardUrl(board));
    if (keep) said.set(boardKey(board), JSON.stringify(data));
    return jobsFrom(board.host, data);
  } catch { return []; }
}

const short = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= 170 ? t : `${t.slice(0, 167).replace(/\s+\S*$/, "")}...`;
};

/** The line of a Hacker News post that says what the company does, past the header and links. */
const pitch = (text: string) =>
  text.split("\n").slice(1).map((l) => l.trim()).find((l) => l.length > 50 && !/^(https?:|apply|location|email|about the role)/i.test(l)) ?? "";

/** The jobs most people can use come first, since only some are kept: a listed city, then not senior. */
const trim = (jobs: Found[]) => [...jobs].sort((a, b) => Number(b.cities.length > 0) - Number(a.cities.length > 0) || Number(a.senior) - Number(b.senior)).slice(0, 30);

/** Small enough that an email reaches someone who decides, and not at a late round. */
const small = (jobs: Found[], round: string | null) => jobs.length <= MOST_OPEN && !isLate(round);

/** A job as the page gets it. The usual answers are left out, since there are thousands of these. */
const sent = ({ investors, text, early, senior, visa, ...j }: Found): Job => ({ ...j, ...(early && { early }), ...(senior && { senior }), ...(visa && { visa }) });

const listing = (s: Startup, what: string, own: Own, contact: string | null, more: { round?: string | null; investors?: string[]; founders?: string[] } = {}): Listing => {
  const founders = together(more.founders ?? [], own.founders ?? [], foundersInPosts([...(s.source === "hn" ? [s.text] : []), ...own.jobs.map((j) => j.text)]));
  const said = `${s.source === "hn" ? s.text : ""}\n${own.careers}`;
  return {
    id: s.id, name: s.name, source: s.source, link: s.link, website: s.website,
    what: short(what), cities: s.cities, when: s.when, age: s.ageMonths, team: s.teamSize,
    hiring: s.hiring || own.jobs.length > 0, funded: s.source === "hn" ? fundedIn(s.text) : more.round ?? null,
    contact: contact ?? addressIn(own.pages ?? "", s.website, founders),
    investors: [...new Set([...(s.source === "yc" ? ["Y Combinator"] : []), ...investorsIn(said), ...own.jobs.flatMap((j) => j.investors), ...(more.investors ?? [])])],
    open: own.jobs.length, logo: own.logo, visa: visaIn(said), skills: skillsIn(s.text),
    ...(founders.length && { founders }), ...(own.noMail && { noMail: true as const }),
    jobs: trim(own.jobs).map(sent),
  };
};

async function yc(): Promise<Listing[]> {
  const all = (await json<YcCompany[]>("https://yc-oss.github.io/api/companies/all.json")).filter((c) => c.status === "Active");
  const picked = all.map((c) => ({ c, s: fromYc(c, now) })).filter(({ s }) => s.ageMonths <= MAX_AGE_MONTHS && s.cities.length > 0);
  const rows: Listing[] = [];
  await each(picked, 40, async ({ c, s }) => {
    const own = await ownSite(s.id, s.name, s.website);
    if (!small(own.jobs, null)) return;
    rows.push(listing(s, c.one_liner || c.long_description, own, null));
  });
  return rows;
}

const notYc = (investors: string[]) => investors.some((i) => i !== "Y Combinator");

/**
 * Startups backed by investors other than Y Combinator, from three places: data/startups.json,
 * companies in AI Funding, and the job boards the weekly scan kept. Each is read from its own site and board.
 */
async function vc(): Promise<Listing[]> {
  const hand = JSON.parse(await readFile(new URL("../data/startups.json", import.meta.url), "utf8")) as { name: string; site: string; board: string }[];
  const scanned = process.env.BOARDS ? JSON.parse(await readFile(process.env.BOARDS, "utf8")) as Scanned[] : Object.values(await json<Record<string, Scanned[]>>(`${SITE}/api/boards`)).flat();
  const funded = await funding();
  if (funded.length < 800) throw new Error(`only ${funded.length} companies in AI Funding`);
  const bySite = new Map(funded.map((f) => [hostOf(f.site), f]));

  interface Pick { name: string; site: string; board: Board | null; investors: string[]; about?: Funding; id: string }
  const picks: Pick[] = [];
  const ids = new Set<string>(), sites = new Set<string>(), boards = new Set<string>();
  const add = (name: string, site: string, board: Board | null, investors: string[]) => {
    const host = hostOf(site);
    if ((host && sites.has(host)) || (board && boards.has(boardKey(board)))) return;
    const slug = (board?.slug ?? bySite.get(host)?.slug ?? host).toLowerCase().replace(/[^a-z0-9.-]+/g, "-");
    const id = ids.has(`vc-${slug}`) ? `vc-${board?.host ?? "site"}-${slug}` : `vc-${slug}`;
    ids.add(id); if (host) sites.add(host); if (board) boards.add(boardKey(board));
    picks.push({ name, site, board, investors, about: bySite.get(host), id });
  };
  const parse = (b: string): Board => ({ host: b.split(":")[0] as Board["host"], slug: b.slice(b.indexOf(":") + 1) });
  for (const h of hand) add(h.name, h.site, parse(h.board), []);
  for (const b of scanned) add(shortName(b.name), b.site, parse(b.board), b.investors);
  for (const f of funded) if (!f.late && notYc(f.investors) && isStartup(f.name)) add(shortName(f.name), f.site, null, []);

  const rows: Listing[] = [];
  // The ones with a known board go first, so a board found on a site afterwards isn't added twice.
  for (const group of [picks.filter((p) => p.board), picks.filter((p) => !p.board)]) {
    await each(group, 20, async ({ id, name, site: given, board, investors, about: known }) => {
      let site = given, about = known;
      if (!site && board) {
        const jobs = await fromBoard(board, true);
        if (jobs.length === 0) return;
        site = siteInPosts(said.get(boardKey(board)) ?? "", [name, board.slug]);
        said.delete(boardKey(board));
        // Two companies can share a name, but not a name and an investor.
        site ||= funded.find((f) => nameKey(f.name) === nameKey(name) && f.investors.some((i) => i !== "Y Combinator" && investors.includes(i)))?.site ?? "";
        // Some companies run two boards.
        if (site && sites.has(hostOf(site))) return;
        sites.add(hostOf(site));
        about = bySite.get(hostOf(site));
      }
      if (about?.late) return;
      const own = site ? await ownSite(id, name, site, board) : { jobs: await fromBoard(board!), careers: "", about: "", logo: false };
      const found = board ?? own.board;
      if (found) {
        if (!board && boards.has(boardKey(found))) return;
        boards.add(boardKey(found));
      }
      const round = roundIn(own.jobs.map((j) => j.text));
      const cities = [...new Set(own.jobs.flatMap((j) => j.cities))];
      if (own.jobs.length === 0 || cities.length === 0 || !small(own.jobs, round)) return;
      own.about ||= introIn(name, own.jobs.map((j) => j.text));
      if (!own.about) return;
      rows.push(listing({ id, name, source: "vc", link: found ? boardPage(found) : site, website: site, text: own.about, cities, when: "", ageMonths: 0, teamSize: null, hiring: true, contact: null }, own.about, own, null,
        { round: laterRound(round, about?.round ?? null), investors: [...investors, ...(about?.investors ?? [])], founders: about?.founders }));
    });
  }
  console.log(`vc: ${hand.length} by hand, ${scanned.length} scanned, ${funded.length} in AI Funding, ${picks.length} read`);
  return rows;
}

/** Names of companies on the stock market, from the SEC's own list. Big companies post on Hacker News too. */
async function publicCompanies(): Promise<Set<string>> {
  const contact = process.env.SEC_CONTACT?.trim();
  if (!contact) return new Set();
  try {
    const res = await fetch("https://www.sec.gov/files/company_tickers.json", { headers: { "user-agent": `Email a Startup ${contact}` }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(String(res.status));
    return new Set(Object.values(await res.json() as Record<string, { title: string }>).map((c) => nameKey(c.title)));
  } catch (e) {
    console.error(`hn: public companies weren't left out, ${(e as Error).message}`);
    return new Set();
  }
}

async function hn(): Promise<Listing[]> {
  const listed = await publicCompanies();
  let left = 0;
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
      if (listed.has(nameKey(s.name))) { left++; return []; }
      seen.add(key);
      return [s];
    });
    await each(posts, 20, async (s) => {
      // Many posts name no roles and point to a job board instead.
      const inPost = jobsInPost(s.text, s.link);
      const board = inPost.length ? null : boardIn(s.text);
      const jobs = board ? await fromBoard(board) : inPost;
      if (!small(jobs, roundIn([s.text]))) return;
      // Only the logo and founders are wanted from their site. The post already says the rest.
      const site: Partial<Own> = s.website ? await ownSite(s.id, s.name, new URL(s.website).origin, NO_BOARD) : {};
      rows.push(listing(s, pitch(s.text), { ...site, jobs, careers: "", about: "", logo: site.logo ?? false }, s.contact));
    });
  }
  console.log(`hn: ${left} public companies left out`);
  return rows;
}

async function raises(): Promise<Raise[] | null> {
  // The SEC turns away tools that don't say who runs them, so this waits for a real address.
  const contact = process.env.SEC_CONTACT;
  if (!contact) { console.log("raises: skipped, SEC_CONTACT isn't set"); return null; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim())) throw new Error("SEC_CONTACT isn't an email address, so nothing was asked of the SEC");
  const headers = { "user-agent": `Email a Startup ${contact.trim()}` };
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

const LEAST: Record<string, number> = { yc: 300, vc: 400, hn: 20, raises: 0 };
let bad = false;
/** The database holds at most 2 MB in a row, so a long list goes in parts. */
async function sendAll(feed: string, rows: unknown[]) {
  const parts: unknown[][] = [[]];
  for (let size = 0, i = 0; i < rows.length; i++) {
    const n = JSON.stringify(rows[i]).length;
    if (size + n > 900_000) { parts.push([]); size = 0; }
    parts.at(-1)!.push(rows[i]);
    size += n;
  }
  for (const [i, part] of parts.entries()) {
    const res = await send(feed, part, `&part=${i}&parts=${parts.length}`);
    if (!res.ok) throw new Error(`the site answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
await Promise.all(Object.entries({ yc, vc, hn, raises }).filter(([name]) => wanted.includes(name)).map(async ([name, run]) => {
  try {
    const rows = await run();
    if (!rows) return;
    // A half-empty answer means a source changed or broke, so the site keeps yesterday's.
    if (name !== "raises") {
      const l = rows as Listing[];
      console.log(`${name}: ${l.length} startups, ${l.filter((r) => r.jobs.length).length} with jobs, ${l.filter((r) => r.contact).length} with an address, ${l.filter((r) => r.founders).length} with a founder, ${l.filter((r) => r.logo).length} with a logo, ${l.filter((r) => r.investors.length).length} with an investor`);
    }
    if (rows.length < LEAST[name]) throw new Error(`only ${rows.length} found`);
    if (out) {
      await mkdir(out, { recursive: true });
      await writeFile(`${out}/${name}.json`, JSON.stringify(rows));
    } else {
      await sendAll(name, rows);
      console.log(`${name}: sent`);
    }
  } catch (e) {
    bad = true;
    console.error(`${name}: ${(e as Error).message}`);
  }
}));
const file = async (name: string, data: unknown) => { await mkdir(out!, { recursive: true }); await writeFile(`${out}/${name}.json`, JSON.stringify(data)); };
if (out && logos.length) await file(`logos-${wanted.join("-")}`, logos);
for (let batch: Logo[] = [], size = 0, i = 0; !out && i < logos.length; i++) {
  batch.push(logos[i]);
  size += logos[i].data.length;
  // The database takes at most 2 MB at once.
  if (size < 700_000 && i < logos.length - 1) continue;
  const res = await send("logos", batch);
  if (!res.ok) { bad = true; console.error(`logos: the site answered ${res.status}`); }
  batch = []; size = 0;
}
if (logos.length) console.log(`logos: ${logos.length}`);
if (bad) process.exitCode = 1;
