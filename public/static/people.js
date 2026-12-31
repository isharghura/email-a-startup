// Works out who to write to and where. The guesses happen on this device and are never stored on the site.

const fold = (s) => s.replace(/ł/gi, "l").replace(/ø/gi, "o").replace(/ß/g, "ss").replace(/æ/gi, "ae").normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
export const firstName = (name) => name.trim().split(/\s+/)[0] ?? "";

/** Where a person's work address usually is, most likely first. Small companies mostly use the first name alone. */
export function guesses(name, website) {
  let host;
  try { host = new URL(website).host.replace(/^www\./, ""); } catch { return []; }
  const words = name.trim().split(/\s+/).map(fold).filter(Boolean);
  if (words.length === 0) return [];
  const [a, z] = [words[0], words.at(-1)];
  return [...new Set(words.length > 1 ? [a, `${a}.${z}`, `${a}${z}`, `${a[0]}${z}`] : [a])].map((n) => `${n}@${host}`);
}

/** The founder a published address belongs to, if any, so the email can greet them by name. */
export const ownerOf = (address, founders) => founders.find((f) => guesses(f, `https://${address.split("@")[1]}`).includes(address)) ?? null;
