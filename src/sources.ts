import { citiesIn } from "../public/static/cities.js";
import type { Startup } from "./types.ts";

export { citiesIn };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

export function plain(html: string): string {
  return html
    .replace(/<p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m)
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** The address a company put in its own post, including "jobs at x dot com". */
export function contactIn(text: string): string | null {
  const m =
    text.match(/([\w.+-]+)@([\w-]+(?:\.[\w-]+)+)/) ??
    text.match(/([\w.+-]+)\s*[[(]\s*at\s*[\])]\s*([\w-]+(?:\s*(?:\.|[[(]\s*dot\s*[\])])\s*[\w-]+)+)/i) ??
    text.match(/([\w.+-]+)\s+at\s+([\w-]+(?:\s+dot\s+[\w-]+)+)/i);
  // "my-last-name@company.com" is a riddle for applicants, not an address.
  if (!m || /name|your|example|^x+$/i.test(m[1])) return null;
  const domain = m[2].replace(/\s*(?:[[(]\s*dot\s*[\])]|\bdot\b)\s*/gi, ".").replace(/\s/g, "");
  return `${m[1]}@${domain}`.toLowerCase();
}

const SEASON_MONTH: Record<string, number> = { Winter: 0, Spring: 3, Summer: 6, Fall: 9 };

export function batchAge(batch: string, now: Date): number {
  const [season, year] = batch.split(" ");
  const start = Number(year) * 12 + (SEASON_MONTH[season] ?? 0);
  return Math.max(0, now.getUTCFullYear() * 12 + now.getUTCMonth() - start);
}

export interface YcCompany {
  id: number;
  name: string;
  website: string;
  all_locations: string | null;
  long_description: string;
  one_liner: string;
  team_size: number | null;
  tags: string[];
  isHiring: boolean;
  batch: string;
  status: string;
  url: string;
}

export function fromYc(c: YcCompany, now: Date): Startup {
  return {
    id: `yc-${c.id}`,
    name: c.name,
    source: "yc",
    link: c.url,
    website: c.website,
    text: [c.one_liner, c.long_description, c.tags.join(", ")].filter(Boolean).join("\n"),
    cities: citiesIn(c.all_locations ?? ""),
    when: c.batch,
    ageMonths: batchAge(c.batch, now),
    teamSize: c.team_size || null,
    hiring: c.isHiring,
    contact: null,
  };
}

/** Job boards, short links and documents, none of which is the company's own site. */
export const NOT_THEIRS = /ashbyhq|greenhouse|grnh\.se|lever\.co|workday|workable|dover\.com|gem\.com|rippling|notion\.|google\.com|bit\.ly|linkedin|twitter|x\.com\/|github\.com|ycombinator|youtu|wellfound|breezy|bamboohr|smartrecruiters|teamtailor|forms\.gle|typeform|calendly/i;

/** Posts also link to news and customers, so a link only counts if it's named after them or their email. */
export function siteIn(text: string, name: string, contact: string | null): string {
  const parts = name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(the|inc|labs?|studio|company|health|technologies)$/.test(w));
  const joined = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const domain = contact?.split("@")[1];
  return (text.match(/https?:\/\/[^\s)>,]+/g) ?? []).filter((u) => !NOT_THEIRS.test(u)).find((u) => {
    let host: string;
    try { host = new URL(u).host.toLowerCase(); } catch { return false; }
    const bare = host.replace(/[^a-z0-9]/g, "");
    return (domain && host.endsWith(domain)) || (joined.length > 2 && bare.includes(joined)) || parts.some((w) => bare.includes(w));
  }) ?? "";
}

export interface HnPost {
  id: number;
  text: string | null;
}

export function fromHn(p: HnPost, month: string, ageMonths: number): Startup | null {
  if (!p.text) return null;
  // Hacker News shortens the visible link, so the full one is taken from its href.
  const text = plain(p.text.replace(/<a href="([^"]+)"[^>]*>[\s\S]*?<\/a>/gi, " $1 "));
  const head = text.split("\n")[0];
  // Posts without the usual "Company | Role | Place" line can't be read reliably.
  if (!head.includes("|")) return null;
  const name = head.split("|")[0].replace(/\(.*$/, "").replace(/https?:\S+/, "").replace(/^\W+/, "").replace(/\s+is hiring.*$/i, "").replace(/[:\s-]+$/, "").slice(0, 60);
  // A sentence in place of a name means the post doesn't follow the format.
  if (name.length > 40 || /\b(backed by|is the|we are|we're)\b/i.test(name)) return null;
  const contact = contactIn(text);
  return {
    id: `hn-${p.id}`,
    name,
    source: "hn",
    link: `https://news.ycombinator.com/item?id=${p.id}`,
    website: siteIn(text, name, contact),
    text,
    cities: citiesIn(head),
    when: month,
    ageMonths,
    teamSize: null,
    hiring: true,
    contact,
  };
}
