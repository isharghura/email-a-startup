// Reads the ranked startups' own sites (home, careers, about) into private/sites.json.
// Skips anything a site's robots.txt disallows for all robots.
import { readFile, writeFile } from "node:fs/promises";
import { plain } from "../src/sources.ts";
import type { Ranked } from "../src/types.ts";

const UA = "startup-finder/0.1";
const ranked = JSON.parse(await readFile("private/ranked.json", "utf8")) as Ranked[];

async function get(url: string): Promise<{ url: string; html: string } | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text")) return null;
    return { url: res.url, html: (await res.text()).slice(0, 600_000) };
  } catch {
    return null;
  }
}

function disallowed(robots: string): string[] {
  const out: string[] = [];
  let mine = false;
  let inAgents = false;
  for (const raw of robots.split("\n")) {
    const [key, ...rest] = raw.split("#")[0].split(":");
    const value = rest.join(":").trim();
    if (/^\s*user-agent\s*$/i.test(key)) {
      mine = inAgents ? mine || value === "*" : value === "*";
      inAgents = true;
    } else {
      inAgents = false;
      if (mine && /^\s*disallow\s*$/i.test(key) && value) out.push(value.replace(/\*.*$/, ""));
    }
  }
  return out;
}

const text = (html: string) =>
  plain(html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, " ")).replace(/\s+/g, " ");

async function site(r: Ranked) {
  const s = r.startup;
  let origin: string;
  try { origin = new URL(s.website).origin; } catch { return { id: s.id, name: s.name, pages: [] }; }
  const robots = await get(`${origin}/robots.txt`);
  const no = robots && !/<html/i.test(robots.html) ? disallowed(robots.html) : [];
  const ok = (u: string) => !no.some((p) => new URL(u).pathname.startsWith(p));
  if (!ok(s.website)) return { id: s.id, name: s.name, pages: [], skipped: "robots.txt" };
  const home = await get(s.website);
  if (!home) return { id: s.id, name: s.name, pages: [] };
  const links = [...home.html.matchAll(/href="([^"#]+)"/gi)]
    .map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), home.url).href; } catch { return ""; } })
    .filter((u) => u.startsWith("http"));
  const jobs = [...new Set(links.filter((u) => /career|jobs|join|hiring|ashbyhq|greenhouse|lever\.co|workatastartup/i.test(u)))].slice(0, 3);
  const about = [...new Set(links.filter((u) => u.startsWith(origin) && /about|team|company|contact/i.test(u)))].slice(0, 2);
  const pages = [home];
  for (const u of [...jobs, ...about]) {
    if (u.startsWith(origin) && !ok(u)) continue;
    const p = await get(u);
    if (p) pages.push(p);
  }
  const emails = [...new Set(pages.flatMap((p) => p.html.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []))]
    .filter((e) => !/\.(png|jpg|svg|webp)$|sentry|example|wixpress/i.test(e)).slice(0, 8);
  return { id: s.id, name: s.name, jobs, emails, pages: pages.map((p) => ({ url: p.url, text: text(p.html).slice(0, 6000) })) };
}

const out: unknown[] = [];
const queue = [...ranked];
await Promise.all(Array.from({ length: 10 }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) out.push(await site(r));
}));
await writeFile("private/sites.json", JSON.stringify(out, null, 1));
console.log(`${out.length} sites, ${out.filter((o: any) => o.pages.length).length} readable`);
