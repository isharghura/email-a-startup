/** The icons a page offers for itself, best first: big touch icons, then drawings, then small ones. */
export function iconsIn(html: string, base: string): string[] {
  const found: { url: string; score: number }[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(1).find(Boolean) ?? "";
    const rel = attr("rel").toLowerCase();
    const href = attr("href").replace(/&amp;/g, "&");
    if (!/\bicon\b|apple-touch-icon/.test(rel) || rel.includes("mask") || !href || href.startsWith("data:")) continue;
    const size = Number(attr("sizes").match(/\d+/)?.[0]) || 0;
    // Icons meant for dark pages are often white, which vanishes on a light card.
    const dark = /dark/.test(attr("media")) ? 500 : 0;
    try {
      found.push({ url: new URL(href, base).href, score: (rel.includes("apple") ? 300 : /svg/.test(href + attr("type")) ? 200 : Math.min(size, 256)) - dark });
    } catch { /* A broken link is skipped. */ }
  }
  const ranked = found.sort((a, b) => b.score - a.score).map((f) => f.url);
  return [...new Set([...ranked, new URL("/apple-touch-icon.png", base).href, new URL("/favicon.ico", base).href])].slice(0, 5);
}

/** What an image really is, read from its first bytes. Error pages sent as images come out null. */
export function imageType(b: Uint8Array): string | null {
  const starts = (...n: number[]) => n.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0, 0, 1, 0)) return "image/x-icon";
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57) return "image/webp";
  const head = new TextDecoder().decode(b.subarray(0, 600));
  return /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)?(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head) ? "image/svg+xml" : null;
}

/** The sentence a site uses to describe itself in search results. */
export function aboutIn(html: string): string {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (/(?:name|property)\s*=\s*["'](?:og:)?description["']/i.test(tag)) {
      const text = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean);
      if (text) return text;
    }
  }
  return "";
}
