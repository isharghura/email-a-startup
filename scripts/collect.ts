// Fetches the free sources and saves one list to private/startups.json.
import { writeFile } from "node:fs/promises";
import { fromHn, fromYc, type HnPost, type YcCompany } from "../src/sources.ts";
import type { Startup } from "../src/types.ts";

const MAX_AGE_MONTHS = 13;
const now = new Date();

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json() as Promise<T>;
}

const yc = (await json<YcCompany[]>("https://yc-oss.github.io/api/companies/all.json"))
  .filter((c) => c.status === "Active")
  .map((c) => fromYc(c, now))
  .filter((s) => s.ageMonths <= MAX_AGE_MONTHS);

const threads = await json<{ hits: { title: string; objectID: string }[] }>(
  "https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=9",
);
const hiring = threads.hits.filter((h) => h.title.includes("Who is hiring")).slice(0, 2);
const hn: Startup[] = [];
for (const [age, t] of hiring.entries()) {
  const month = t.title.match(/\((.+)\)/)?.[1] ?? "";
  const item = await json<{ children: HnPost[] }>(`https://hn.algolia.com/api/v1/items/${t.objectID}`);
  for (const p of item.children) {
    const s = fromHn(p, month, age);
    // A company that posts every month is kept once, from the newest thread.
    if (s && !hn.some((o) => o.name.toLowerCase() === s.name.toLowerCase())) hn.push(s);
  }
}

const all = [...yc, ...hn].filter((s) => s.cities.includes("sf") || s.cities.includes("nyc"));
await writeFile("private/startups.json", JSON.stringify(all, null, 1));
console.log(`${all.length} startups in SF or NYC: ${all.filter((s) => s.source === "yc").length} YC, ${all.filter((s) => s.source === "hn").length} Hacker News`);
