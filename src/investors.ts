import { INVESTORS } from "../public/static/investors.js";

// "Benchmark" and "Index" are ordinary words, so names only count in a sentence about backing.
const BACKING = /\b(?:backed by|backing from|funded by|funding from|investors?(?: include| including| like| such as|:)|(?:raised|raising)\b[^.]{0,80}\b(?:from|led by|with)|led by|supported by|investment from|invested in us|co-led)\b/i;
// "Sold to Sequoia-backed startups" is about customers, and "led by alumni of Accel" is about staff.
const OTHERS = /\b(?:customers?|clients?|alumni|formerly|previously|experience|candidates?|ex-|you(?:'ve| have))\b/i;

export function investorsIn(text: string): string[] {
  const found = new Set<string>();
  // "Garry Tan (YC & Initialized)" is where one person worked, not who invested.
  text = text.replace(/\b([A-Z][a-z]+ [A-Z][a-z]+) \([^)]*\)/g, "$1");
  // Company names end in "Inc." and amounts have dots, so a sentence ends at a dot, a space and a capital.
  for (const sentence of text.split(/(?<!\b(?:Inc|Co|Corp|Ltd|vs))[.!?](?=\s+[A-Z"(])|\n+/)) {
    const hit = BACKING.exec(sentence);
    if (!hit) continue;
    const names = sentence.slice(hit.index + hit[0].length, hit.index + 420);
    const stop = names.search(OTHERS);
    // "Raised from Accel and led by" already has a name inside the matched words.
    const part = `${hit[0]} ${stop < 0 ? names : names.slice(0, stop)}`;
    for (const i of INVESTORS) if (i.re.test(part)) found.add(i.id);
  }
  return INVESTORS.filter((i) => found.has(i.id)).map((i) => i.id);
}
