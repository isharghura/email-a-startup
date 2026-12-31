// Ranks private/startups.json against private/skills.json.
import { readFile, writeFile } from "node:fs/promises";
import { blockedForVisa, rank } from "../src/rank.ts";
import type { Skill, Startup } from "../src/types.ts";

const read = async <T>(p: string) => JSON.parse(await readFile(p, "utf8")) as T;
const startups = await read<Startup[]>("private/startups.json");
const skills = await read<Skill[]>("private/skills.json");
const top = Number(process.argv[2] ?? 100);

const blocked = startups.filter((s) => blockedForVisa(s.text));
const ranked = rank(startups.filter((s) => !blockedForVisa(s.text)), skills);
await writeFile("private/ranked.json", JSON.stringify(ranked.slice(0, top), null, 1));
console.log(`${ranked.length} matched, ${blocked.length} left out over work status: ${blocked.map((s) => s.name).join(", ")}`);
for (const [i, r] of ranked.slice(0, top).entries()) {
  const s = r.startup;
  console.log(`${i + 1}. ${r.score} ${s.name} [${s.when}, ${s.teamSize ?? "?"} people, ${s.cities.join("+")}${s.hiring ? ", hiring" : ""}] ${r.matched.join(", ")} | ${s.text.split("\n")[0].slice(0, 110)}`);
}
