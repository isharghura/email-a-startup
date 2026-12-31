// Decides which companies on a public job board belong on the site: funded, and still small.
import { INVESTORS } from "../public/static/investors.js";
import type { Board } from "./jobs.ts";
import { NOT_THEIRS, siteIn } from "./sources.ts";

/** A bigger company than this isn't one where a cold email reaches a founder. */
export const MOST_OPEN = 50;

/** A startup found by the weekly scan. The daily job reads its board again. */
export interface Found { name: string; site: string; board: string; investors: string[] }

const ORDER = ["Pre-seed", "Seed", ..."ABCDEFGHIJK".split("").map((l) => `Series ${l}`)];
const label = (s: string) => (/^pre/i.test(s) ? "Pre-seed" : /^seed/i.test(s) ? "Seed" : `Series ${s.at(-1)!.toUpperCase()}`);
export const laterRound = (a: string | null, b: string | null) => (ORDER.indexOf(a ?? "") >= ORDER.indexOf(b ?? "") ? a : b);
export const isLate = (round: string | null) => round === "Late" || ORDER.indexOf(round ?? "") >= ORDER.indexOf("Series D");

const OWN = /\b(?:raised|raising|closed|closing|announced|secured|completed|our|we(?:'|’)re an?|we are an?|is an?|as an?|fresh off)\b[^\n]{0,80}?\b(series [a-k]\b|(?:pre-)?seed(?=[- ](?:round|funding|stage|startup|company|funded)))/gi;
// "Ideally Seed to Series B" describes the person they want, not the company.
const PERSON = /\b(?:experience|experienced|ideally|candidates?|you|your|you've|customers?|clients?|previous(?:ly)?|worked|background)\b/i;
const RANGE = /series [a-k]\s*(?:to|through|or|and|-|–|\/|\+)\s*(?:series )?[a-k]\b|seed\s*(?:to|through|-|–|\/)\s*series/i;
const PUBLIC = /\b(?:we are|we(?:'|’)re|is) (?:a )?publicly[- ]traded\b|\blisted on (?:the )?(?:nasdaq|nyse|new york stock)/i;

/** The latest round a company's own posts say it raised, or "Late" when it says it's public. */
export function roundIn(texts: string[]): string | null {
  let best: string | null = null;
  for (const text of new Set(texts)) {
    if (PUBLIC.test(text)) return "Late";
    for (const line of text.split(/[.!?](?=\s+[A-Z"(])|\n+/)) {
      if (!/\bseries [a-k]\b|\bseed\b/i.test(line) || PERSON.test(line) || RANGE.test(line)) continue;
      for (const m of line.matchAll(OWN)) best = laterRound(label(m[1]), best);
    }
  }
  return best;
}

/** A round as a funding database writes it: "Series A Extension", "Post-IPO Debt". */
export function stageOf(stage: string | null | undefined): string | null {
  if (!stage) return null;
  if (/\bipo\b|public|pipe\b|growth|private equity/i.test(stage)) return "Late";
  const series = stage.match(/^series ([a-k])/i);
  if (series) return label(`series ${series[1]}`);
  if (/series a/i.test(stage) && !/pre/i.test(stage)) return "Series A";
  return /^seed/i.test(stage) ? "Seed" : /^pre-?seed/i.test(stage) ? "Pre-seed" : null;
}

/** Investors hire on these boards too, and so do agencies that name their clients' investors. */
const NOT_A_STARTUP = /\b(?:ventures?|capital|partners|vc|fund|recruit(?:ing|ment|ers?)|staffing|talent|search|portfolio|accelerator|studio)\b/i;
export const isStartup = (name: string) => !NOT_A_STARTUP.test(name) && !INVESTORS.some((i) => name.replace(i.re, "").trim() === "");

/** "Phylo, Inc." is Phylo to anyone writing to them. */
export const shortName = (name: string) => name.replace(/,?\s+(?:inc|llc|ltd|corp|corporation|pbc|gmbh)\b[.,\s]*$/i, "").trim() || name;

export const hostOf = (site: string) => { try { return new URL(site).host.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const AROUND = "(?:get|join|with|try|use|go|the|my|hey|meet|team)?";
const AFTER = "(?:ai|hq|app|labs?|health|inc|io|tech|pay|security|data|bio|careers)?";

/**
 * The site a company's posts link to or write from, under its own name. Posts also mention customers,
 * tools and news, so any other address is ignored, and the one used most wins.
 */
export function siteInPosts(raw: string, names: string[]): string {
  const keys = [...new Set(names.map((n) => squash(shortName(n))))].filter((k) => k.length > 1);
  if (keys.length === 0) return "";
  const like = new RegExp(`^${AROUND}(?:${keys.join("|")})${AFTER}$`);
  const count = new Map<string, number>();
  for (const [, host] of raw.matchAll(/(?:https?:\/\/|@|\bwww\.)((?:[a-z0-9-]+\.)+[a-z]{2,})\b/gi)) {
    const h = host.toLowerCase().replace(/^www\./, "");
    if (NOT_THEIRS.test(h)) continue;
    const parts = h.split(".");
    const root = parts.slice(/^(?:co|com)$/.test(parts.at(-2)!) && parts.length > 2 ? -3 : -2);
    // "fay.health" and "warp.dev" are named by the whole address or by its first part.
    if (like.test(squash(root[0])) || keys.includes(squash(root.join("")))) count.set(root.join("."), (count.get(root.join(".")) ?? 0) + 1);
  }
  const best = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ? `https://${best}` : "";
}

/** The company's own site: named by its board, or linked from its posts under its own name. */
export function siteOf(host: Board["host"], page: string, name: string, posts: { url: string; text: string }[]): string {
  const said = host === "ashby" ? page.match(/"publicWebsite":"(https?:[^"]+)"/)?.[1].replace(/\\u002F|\\\//gi, "/") : null;
  const site = said && !NOT_THEIRS.test(new URL(said).host) ? said : siteIn(posts.map((p) => `${p.url}\n${p.text}`).join("\n"), name, null);
  try { return new URL(site).origin; } catch { return ""; }
}

/** Board names in Common Crawl's list of pages: "com,ashbyhq,jobs)/acme/123 2026...". */
export function slugsIn(index: string): string[] {
  const out = new Set<string>();
  for (const line of index.split("\n")) {
    const url = line.match(/"url": ?"([^"]+)"/)?.[1];
    const slug = url?.match(/^https?:\/\/(?:jobs\.ashbyhq\.com|(?:job-)?boards\.greenhouse\.io|jobs\.lever\.co)\/([^/?#"]+)/)?.[1];
    if (!slug) continue;
    try {
      const s = decodeURIComponent(slug);
      if (/^[\w][\w .&-]*$/.test(s) && !/^(?:embed|api|assets|users|meeting|robots\.txt|favicon\.ico|sitemap.*)$/i.test(s)) out.add(s);
    } catch { /* A broken address. */ }
  }
  return [...out];
}
