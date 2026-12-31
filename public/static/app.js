import { CITIES } from "./cities.js";
import { draft, gmailLink, mailLink, unfinished, words } from "./draft.js";
import { joinRaises, match } from "./match.js";
import { details, readResume } from "./resume.js";
import { KINDS, skillsIn } from "./skills.js";

const $ = (id) => document.getElementById(id);
const PAGE = 20;
const FOLLOW_UP_DAYS = 5;

// Everything about the person stays in this one entry on their own device.
const saved = (() => { try { return JSON.parse(localStorage.getItem("justraisin")) ?? {}; } catch { return {}; } })();
const state = { city: "sf", kind: "any", early: false, visa: false, skills: [], off: [], me: {}, sent: {}, ...saved };
const save = () => { try { localStorage.setItem("justraisin", JSON.stringify(state)); } catch { /* Private windows can refuse. */ } };

let startups = [];
let raises = [];
let hasRaises = false;
let tab = "matches";
let shown = PAGE;
let open = null;

/** Builds an element. Text always goes in as text, never as HTML. */
function el(tagName, props = {}, ...kids) {
  const e = document.createElement(tagName);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
  return e;
}

const link = (url, props, ...kids) =>
  /^https?:\/\//i.test(url ?? "") ? el("a", { href: url, target: "_blank", rel: "noopener", ...props }, ...kids) : el("span", props, ...kids);

const NS = "http://www.w3.org/2000/svg";
function svg(w, h, shapes) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.setAttribute("width", w); s.setAttribute("height", h); s.setAttribute("aria-hidden", "true");
  for (const [name, attrs] of shapes) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    s.append(n);
  }
  return s;
}

const bars = (n) => svg(38, 20, [1, 2, 3, 4, 5].map((i) => ["rect", { x: (i - 1) * 8, y: 17 - i * 3, width: 6, height: i * 3 + 3, rx: 1, class: i <= n ? "on" : "off" }]));

/** One small person for each teammate, up to eight. */
function people(n) {
  const count = Math.min(8, n);
  return svg(count * 9, 20, Array.from({ length: count }, (_, i) => [
    ["circle", { cx: i * 9 + 4, cy: 6, r: 2.6, class: "on" }],
    ["path", { d: `M${i * 9 + 0.5} 18v-3a3.5 3.5 0 0 1 7 0v3z`, class: "on" }],
  ]).flat());
}

/** A year as twelve ticks, with the months since they started filled in. */
const months = (age) => svg(47, 20, Array.from({ length: 12 }, (_, i) => ["rect", { x: i * 4, y: 6, width: 2.5, height: 11, rx: 1, class: i <= age ? "on" : "off" }]));

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, "")}M` : `$${Math.round(n / 1000)}K`);
const day = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dayOnly = (d) => day(`${d}T12:00:00`);
const fact = (label, figure, text) => el("li", { "aria-label": `${label}: ${text}` }, figure, el("span", {}, text));

function card({ startup: s, jobs, shared, bars: n }) {
  const age = s.source === "hn" ? (s.age === 0 ? "On Hacker News this month" : "On Hacker News last month") : s.age === 0 ? "Just started YC" : `YC ${s.age} mo ago`;
  const sent = state.sent[s.id];
  return el("article", { class: "card" },
    el("h3", {}, link(s.website || s.link, {}, s.name)),
    el("p", { class: "what" }, s.what),
    el("ul", { class: "facts" },
      n > 0 && fact("Fit", bars(n), ["", "Slight fit", "Some fit", "Good fit", "Strong fit", "Best fit"][n]),
      s.team && fact("Team", people(s.team), plural(s.team, "person", "people")),
      s.raised ? fact("Raised", months(0), `${money(s.raised.amount)} on ${dayOnly(s.raised.date)}`) : fact("Age", s.source === "yc" ? months(s.age) : null, age),
      s.funded && el("li", {}, `Says ${s.funded}`)),
    shared.length > 0 && el("p", { class: "shared" }, el("b", {}, "In common: "), shared.slice(0, 6).join(", ")),
    s.visa === "yes" && el("p", { class: "yes" }, "Says it sponsors visas"),
    s.visa === "no" && el("p", { class: "no" }, "A job post rules out visa sponsorship"),
    jobs.length > 0
      ? el("ul", { class: "jobs" }, jobs.slice(0, 3).map((j) => el("li", {}, link(j.url, {}, j.title), j.place && el("span", {}, j.place))),
        jobs.length > 3 && el("li", {}, link(s.website || s.link, {}, `${jobs.length - 3} more`)))
      : el("p", { class: "nojobs" }, s.hiring ? link(s.link, {}, "Says it's hiring. See its page") : "No open jobs found"),
    el("div", { class: "actions" },
      el("button", { class: "button main", type: "button", onclick: () => compose(s, jobs, shared) }, sent ? "Write again" : s.contact ? "Write email" : "Write to them"),
      el("span", { class: "how" }, sent ? `Sent ${day(sent.at)}` : s.contact ? "Address posted" : "No address posted")));
}

function raiseCard(r) {
  const search = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  return el("article", { class: "card" },
    el("h3", {}, link(search(`${r.name} startup ${r.place}`), {}, r.name)),
    el("p", { class: "raise" }, el("b", {}, money(r.amount)), ` raised, ${dayOnly(r.date)}`),
    el("p", { class: "what" }, [r.place, r.field].filter(Boolean).join(", ")),
    r.people.length > 0 && el("p", { class: "shared" }, el("b", {}, "Run by "), ...r.people.flatMap((p, i) => [i ? " and " : "", link(search(`${p} ${r.name} linkedin`), {}, p)])),
    el("p", {}, link(r.link, {}, "SEC filing")));
}

function sentCard([id, e]) {
  const due = new Date(new Date(e.at).getTime() + FOLLOW_UP_DAYS * 86_400_000);
  const late = due <= new Date();
  const set = (change) => { if (change) Object.assign(e, change); else delete state.sent[id]; save(); render(); };
  return el("article", { class: "card" },
    el("h3", {}, link(e.link, {}, e.name)),
    el("p", { class: "what" }, `Sent ${day(e.at)}${e.to ? ` to ${e.to}` : ""}`),
    e.replied ? el("p", { class: "yes" }, "They replied")
      : e.followed ? el("p", {}, "Followed up. Leave it there.")
      : el("p", { class: late ? "no" : "" }, late ? "Follow up now, once" : `Follow up ${day(due)}`),
    el("div", { class: "actions" },
      !e.replied && el("button", { class: "button", type: "button", onclick: () => set({ replied: true }) }, "They replied"),
      !e.replied && !e.followed && el("button", { class: "button", type: "button", onclick: () => set({ followed: true }) }, "Followed up"),
      el("button", { class: "link", type: "button", onclick: () => set(null) }, "Remove")));
}

const active = () => state.skills.filter((k) => !state.off.includes(k));

function render() {
  const rows = match(startups, { ...state, skills: active() });
  const near = raises.filter((r) => state.city === "any" || r.cities.includes(state.city));
  const sent = Object.entries(state.sent).sort((a, b) => b[1].at.localeCompare(a[1].at));
  $("n-matches").textContent = startups.length ? rows.length : "";
  $("n-raises").textContent = near.length || "";
  $("n-sent").textContent = sent.length || "";
  $("tab-raises").hidden = raises.length === 0;
  $("sec").hidden = !hasRaises;
  for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));

  const all = { matches: rows, raises: near, sent }[tab];
  const make = { matches: card, raises: raiseCard, sent: sentCard }[tab];
  const none = {
    matches: state.skills.length ? "Nothing fits all of that. Try another city, or any kind of work." : "Nothing here yet. Try another city.",
    raises: "No filings for this city in the last four months.",
    sent: "Emails you mark as sent show up here, with a day to follow up.",
  }[tab];
  $("list").replaceChildren(...(all.length ? all.slice(0, shown).map(make) : [el("p", { class: "empty" }, none)]));
  $("more").hidden = all.length <= shown;

  $("no-resume").hidden = state.skills.length > 0;
  $("has-resume").hidden = state.skills.length === 0;
  $("skill-count").textContent = `${plural(active().length, "skill")} from your resume`;
  $("skills").replaceChildren(...state.skills.map((k) => {
    const on = !state.off.includes(k);
    return el("li", {}, el("button", { type: "button", "aria-pressed": String(on), onclick: () => {
      state.off = on ? [...state.off, k] : state.off.filter((o) => o !== k);
      save(); render();
    } }, k));
  }));
}

// ---------- Resume

const problem = (text) => { $("resume-error").textContent = text; $("resume-error").hidden = !text; };

function useResume(text) {
  const skills = skillsIn(text);
  if (skills.length === 0) {
    problem(text.trim().length < 80 ? "There's no text in that file. If it's a scan, paste your resume instead." : "No skills we know were found in that. Try pasting more of your resume.");
    return;
  }
  problem("");
  const found = details(text);
  state.skills = skills;
  state.off = [];
  state.me = { ...state.me, name: state.me.name || found.name, link: state.me.link || found.link };
  shown = PAGE; tab = "matches";
  save(); render();
}

$("file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  problem("");
  try { useResume(await readResume(file)); } catch (err) {
    console.error(err);
    problem("That file couldn't be read. Try a PDF or .docx, or paste your resume instead.");
  }
});
$("paste").addEventListener("click", () => { $("paste-box").hidden = !$("paste-box").hidden; if (!$("paste-box").hidden) $("paste-text").focus(); });
$("paste-go").addEventListener("click", () => { useResume($("paste-text").value); if (state.skills.length) $("paste-text").value = ""; });
$("reset").addEventListener("click", () => { state.skills = []; state.off = []; save(); render(); });

// ---------- Writing

function compose(s, jobs, shared) {
  open = { s, jobs, shared };
  state.me.why = "";
  $("compose-title").textContent = s.name;
  $("to").replaceChildren(...(s.contact ? ["To ", el("b", {}, s.contact)]
    : ["They haven't posted an address. ", link(s.link, {}, s.source === "yc" ? "Find a founder on their YC page" : "Reply through their post"), " or use the form on ", link(jobs[0]?.url || s.website || s.link, {}, "their site"), "."]));
  $("job").replaceChildren(...jobs.slice(0, 10).map((j, i) => el("option", { value: i }, j.title)), el("option", { value: -1 }, "No job in particular"));
  $("job-label").hidden = jobs.length === 0;
  for (const k of ["why", "who", "proud", "name", "link"]) $(k).value = state.me[k] ?? "";
  // With nowhere to send it, the text is headed for a form or a message.
  $("gmail").textContent = s.contact ? "Open in Gmail" : "Gmail draft";
  $("gmail").classList.toggle("main", Boolean(s.contact));
  $("copy").classList.toggle("main", !s.contact);
  $(s.contact ? "gmail" : "copy").parentElement.prepend($(s.contact ? "gmail" : "copy"));
  $("mark").textContent = "I sent it";
  write();
  $("compose").showModal();
  $("compose").scrollTop = 0;
}

function write() {
  const job = open.jobs[Number($("job").value)];
  const d = draft({ company: open.s.name, job, shared: job ? job.shared : open.shared, me: state.me });
  $("subject").value = d.subject;
  $("body").value = d.body;
  links();
}

function links() {
  const [subject, body] = [$("subject").value, $("body").value];
  const n = words(body);
  const blank = unfinished(body);
  $("count").textContent = `${plural(n, "word")}${n > 120 ? ", aim for under 120" : ""}`;
  $("hint").textContent = blank ? "Fill in the parts in brackets first." : "Read it once more. These open a draft, and you press send.";
  $("gmail").href = gmailLink(open.s.contact, subject, body);
  $("mail").href = mailLink(open.s.contact, subject, body);
  for (const id of ["gmail", "mail"]) $(id).setAttribute("aria-disabled", String(blank));
  $("copy").disabled = blank;
}

for (const k of ["why", "who", "proud", "name", "link"]) $(k).addEventListener("input", (e) => { state.me[k] = e.target.value; save(); write(); });
$("job").addEventListener("change", write);
for (const id of ["subject", "body"]) $(id).addEventListener("input", links);
for (const id of ["gmail", "mail"]) $(id).addEventListener("click", (e) => { if (e.currentTarget.getAttribute("aria-disabled") === "true") e.preventDefault(); });
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("body").value); $("hint").textContent = "Copied."; } catch { $("body").select(); $("hint").textContent = "Your browser blocked copying. The text is selected, so copy it by hand."; }
});
$("mark").addEventListener("click", () => {
  const { s } = open;
  state.sent[s.id] = { name: s.name, link: s.website || s.link, to: s.contact, at: new Date().toISOString() };
  save(); $("compose").close(); render();
});

// ---------- Filters

$("city").replaceChildren(...CITIES.map((c) => el("option", { value: c.id }, c.label)), el("option", { value: "any" }, "Anywhere"));
$("kind").replaceChildren(el("option", { value: "any" }, "Any"), ...KINDS.map((k) => el("option", { value: k.id }, k.label)));
for (const id of ["city", "kind"]) { $(id).value = state[id]; $(id).addEventListener("change", (e) => { state[id] = e.target.value; shown = PAGE; save(); render(); }); }
for (const id of ["early", "visa"]) { $(id).checked = state[id]; $(id).addEventListener("change", (e) => { state[id] = e.target.checked; shown = PAGE; save(); render(); }); }
for (const b of document.querySelectorAll("[data-tab]")) b.addEventListener("click", () => { tab = b.dataset.tab; shown = PAGE; render(); });
$("more").addEventListener("click", () => { shown += PAGE; render(); });

try {
  const res = await fetch("/api/startups");
  if (!res.ok) throw new Error(String(res.status));
  const data = await res.json();
  startups = [...data.yc, ...data.hn];
  hasRaises = data.raises.length > 0;
  raises = joinRaises(startups, data.raises);
  if (data.updated) $("updated").textContent = `Updated ${day(data.updated)}.`;
  render();
} catch (err) {
  console.error(err);
  render();
  $("list").replaceChildren(el("p", { class: "empty" }, "The list didn't load. Reload to try again."));
}
