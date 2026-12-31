import type { Ranked, Skill, Startup } from "./types.ts";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole words only, so "eval" doesn't match "medieval". A trailing * matches any ending. */
export function mentions(text: string, term: string): boolean {
  const open = term.endsWith("*");
  const body = escape(open ? term.slice(0, -1) : term);
  return new RegExp(`(?<![\\w])${body}${open ? "" : "(?![\\w])"}`, "i").test(text);
}

/** Why someone who isn't a US citizen or resident can't take the job, if the post says so. */
export function blockedForVisa(text: string): string | null {
  const m = text.match(
    /U\.?S\.? persons? required|U\.?S\.? citizen(?:ship)?(?: is)? required|(?:cannot|can't|unable to|not able to|do not|don't) (?:currently )?sponsor[^.\n]*|no visa sponsorship|sponsorship is not (?:available|offered|provided)|U\.?S\.? work authorization required|must (?:already )?(?:have|be) (?:US|U\.S\.) work authori[sz](?:ation|ed)|must be (?:already )?authorized to work in the U|security clearance required/i,
  );
  return m ? m[0] : null;
}

const SENIOR = /\b(senior|sr|staff|principal|head of|lead)\b/i;
const EARLY = /\b(new grad\w*|recent grad\w*|early[- ]career|entry[- ]level|junior|intern(?:s|ship|ships)?)\b/i;
const ENGINEER = /\b(engineer|engineers|engineering|developer|developers|technical staff)\b/i;

/** True when every engineering role in a job post's first line is a senior one. */
export function seniorOnly(s: Startup): boolean {
  if (s.source !== "hn" || EARLY.test(s.text)) return false;
  const roles = s.text.split("\n")[0].split(/[|,;&]/).filter((r) => ENGINEER.test(r));
  return roles.length > 0 && roles.every((r) => SENIOR.test(r));
}

export function rank(startups: Startup[], skills: Skill[]): Ranked[] {
  return startups
    .map((startup) => {
      const hits = skills.filter((k) => k.terms.some((t) => mentions(startup.text, t)));
      let score = hits.reduce((sum, k) => sum + k.weight, 0);
      if (score > 0) {
        if (startup.hiring) score += 3;
        if (EARLY.test(startup.text)) score += 2;
        if (seniorOnly(startup)) score -= 3;
        if (startup.contact) score += 1;
        if (startup.teamSize && startup.teamSize >= 3 && startup.teamSize <= 20) score += 2;
        score += Math.max(0, 2 - startup.ageMonths / 6);
      }
      return { startup, score: Math.round(score * 10) / 10, matched: hits.map((k) => k.label) };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.startup.name.localeCompare(b.startup.name));
}
