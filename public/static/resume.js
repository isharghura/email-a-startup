// Turns a resume file into text without it leaving the browser.

async function pdf(file) {
  const lib = await import("/vendor/pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent();
    pages.push(items.map((t) => (t.str ?? "") + (t.hasEOL ? "\n" : "")).join(""));
  }
  await task.destroy();
  return pages.join("\n");
}

/** A .docx is a zip with the words in word/document.xml. */
export async function docxText(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = view.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (name === "word/document.xml") {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + view.getUint32(at + 20, true));
      const packed = view.getUint16(at + 10, true) === 8;
      const xml = packed
        ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()
        : new TextDecoder().decode(data);
      return xml.replace(/<\/w:p>|<w:br\/>/g, "\n").replace(/<w:tab\/>/g, " ").replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error("no document inside");
}

export async function readResume(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdf(file);
  if (name.endsWith(".docx")) return docxText(await file.arrayBuffer());
  if (name.endsWith(".doc") || name.endsWith(".pages")) throw new Error("old format");
  return file.text();
}

/** The name on the first line and the first link, to save typing them into an email. */
export function details(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = (lines[0] ?? "").split(/\s{2,}|[|,]/)[0].trim();
  const name = /^[\p{L}.'-]+(?: [\p{L}.'-]+){1,3}$/u.test(first) ? first : "";
  const link = text.match(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com\/in)\/[\w-]+/i)?.[0] ?? "";
  return { name, link: link && !/^http/i.test(link) ? `https://${link}` : link };
}
