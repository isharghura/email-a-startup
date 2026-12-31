// Rounds and investors from aifunding.me, whose API is open to websites that link back to it.
import { INVESTORS } from "../public/static/investors.js";
import { hostOf, isLate, laterRound, stageOf } from "./boards.ts";
import { every, json } from "./web.ts";

export interface Funding { slug: string; name: string; site: string; round: string | null; late: boolean; investors: string[]; founders: string[] }
interface Company { slug: string; name: string; websiteUrl: string | null; founderName?: string | null }
interface Round { companySlug: string; stage: string | null; investors: { name: string }[] }

/** Accel-KKR is a different firm from Accel. */
export const knownIn = (names: string[]) => {
  const all = names.filter((n) => !/accel-kkr/i.test(n));
  return INVESTORS.filter((i) => all.some((n) => i.re.test(n))).map((i) => i.id);
};

export function fundingFrom(companies: Company[], rounds: Round[]): Funding[] {
  const by = new Map<string, Round[]>();
  for (const r of rounds) by.set(r.companySlug, [...(by.get(r.companySlug) ?? []), r]);
  return companies.filter((c) => c.websiteUrl && hostOf(c.websiteUrl)).map((c) => {
    const mine = by.get(c.slug) ?? [];
    const stages = mine.map((r) => stageOf(r.stage));
    const round = stages.filter((s) => s !== "Late").reduce(laterRound, null);
    return { slug: c.slug, name: c.name, site: c.websiteUrl!, round, late: stages.includes("Late") || isLate(round), investors: knownIn(mine.flatMap((r) => r.investors.map((i) => i.name))), founders: (c.founderName ?? "").split(/,? and | & |, /).map((n) => n.trim()).filter((n) => n.includes(" ")) };
  });
}

export async function funding(): Promise<Funding[]> {
  // They ask for no more than 60 requests a minute.
  const turn = every(1_050);
  const all = async <T>(what: string): Promise<T[]> => {
    const rows: T[] = [];
    for (let total = 1; rows.length < total;) {
      await turn();
      const got = await json<{ data: T[]; meta: { total: number } }>(`https://aifunding.me/api/v1/${what}?limit=100&offset=${rows.length}`);
      if (got.data.length === 0) break;
      rows.push(...got.data);
      total = got.meta.total;
    }
    return rows;
  };
  const companies = await all<Company>("companies");
  return fundingFrom(companies, await all<Round>("rounds"));
}
