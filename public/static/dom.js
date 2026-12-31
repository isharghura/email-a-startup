// Small helpers for building the page. Text always goes in as text, never as HTML.

export function el(tagName, props = {}, ...kids) {
  const e = document.createElement(tagName);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "value") e.value = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(2).filter((k) => k != null && k !== false && k !== ""));
  return e;
}

export const web = (url) => /^https?:\/\//i.test(url ?? "");
export const out = (url, props, ...kids) => (web(url) ? el("a", { href: url, target: "_blank", rel: "noopener", ...props }, ...kids) : el("span", {}, ...kids));

function svg(w, h, shapes, props = {}) {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${w} ${h}`, width: w, height: h, "aria-hidden": "true", ...props })) s.setAttribute(k, v);
  for (const [name, attrs] of shapes) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    s.append(n);
  }
  return s;
}

const path = (d, more = {}) => ["path", { d, ...more }];
const ICONS = {
  find: [["circle", { cx: 11, cy: 11, r: 6.5 }], path("m16 16 5 5")],
  raised: [path("M12 20V5M6 11l6-6 6 6")],
  saved: [path("M6 4h12v16l-6-4.5L6 20z")],
  sent: [path("M3 11.5 21 4l-5 17-4-7z"), path("m12 14 9-10")],
  back: [path("m15 5-7 7 7 7")],
};
export const icon = (name, on) => svg(24, 24, ICONS[name], { class: `icon${on ? " full" : ""}` });

/** Five bars for how well a startup fits. */
export const bars = (n) => svg(38, 20, [1, 2, 3, 4, 5].map((i) => ["rect", { x: (i - 1) * 8, y: 17 - i * 3, width: 6, height: i * 3 + 3, rx: 1, class: i <= n ? "on" : "off" }]));

/** One small person for each teammate, up to eight. */
export function people(n) {
  const count = Math.min(8, n);
  return svg(count * 9, 20, Array.from({ length: count }, (_, i) => [
    ["circle", { cx: i * 9 + 4, cy: 6, r: 2.6, class: "on" }],
    path(`M${i * 9 + 0.5} 18v-3a3.5 3.5 0 0 1 7 0v3z`, { class: "on" }),
  ]).flat());
}
