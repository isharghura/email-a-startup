// The founders a company names itself, on its about page or in its job posts. Names only, never addresses.

const WORD = "[A-Z][\\p{Ll}’'-]+(?:[A-Z][\\p{Ll}]+)?";
const NAME = `(?:${WORD}|[A-Z]{2})(?: [A-Z]\\.)?(?: (?:de|van|von|der|la|el|al|bin))*(?: ${WORD}){1,2}`;
const WHOLE = new RegExp(`^${NAME}$`, "u");
/** Capitalised words that sit where a name would. */
const NOT_A_NAME = /\b(?:the|our|we|meet|team|founders?|founding|co|ceo|cto|coo|chief|officer|engineer(?:ing|s)?|product|sales|head|vp|director|manager|labs?|health|capital|ventures?|partners|university|stanford|harvard|mit|google|meta|stripe|openai|deepmind|apple|amazon|microsoft|palantir|uber|airbnb|san|new|york|francisco|united|states|about|read|learn|more|series|ai|inc|company|former|ex|serial|technical|veterans?|researchers?|phds?|professors?|linkedin|twitter|view|profile|see|open|join|us|story|mission|careers?|school|institute|research|security|software|computer|science|robotics|combinator|hiring|managers?|follow|contact|book|demo|get|started|request|try|apply|sign|log|watch|download|talk|sales|support)\b/i;
const isName = (s: string) => WHOLE.test(s) && !/^(?:I[’']m|[A-Z]{2} \S+ )/.test(s) && !NOT_A_NAME.test(s) && !/ (?:De|Van|Von|Der|La|El|Al|Bin)$/.test(s);

const fold = (s: string) => s.normalize("NFD").replace(/[^\p{L}]/gu, "").toLowerCase();

const NICK = [["dave", "david"], ["mike", "michael"], ["bill", "william"], ["bob", "robert"], ["jim", "james"], ["tony", "anthony"], ["andy", "andrew"]];

/** One list from several, with each person once. */
export function together(...lists: string[][]): string[] {
  const seen = new Map<string, string>();
  // Dan Katzman and Daniel Katzman are one person.
  const same = (a: string, b: string) => {
    const [x, y] = [a, b].map((n) => n.split(" ").map(fold));
    return fold(a) === fold(b) || (x.at(-1) === y.at(-1) && (x[0].startsWith(y[0]) || y[0].startsWith(x[0]) || NICK.some((k) => k.includes(x[0]) && k.includes(y[0]))));
  };
  for (const n of lists.flat()) if (![...seen.values()].some((o) => same(o, n))) seen.set(fold(n), n);
  return [...seen.values()].slice(0, 4);
}

/** Founders a site lists for search engines: "founder": [{ "@type": "Person", "name": "Jane Doe" }]. */
export function foundersInData(html: string, company: string): string[] {
  return together([...html.matchAll(/"founders?"\s*:\s*(\[[^\]]*\]|\{[^}]*\})/g)].flatMap((m) => [...m[1].matchAll(/"name"\s*:\s*"([^"]+)"/g)].map((n) => n[1].trim()))
    .filter((n) => /^\p{Lu}[^\d@,]+$/u.test(n) && n.split(" ").length > 1 && n.split(" ").length < 6 && !NOT_A_NAME.test(n) && fold(n) !== fold(company)));
}

const INBOXES = ["founders?", "jobs?", "careers?", "hiring", "talent", "recruiting", "people", "join", "work", "team", "hello", "hi", "hey", "contact", "info"].map((w) => new RegExp(`^${w}@`));

/** An address a company put on its own site: a founder's, or an inbox meant for this. Anyone else's is left alone. */
export function addressIn(html: string, website: string, founders: string[]): string | null {
  let host: string;
  try { host = new URL(website).host.replace(/^www\./, "").toLowerCase(); } catch { return null; }
  const all = [...new Set((html.replace(/\\u003[ce]/gi, " ").match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi) ?? []).map((e) => e.toLowerCase()))].filter((e) => e.endsWith(`@${host}`));
  const theirs = founders.flatMap((n) => { const w = n.split(" ").map(fold); return [w[0], w.join(""), w[0] + w.at(-1), w[0][0] + w.at(-1)]; });
  return all.find((e) => theirs.includes(e.split("@")[0].replace(/[._-]/g, "")))
    ?? INBOXES.map((re) => all.find((e) => re.test(e))).find(Boolean) ?? null;
}

const TITLE = /^(?:(?:our|technical)\s+)?(?:co-?\s?founders?|founders?|founding ceo|(?:ceo|cto|coo|cpo|president|chief executive(?: officer)?|chief technology officer)\s*(?:,|&|and|\/|\+|\||-|–)\s*(?:co-?\s?)?founder)\b/i;

/** A team page puts a name in one element and the title in the next. "Founder, Acme" beside a quote is a customer. */
export function foundersOnPage(html: string, company: string): string[] {
  const text = html.replace(/<(script|style|svg|noscript|nav|footer|blockquote)\b[\s\S]*?<\/\1>/gi, "\n").replace(/<!--[\s\S]*?-->/g, "").replace(/<(?!\/?(?:b|i|em|strong|span|a)\b)[^>]+>/gi, "\n").replace(/<[^>]+>/g, "\n");
  const lines = text.replace(/&amp;/g, "&").replace(/&#(?:x27|39);|&rsquo;/g, "'").replace(/&nbsp;/g, " ").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: string[] = [];
  const ours = (title: string) => {
    const rest = title.replace(/\b(?:co-?\s?founders?|founders?|founding|ceo|cto|coo|cpo|cso|president|chief|executive|technology|product|operating|scientific|science|officer|technical|our|and|of|at|engineer|head|engineering)\b/gi, "").replace(/[^\p{L}]/gu, "").toLowerCase();
    return !rest || company.toLowerCase().replace(/[^\p{L}]/gu, "").includes(rest);
  };
  lines.forEach((l, i) => {
    // A long line or a "Read more" above a name is a customer's quote.
    if (/^["“]|["”]$|^read more$/i.test(lines[i - 1] ?? "")) return;
    const same = l.match(/^(.+?)\s*(?:,|\||–|—| - )\s*(.+)$/);
    if (same && isName(same[1]) && TITLE.test(same[2]) && ours(same[2])) out.push(same[1]);
    else if (isName(l) && TITLE.test(lines[i + 1] ?? "") && lines[i + 1].length < 70 && ours(lines[i + 1])) out.push(l);
  });
  return [...new Set(out)].slice(0, 4);
}

const SKIP = /\b(?:backed|investors?|angels?|invested|former(?:ly)?|previously|ex-|customers?|advis[oe]rs?|like|such as|including|alongside)\b/i;
const LIST = `${NAME}(?:(?:, | and | & |, and )${NAME}){0,3}`;
const FOUNDED = new RegExp(`\\b(?:[Ff]ounded|[Ss]tarted)(?: in \\d{4})? by (?:(?:brothers|siblings|friends) )?(${LIST})`, "u");
const TITLED = new RegExp(`\\b(?:[Oo]ur|[Tt]he|with|to|from|by) (?:[Cc]o-?)?(?:[Ff]ounders?|CEO|CTO)(?:(?: and | & |\\/|, )(?:[Cc]o-?[Ff]ounder|CEO|CTO|[Ff]ounder))?,? (${LIST})`, "u");
const AFTER = new RegExp(`(${NAME}),? \\(?(?:our |the )?(?:[Cc]o-?)?(?:[Ff]ounder|CEO)(?:(?: and | & |\\/)(?:[Cc]o-?[Ff]ounder|CEO|CTO|[Ff]ounder))?\\b(?!(?:,|\\/| ?@| of| at)? ?(?:@ ?)?(?!C[A-Z]O\\b)[A-Z])(?! (?:of|at|@))`, "u");

/** "Founded by Jane Doe and John Roe", "you'll work with our CEO, Jane Doe". */
export function foundersInPosts(texts: string[]): string[] {
  const seen = new Map<string, number>();
  for (const text of new Set(texts)) {
    const here = new Set<string>();
    for (const line of text.split(/[.!?](?=\s+[A-Z"(])|\n+/)) {
      for (const re of [FOUNDED, TITLED, AFTER]) {
        const m = line.match(re);
        if (!m || SKIP.test(line.slice(re === FOUNDED ? Math.max(0, m.index! - 60) : 0, m.index! + m[0].length))) continue;
        for (const n of m[1].split(/, and | and | & |, /)) if (isName(n.trim())) here.add(n.trim());
      }
    }
    for (const n of here) seen.set(n, (seen.get(n) ?? 0) + 1);
  }
  return [...seen].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 4);
}

/** The page most likely to name the founders, among a home page's own links. */
export function aboutLink(html: string, home: string): string | null {
  const base = new URL(home);
  const links = [...html.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), base); } catch { return null; } })
    .filter((u) => u !== null && /^https?:$/.test(u.protocol) && u.host.replace(/^www\./, "") === base.host.replace(/^www\./, "")) as URL[];
  for (const re of [/^\/(?:[a-z]{2}\/)?(?:company\/|about\/)?(?:our-)?(?:team|founders|leadership|people)\/?$/i, /^\/(?:[a-z]{2}\/)?(?:company\/)?about(?:-us)?\/?$/i, /^\/(?:[a-z]{2}\/)?(?:company|our-story|story|mission)\/?$/i]) {
    const hit = links.find((u) => re.test(u.pathname));
    if (hit) return hit.href;
  }
  return null;
}
