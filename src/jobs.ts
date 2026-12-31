import { citiesIn } from "../public/static/cities.js";
import { EARLY, SENIOR, kindsOf, skillsIn } from "../public/static/skills.js";
import { investorsIn } from "./investors.ts";
import { blockedForVisa } from "./rank.ts";
import { plain } from "./sources.ts";
import type { Job } from "./types.ts";

export interface Board { host: "ashby" | "greenhouse" | "lever"; slug: string }

/** The public job board a company's own page links to. Never guessed from its name. */
export function boardIn(html: string): Board | null {
  const find = (host: Board["host"], re: RegExp) => {
    const slug = html.match(re)?.[1];
    return slug && !["api", "embed", "v1", "assets"].includes(slug) ? { host, slug: decodeURIComponent(slug) } : null;
  };
  return find("ashby", /jobs\.ashbyhq\.com\/([\w.%-]+)/i)
    ?? find("greenhouse", /greenhouse\.io\/embed\/job_board(?:\/js)?\?(?:[^"']*&(?:amp;)?)?for=([\w-]+)/i)
    ?? find("greenhouse", /(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/([\w-]+)/i)
    ?? find("lever", /jobs\.lever\.co\/([\w.-]+)/i);
}

/** The same board as a page for people. */
export const boardPage = (b: Board) => ({ ashby: "https://jobs.ashbyhq.com/", greenhouse: "https://job-boards.greenhouse.io/", lever: "https://jobs.lever.co/" })[b.host] + b.slug;

export const boardUrl = (b: Board) => ({
  ashby: `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(b.slug)}`,
  greenhouse: `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(b.slug)}/jobs?content=true`,
  lever: `https://api.lever.co/v0/postings/${encodeURIComponent(b.slug)}?mode=json`,
})[b.host];

export function visaIn(text: string): "no" | "yes" | null {
  if (blockedForVisa(text)) return "no";
  return /(?:we|will|can|do|happy to|able to) (?:\w+ )?sponsor(?!ed)|visa sponsorship(?! (?:is )?(?:not|un))|sponsor(?:s|ing)? (?:\w+ )?visas?/i.test(text) ? "yes" : null;
}

// Job posts mention these in passing: "healthcare" as a benefit, "our recruiting process".
const PASSING = new Set(["Healthcare", "Recruiting", "Social media", "Content", "Customer support", "Operations", "Payments"]);

function jobSkills(title: string, text: string): string[] {
  const inTitle = new Set(skillsIn(title));
  return skillsIn(`${title}\n${text}`).filter((k) => !PASSING.has(k) || inTitle.has(k));
}

/** A job, with the investors its post names. The site shows those once, on the company. */
export function job(title: string, url: string, place: string, text: string): Job & { investors: string[]; text: string } {
  const where = place || title;
  return {
    title: title.trim().slice(0, 90),
    url,
    place: place.trim().slice(0, 60),
    cities: citiesIn(where),
    kinds: kindsOf(title),
    skills: jobSkills(title, text),
    early: EARLY.test(title) || /\bnew grads?\b|\brecent grad/i.test(text),
    senior: SENIOR.test(title),
    visa: visaIn(text),
    investors: investorsIn(text),
    text,
  };
}

export function jobsFrom(host: Board["host"], data: any): ReturnType<typeof job>[] {
  if (host === "ashby") {
    return (data.jobs ?? []).filter((j: any) => j.isListed !== false).map((j: any) =>
      job(j.title, j.jobUrl, [j.location, ...(j.secondaryLocations ?? []).map((l: any) => l.location), j.isRemote ? "Remote" : ""].filter(Boolean).join("; "), j.descriptionPlain ?? ""));
  }
  if (host === "greenhouse") {
    // Greenhouse escapes its HTML once more, so it takes two passes to reach the text.
    return (data.jobs ?? []).map((j: any) => job(j.title, j.absolute_url, j.location?.name ?? "", plain(plain(j.content ?? ""))));
  }
  return (Array.isArray(data) ? data : []).map((j: any) =>
    job(j.text, j.hostedUrl, [j.categories?.location, j.workplaceType === "remote" ? "Remote" : ""].filter(Boolean).join("; "),
      [j.descriptionPlain, ...(j.lists ?? []).map((l: any) => `${l.text}\n${plain(l.content ?? "")}`), j.additionalPlain].filter(Boolean).join("\n")));
}

const ROLE = /engineer|developer|staff|scientist|researcher|designer|product|sales|growth|marketing|operations|founding|intern|manager|analyst/i;

/** The roles in a Hacker News post's first line: "Company | Role, Role | Place | Full-time". */
export function jobsInPost(text: string, link: string): ReturnType<typeof job>[] {
  const parts = text.split("\n")[0].split("|").slice(1).map((p) => p.trim());
  const cities = parts.filter((p) => citiesIn(p).length > 0 && !ROLE.test(p)).join("; ");
  return parts.filter((p) => ROLE.test(p) && p.length < 160)
    .flatMap((p) => p.split(/,(?![^(]*\))|;|\s&\s(?![^(]*\))/)).map((t) => t.trim()).filter((t) => ROLE.test(t) && !/^https?:/.test(t))
    .slice(0, 6).map((t) => job(t, link, cities, text));
}

/** Links to single jobs on a company's own careers page: "/careers/founding-engineer". */
export function jobLinks(html: string, careersUrl: string): { title: string; url: string }[] {
  const base = new URL(careersUrl);
  const root = base.pathname.replace(/\/(index\.html?)?$/, "");
  const out = new Map<string, string>();
  for (const [, href, inner] of html.matchAll(/<a\s[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: URL;
    try { u = new URL(href.replace(/&amp;/g, "&"), base); } catch { continue; }
    if (u.host !== base.host || !root || !u.pathname.startsWith(`${root}/`) || u.pathname.replace(/\/$/, "") === root) continue;
    // A card often holds the title, place and "Apply" together, so the heading is preferred.
    const heading = inner.match(/<(h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? inner.replace(/<\/(?:div|p|span|li)>|<br\s*\/?>/gi, "\n");
    const title = plain(heading).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).find((l) => ROLE.test(l)) ?? "";
    if (title.length > 3 && title.length < 90 && !out.has(u.href)) out.set(u.href, title);
  }
  return [...out].slice(0, 8).map(([url, title]) => ({ title, url }));
}

/** "Acme is a ..." from a company's job posts, for sites that won't describe themselves to a script. */
export function introIn(name: string, texts: string[]): string {
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[\\n.!?]\\s*)(${safe}(?:'s mission)? (?:is|are|builds|makes|helps|gives|lets) [^\\n]{30,400}?[.!](?=\\s|$))`, "gm");
  for (const t of texts) {
    for (const [, line] of t.matchAll(re)) if (!/\b(hiring|seeking|looking for|equal|employer|committed|responsible|opportunity|growing)\b/i.test(line)) return line;
  }
  return "";
}

/** How a post says it's funded: "Series A", "Seed", "YC S25". */
export function fundedIn(text: string): string | null {
  const m = text.match(/\bseries [a-c]\b|\b(?:pre-)?seed(?:[- ](?:stage|funded|round))\b|\b(?:raised|closed)\b[^.\n]{0,30}\bseed\b|\(?\bYC ?[WSFX]\d\d\b/i)?.[0];
  if (!m) return null;
  return /yc/i.test(m) ? m.replace("(", "").toUpperCase() : /series/i.test(m) ? `Series ${m.at(-1)!.toUpperCase()}` : /pre-seed/i.test(m) ? "Pre-seed" : "Seed";
}
