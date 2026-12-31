// Ranks startups against one person's skills. Runs in the browser, so a resume never leaves it.

/** Skills few startups mention count for more than ones nearly all of them do. */
export function weights(startups) {
  const seen = new Map();
  for (const s of startups) for (const k of allSkills(s)) seen.set(k, (seen.get(k) ?? 0) + 1);
  return new Map([...seen].map(([k, n]) => [k, Math.min(4, Math.log(1 + startups.length / n))]));
}

export const allSkills = (s) => new Set([...s.skills, ...s.jobs.flatMap((j) => j.skills)]);

/** Whether a job is somewhere the person asked for. A post with no place is kept. */
const inCity = (job, city) => city === "any" || !job.cities || job.cities.length === 0 || job.cities.includes(city);

/** A job in a city we don't list, such as Bengaluru, has a place but no known city. */
const elsewhere = (job, city) => city !== "any" && job.place && (job.cities ?? []).length === 0;

export function openJobs(s, want) {
  return s.jobs.filter((j) =>
    inCity(j, want.city) && !elsewhere(j, want.city)
    && (want.kind === "any" || j.kinds.includes(want.kind))
    && !(want.early && j.senior)
    && !(want.visa && j.visa === "no"));
}

/**
 * want: { city, kind, early, visa, skills: string[] }
 * Returns the startups worth showing, best first, each with its fitting jobs and shared skills.
 */
export function match(startups, want) {
  const w = weights(startups);
  const mine = new Set(want.skills);
  const rows = [];
  for (const s of startups) {
    if (want.city !== "any" && !s.cities.includes(want.city)) continue;
    if (want.backer && want.backer !== "any" && !s.investors.includes(want.backer)) continue;
    if (want.visa && s.visa === "no") continue;
    const jobs = openJobs(s, want)
      .map((j) => ({ ...j, shared: rarest(j.skills.filter((k) => mine.has(k)), w) }))
      .sort((a, b) => sum(b.shared, w) - sum(a.shared, w));
    // Someone who picked a kind of work shouldn't see companies known to be hiring only for others.
    if (want.kind !== "any" && s.jobs.length > 0 && jobs.length === 0) continue;
    const shared = rarest([...new Set([...(jobs[0]?.shared ?? []), ...s.skills.filter((k) => mine.has(k))])], w);
    const fit = sum(shared, w);
    // Some say they're hiring on a page we don't read. They stay, below the real matches.
    if (mine.size > 0 && fit === 0 && !(s.hiring && s.jobs.length === 0)) continue;
    let score = fit;
    if (jobs.length > 0) score += 2;
    else if (s.hiring) score += 1;
    if (want.early && jobs.some((j) => j.early)) score += 2;
    if (s.contact) score += 0.5;
    if (s.team && s.team <= 20) score += 1;
    // The more openings there are, the bigger the company and the less one email counts.
    if (s.open > 10) score -= Math.min(6, Math.log2(s.open / 10) * 1.5);
    if (s.raised || s.funded || s.investors?.length) score += 1.5;
    score += Math.max(0, 1.5 - s.age / 8);
    rows.push({ startup: s, jobs, shared, fit, score });
  }
  rows.sort((a, b) => (b.fit > 0) - (a.fit > 0) || b.score - a.score || a.startup.age - b.startup.age || a.startup.name.localeCompare(b.startup.name));
  const best = Math.max(...rows.map((r) => r.fit), 1);
  for (const r of rows) r.bars = mine.size === 0 || r.fit === 0 ? 0 : Math.max(1, Math.round((r.fit / best) * 5));
  return rows;
}

const rarest = (skills, w) => skills.sort((a, b) => (w.get(b) ?? 0) - (w.get(a) ?? 0));
const sum = (skills, w) => skills.reduce((t, k) => t + (w.get(k) ?? 0), 0);

export const nameKey = (name) =>
  name.toLowerCase().replace(/\b(inc|corp|corporation|incorporated|co|company|labs?|technologies|pbc|ltd|llc)\b\.?/g, "").replace(/[^a-z0-9]/g, "");

const host = (site) => { try { return new URL(site).host.replace(/^www\./, ""); } catch { return ""; } };

/**
 * One startup can be in several sources. The first list knows the most about it, and takes what the others add.
 * An address only carries over when it's at the startup's own domain, since two companies can share a name.
 */
export function joinSources(...lists) {
  const byName = new Map();
  const ids = new Map();
  for (const s of lists.flat()) {
    const key = nameKey(s.name) || s.id;
    const first = byName.get(key);
    ids.set(s.id, first ?? s);
    if (!first) { byName.set(key, s); continue; }
    const own = host(first.website);
    const domain = s.contact?.split("@")[1];
    if (!own || (own !== domain && own !== host(s.website))) continue;
    if (domain === own) first.contact ??= s.contact;
    first.funded ??= s.funded;
    first.founders ??= s.founders;
    first.investors = [...new Set([...first.investors, ...s.investors])];
  }
  return { startups: [...byName.values()], ids };
}

/** Puts a raise on the startup it belongs to. Same name and same city, or it's left on its own. */
export function joinRaises(startups, raises) {
  const byName = new Map(startups.map((s) => [nameKey(s.name), s]));
  const alone = [];
  for (const r of raises) {
    const s = byName.get(nameKey(r.name));
    if (s && r.cities.some((c) => s.cities.includes(c))) {
      if (!s.raised || s.raised.date < r.date) s.raised = r;
    } else alone.push(r);
  }
  return alone.sort((a, b) => b.date.localeCompare(a.date));
}
