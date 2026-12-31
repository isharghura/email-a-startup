import { CITIES } from "./cities.js";
import { bars, el, icon, out, people, web } from "./dom.js";
import { draft, followUp, gmailLink, mailLink, unfinished, words } from "./draft.js";
import { joinRaises, match, nameKey } from "./match.js";
import { INVESTORS } from "./investors.js";
import { details, readResume } from "./resume.js";
import { KINDS, skillsIn } from "./skills.js";

const PAGE = 20;
const FOLLOW_UP_DAYS = 5;
const DAY = 86_400_000;
const view = document.getElementById("view");
const nav = document.getElementById("nav");

// Everything about the person stays in this one entry on their own device.
const KEY = "emailastartup";
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
const state = { city: "any", kind: "any", backer: "any", early: false, visa: false, skills: [], off: [], me: {}, proud: "", sent: {}, saved: {}, hidden: {}, ...saved };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Private windows can refuse. */ } };

let startups = [];
let raises = [];
let loaded = false;
let shown = PAGE;
const scrolls = {};

// ---------- Small pieces

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, "")}M` : `$${Math.round(n / 1000)}K`);
const day = (d) => new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const button = (text, onclick, kind = "") => el("button", { type: "button", class: `button ${kind}`, onclick }, text);
const textButton = (text, onclick) => el("button", { type: "button", class: "link", onclick }, text);
const go = (to) => { location.hash = to; };
const find = (id) => startups.find((s) => s.id === id);
const search = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const linkedin = (q) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}`;
const active = () => state.skills.filter((k) => !state.off.includes(k));
const want = () => ({ city: state.city, kind: state.kind, backer: state.backer, early: state.early, visa: state.visa, skills: active() });
const dueOn = (e) => new Date(new Date(e.at).getTime() + FOLLOW_UP_DAYS * DAY);
const isDue = (e) => !e.replied && !e.followed && dueOn(e) <= new Date();
const FIT = ["", "Slight fit", "Some fit", "Good fit", "Strong fit", "Best fit"];

const fresh = (s) => (s.raised ? `Raised ${money(s.raised.amount)}, ${day(s.raised.date)}`
  : s.funded ? `Says ${s.funded}`
  : s.source === "vc" ? plural(s.open, "open job")
  : s.source === "hn" ? (s.age === 0 ? "Posted this month" : "Posted last month")
  : s.age === 0 ? "Joined YC this month" : `Joined YC ${plural(s.age, "month")} ago`);

const facts = (s, n) => el("ul", { class: "facts" },
  n > 0 && el("li", {}, bars(n), FIT[n]),
  s.team && el("li", {}, people(s.team), plural(s.team, "person", "people")),
  el("li", {}, fresh(s)));

/** A company's own icon, or its first letter when it has none. */
function logo(s) {
  const letter = () => el("span", { class: "logo", "aria-hidden": "true" }, (s.name.match(/[\p{L}\d]/u)?.[0] ?? "?").toUpperCase());
  if (!s.logo) return letter();
  return el("img", { class: "logo", src: `/logo/${s.id}`, alt: "", width: 48, height: 48, loading: "lazy", onerror: (e) => e.target.replaceWith(letter()) });
}

const backers = (s, most) => {
  const all = s.investors ?? [];
  return all.length > most ? `${all.slice(0, most).join(", ")} and ${all.length - most} more` : all.join(", ");
};

const page = (title, ...kids) => [el("h1", { tabindex: -1 }, title), ...kids];
const back = () => el("button", { type: "button", class: "back", onclick: () => (history.length > 1 ? history.back() : go("")) }, icon("back"), "Back");
const empty = (text, ...more) => el("div", { class: "empty" }, el("p", {}, text), ...more);

function more(rows, make) {
  if (rows.length <= shown) return null;
  const b = button("Show more", () => {
    const next = rows.slice(shown, shown + PAGE).map(make);
    shown += PAGE;
    b.before(...next);
    if (rows.length <= shown) b.remove();
  }, "wide");
  return b;
}

// ---------- Choosing

/** A dropdown that reads as its own question, and stands out once it's been used. */
function choose(label, key, options, then) {
  const box = el("select", { "aria-label": label, class: "choice", onchange: (e) => {
    state[key] = e.target.value === "yes" ? true : e.target.value === "no" ? false : e.target.value;
    save(); mark(); then();
  } }, options.map(([id, text]) => el("option", { value: id }, text)));
  box.value = typeof state[key] === "boolean" ? (state[key] ? "yes" : "no") : state[key];
  if (box.selectedIndex < 0) { state[key] = options[0][0]; box.selectedIndex = 0; }
  const mark = () => box.classList.toggle("set", box.selectedIndex > 0);
  mark();
  return box;
}

const cityChoice = (then) => choose("Where", "city", [["any", "Any city"], ...CITIES.map((c) => [c.id, c.label])], then);

function filters(then) {
  const count = new Map();
  for (const s of startups) for (const i of s.investors) count.set(i, (count.get(i) ?? 0) + 1);
  // Three or more, so nobody picks an investor and gets one lonely result.
  const known = INVESTORS.filter((i) => count.get(i.id) >= 3).map((i) => [i.id, i.id]);
  return [
    cityChoice(then),
    choose("Kind of work", "kind", [["any", "Any work"], ...KINDS.map((k) => [k.id, k.label])], then),
    choose("Your level", "early", [["no", "Any level"], ["yes", "New grad"]], then),
    choose("Visa", "visa", [["no", "No visa needed"], ["yes", "I need a visa"]], then),
    choose("Backed by", "backer", [["any", "Any investor"], ...known], then)];
}

/** Opens under the filters: adding a resume, or turning its skills on and off. */
function resumePanel(done, then) {
  if (state.skills.length === 0) return resumeBox(done);
  return el("div", { class: "resume" },
    el("p", { class: "note" }, "Tap a skill to turn it off."),
    el("div", { class: "skills" }, state.skills.map((k) => el("button", { type: "button", "aria-pressed": String(!state.off.includes(k)), onclick: (e) => {
      const on = !state.off.includes(k);
      state.off = on ? [...state.off, k] : state.off.filter((o) => o !== k);
      e.currentTarget.setAttribute("aria-pressed", String(!on));
      save(); then();
    } }, k))),
    textButton("Use a different resume", () => { state.skills = []; state.off = []; save(); done(true); }));
}

function resumeBox(then) {
  const error = el("p", { class: "error", role: "alert", hidden: true });
  const problem = (text) => { error.textContent = text; error.hidden = !text; };
  const use = (text) => {
    const skills = skillsIn(text);
    if (skills.length === 0) {
      problem(text.trim().length < 80 ? "There's no text in that. If it's a scan, paste your resume instead." : "No skills we know were found in that. Try pasting more of your resume.");
      return;
    }
    const found = details(text);
    Object.assign(state, { skills, off: [], me: { ...state.me, name: state.me.name || found.name, link: state.me.link || found.link } });
    save(); then();
  };
  const file = el("input", { type: "file", id: "file", class: "hide", accept: ".pdf,.docx,.txt,.md,application/pdf,text/plain", onchange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    problem(""); label.textContent = "Reading it...";
    try { use(await readResume(f)); } catch (err) {
      console.error(err);
      problem("That file couldn't be read. Try a PDF or .docx, or paste your resume instead.");
    }
    label.textContent = "Choose a file"; e.target.value = "";
  } });
  const label = el("label", { for: "file", class: "button main wide" }, "Choose a file");
  const text = el("textarea", { rows: 7, id: "paste-text", "aria-label": "Your resume as text", placeholder: "Paste your resume here" });
  const paste = el("div", { hidden: true }, text, button("Use this", () => use(text.value), "wide"));
  return el("div", { class: "resume" }, file, label,
    button("Paste it instead", () => { paste.hidden = !paste.hidden; if (!paste.hidden) text.focus(); }, "wide"), paste, error,
    el("p", { class: "note" }, "Your resume is read on this device and never uploaded."));
}

// ---------- Lists

function saveButton(s) {
  const on = Boolean(state.saved[s.id]);
  return el("button", { type: "button", class: "save", "aria-pressed": String(on), "aria-label": `Save ${s.name}`, onclick: (e) => {
    if (state.saved[s.id]) delete state.saved[s.id]; else state.saved[s.id] = new Date().toISOString();
    save(); drawNav();
    e.currentTarget.replaceWith(saveButton(s));
  } }, icon("saved", on), on ? "Saved" : "Save");
}

function card({ startup: s, jobs, bars: n }) {
  const e = state.sent[s.id];
  return el("article", { class: "card" },
    el("a", { class: "open", href: `#startup/${s.id}` },
      el("div", { class: "head" }, logo(s), el("div", {}, el("h2", {}, s.name), s.investors.length > 0 && el("small", {}, `Backed by ${backers(s, 2)}`))),
      el("p", {}, s.what),
      facts(s, n),
      jobs.length > 0 ? el("p", { class: "hiring" }, el("b", {}, "Hiring: "), jobs[0].title, jobs.length > 1 && ` and ${jobs.length - 1} more`)
        : s.hiring && el("p", { class: "hiring" }, el("b", {}, "Hiring"), ", see their page for roles")),
    el("div", { class: "row" },
      e ? el("a", { class: "button", href: "#sent" }, `Sent ${day(e.at)}`) : el("a", { class: "button main", href: `#write/${s.id}` }, "Write to them"),
      saveButton(s)));
}

function home() {
  const results = el("div", { class: "stack" });
  const panel = el("div", { hidden: true });
  const cv = el("button", { type: "button", class: "button main", "aria-expanded": "false", onclick: () => toggle(panel.hidden) });

  const draw = () => {
    const rows = match(startups, want()).filter((r) => !state.hidden[r.startup.id]);
    const gone = Object.keys(state.hidden).length;
    results.replaceChildren(...[
      el("p", { role: "status" }, el("b", {}, plural(rows.length, "startup")), active().length > 0 && ", best fit first"),
      rows.length === 0 && empty("Nothing fits all of that. Try changing one of the menus above."),
      rows.slice(0, shown).map(card), more(rows, card),
      gone > 0 && textButton(`Bring back ${plural(gone, "hidden startup")}`, () => { state.hidden = {}; save(); draw(); }),
      footer()].flat(2).filter(Boolean));
    cv.textContent = state.skills.length ? plural(active().length, "skill") : "Add resume";
    cv.classList.toggle("main", state.skills.length === 0);
    cv.classList.toggle("set", state.skills.length > 0);
  };
  const redraw = () => { shown = PAGE; draw(); };
  const toggle = (open) => {
    panel.hidden = !open;
    cv.setAttribute("aria-expanded", String(open));
    panel.replaceChildren(...(open ? [resumePanel((again) => { redraw(); toggle(Boolean(again)); }, redraw)] : []));
  };
  draw();
  return [
    el("header", {}, el("img", { src: "/favicon.svg", alt: "", width: 44, height: 44 }),
      el("div", {}, el("h1", { tabindex: -1 }, "Email a Startup"), el("p", {}, "Find funded startups that fit your resume and draft an email. You send it yourself."))),
    el("div", { class: "filters" }, filters(redraw), cv),
    panel, results];
}

function raiseCard(r) {
  return el("article", { class: "card" },
    el("div", { class: "head" }, logo(r), el("h2", {}, r.name), el("b", { class: "money" }, money(r.amount))),
    el("p", {}, [r.place, r.field, day(r.date)].filter(Boolean).join(", ")),
    r.people.length > 0 && el("p", {}, el("b", {}, "Run by "), r.people.map((p, i) => [i ? " and " : "", out(linkedin(`${p} ${r.name.replace(/,? (inc|corp|co)\.?$/i, "")}`), {}, p)])),
    el("div", { class: "links" }, out(search(`${r.name} startup ${r.place}`), {}, "Search for them"), out(r.link, {}, "SEC filing")));
}

function raised() {
  const near = raises.filter((r) => ["any", "remote"].includes(state.city) || r.cities.includes(state.city));
  const city = CITIES.find((c) => c.id === state.city && c.id !== "remote");
  return [...page("Just raised"), cityChoice(() => { shown = PAGE; render(); }),
    el("p", {}, `Raises${city ? ` in ${city.label}` : ""} from the last four months of SEC filings. Many of these haven't posted jobs yet.`),
    near.length ? near.slice(0, shown).map(raiseCard) : empty(raises.length ? "None in this city right now." : "The first filings are still being read. Check back tomorrow."),
    more(near, raiseCard)];
}

function savedList() {
  const all = match(startups, { skills: active(), city: "any", kind: "any" });
  const rows = Object.entries(state.saved).sort((a, b) => b[1].localeCompare(a[1]))
    .map(([id]) => all.find((r) => r.startup.id === id) ?? (find(id) && { startup: find(id), jobs: [], shared: [], bars: 0 })).filter(Boolean);
  return [...page("Saved"), rows.length ? rows.map(card) : empty("Save a startup to come back to it later.", button("Find startups", () => go(""), "main"))];
}

function sentCard([id, e]) {
  const set = (change) => { if (change) Object.assign(e, change); else delete state.sent[id]; save(); render(); };
  const due = dueOn(e);
  const late = isDue(e);
  const text = followUp({ company: e.name, job: e.job, me: state.me });
  const date = due.toISOString().slice(0, 10).replace(/-/g, "");
  const next = new Date(due.getTime() + DAY).toISOString().slice(0, 10).replace(/-/g, "");
  const calendar = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Follow up with ${e.name}`)}&dates=${date}/${next}`;
  const stage = e.replied ? 3 : e.followed ? 2 : 1;
  return el("article", { class: "card" },
    el("h2", {}, e.name),
    el("ol", { class: "track" }, ["Sent", "Followed up", "Replied"].map((t, i) => el("li", { class: i === stage - 1 || i === 0 || (i === 1 && e.followed) ? "done" : "" }, t))),
    el("p", {}, e.replied ? "They wrote back. Nice." : e.followed ? "You've done your part. Move on to the next one." : late ? el("b", { class: "due" }, "Time to follow up, just once.") : `Sent ${day(e.at)}. If it's quiet, follow up ${day(due)}.`),
    !e.replied && el("div", { class: "row" },
      late && out(gmailLink(e.to, `Re: ${e.subject ?? e.name}`, text), { class: "button main", onclick: () => set({ followed: true }) }, "Write follow-up"),
      button("They replied", () => set({ replied: true })),
      !late && !e.followed && out(calendar, { class: "button" }, "Remind me")),
    textButton("Remove", () => set(null)));
}

function sentList() {
  const rows = Object.entries(state.sent).sort((a, b) => isDue(b[1]) - isDue(a[1]) || b[1].at.localeCompare(a[1].at));
  return [...page("Sent"), rows.length ? rows.map(sentCard) : empty("Emails you send show up here, with a day to follow up.", button("Find startups", () => go(""), "main"))];
}

// ---------- One startup

const rowFor = (s) => match([s, ...startups.filter((o) => o !== s)], want()).find((r) => r.startup === s)
  ?? match(startups, { skills: active(), city: "any", kind: "any" }).find((r) => r.startup === s)
  ?? { startup: s, jobs: s.jobs.map((j) => ({ ...j, shared: [] })), shared: [], bars: 0 };

function company(id) {
  const s = find(id);
  if (!s) return [back(), empty("That startup isn't on the list any more.")];
  const { jobs, shared, bars: n } = rowFor(s);
  const home = s.website && web(s.website) ? new URL(s.website).host.replace(/^www\./, "") : "";
  return [back(), el("div", { class: "head" }, logo(s), el("h1", { tabindex: -1 }, s.name)), el("p", { class: "lead" }, s.what), facts(s, n),
    el("div", { class: "links" }, home && out(s.website, {}, home), out(s.link, {}, { yc: "Y Combinator page", hn: "Hacker News post", vc: "All their jobs" }[s.source]), s.raised && out(s.raised.link, {}, "SEC filing")),
    s.investors.length > 0 && el("p", {}, el("b", {}, "Backed by "), s.investors.join(", ")),
    s.visa === "yes" && el("p", { class: "yes" }, "Says it sponsors visas"),
    s.visa === "no" && el("p", { class: "due" }, "A job post rules out visa sponsorship"),
    shared.length > 0 && [el("h2", {}, "Why you fit"), el("p", {}, `You both have ${shared.slice(0, 8).join(", ")}.`)],
    el("h2", {}, "Open jobs"),
    jobs.length ? el("ul", { class: "jobs" }, jobs.slice(0, 15).map((j) => el("li", {}, out(j.url, {}, j.title), j.place && el("small", {}, j.place))))
      : el("p", {}, s.hiring ? ["They say they're hiring, but we couldn't read the roles. ", out(s.link, {}, "Check their page"), "."] : "None found. You can still introduce yourself."),
    textButton("Not for me, hide it", () => { state.hidden[s.id] = 1; delete state.saved[s.id]; save(); go(""); }),
    el("div", { class: "bar row" }, el("a", { class: "button main grow", href: `#write/${s.id}` }, state.sent[s.id] ? "Write again" : "Write to them"), saveButton(s))];
}

// ---------- Writing

function write(id) {
  const s = find(id);
  if (!s) return [back(), empty("That startup isn't on the list any more.")];
  const { jobs, shared } = rowFor(s);
  const site = jobs[0]?.url || s.website || s.link;
  let why = "";
  let edited = false;

  const field = (key, label, hint, props = {}) => el("label", {}, label, el("input", { type: "text", autocomplete: "off", id: key, placeholder: hint, value: key === "why" ? "" : state.me[key] ?? "", ...props, oninput: (e) => {
    if (key === "why") why = e.target.value; else { state.me[key] = e.target.value; save(); }
    update();
  } }));

  const job = el("select", { id: "job", onchange: () => update() }, jobs.slice(0, 12).map((j, i) => el("option", { value: i }, j.title)), el("option", { value: -1 }, "No job in particular"));
  const subject = el("input", { type: "text", id: "subject", autocomplete: "off", oninput: () => { edited = true; update(); } });
  const body = el("textarea", { id: "body", rows: 13, oninput: () => { edited = true; update(); } });
  const count = el("span", { class: "note" });
  const missing = el("p", { class: "missing", role: "status" });
  const again = textButton("Undo my edits", () => { edited = false; update(); });
  const gmail = el("a", { id: "gmail", class: "button main wide", target: "_blank", rel: "noopener", onclick: (e) => (blocked() ? e.preventDefault() : asked()) }, "Open in Gmail");
  const mail = el("a", { id: "mail", class: "button wide", onclick: (e) => (blocked() ? e.preventDefault() : asked()) }, "Open in my mail app");
  const copy = el("button", { type: "button", id: "copy", class: `button wide${s.contact ? "" : " main"}`, onclick: async () => {
    if (blocked()) return;
    try { await navigator.clipboard.writeText(body.value); copy.textContent = "Copied"; } catch { body.select(); copy.textContent = "Copy it by hand, it's selected"; }
    asked();
  } }, "Copy the message");
  const did = el("div", { class: "did", hidden: true }, el("b", {}, "Did you send it?"), el("div", { class: "row" },
    button("Yes, I sent it", () => {
      state.sent[s.id] = { name: s.name, to: s.contact, subject: subject.value, job: jobs[Number(job.value)]?.title ?? null, at: new Date().toISOString() };
      save(); go("sent");
    }, "main"), button("Not yet", () => { did.hidden = true; })));
  const asked = () => { did.hidden = false; did.scrollIntoView({ block: "nearest" }); };
  const blocked = () => {
    if (!unfinished(body.value)) return false;
    (["why", "who", "proud"].map((k) => document.getElementById(k)).find((i) => !i.value.trim()) ?? body).focus();
    return true;
  };

  function update() {
    if (!edited) {
      const j = jobs[Number(job.value)];
      const d = draft({ company: s.name, job: j, shared: j ? j.shared : shared, me: { ...state.me, why } });
      subject.value = d.subject;
      body.value = d.body;
    }
    const n = words(body.value);
    count.textContent = `${plural(n, "word")}${n > 120 ? ", aim for under 120" : ""}`;
    again.hidden = !edited;
    const blank = unfinished(body.value);
    missing.textContent = blank ? "Fill in the blanks in [brackets] first, then you can send it." : "";
    missing.hidden = !blank;
    gmail.href = gmailLink(s.contact, subject.value, body.value);
    mail.href = mailLink(s.contact, subject.value, body.value);
    for (const b of [gmail, mail, copy]) b.setAttribute("aria-disabled", String(blank));
  }

  const known = state.me.name && state.me.who && state.me.proud;
  const you = el("details", { open: !known }, el("summary", {}, "About you", el("small", {}, "Saved on this device for next time")),
    field("name", "Your name", "", { autocomplete: "name" }),
    field("who", "Who you are", "I'm a CS student graduating in April"),
    field("proud", "Your project closest to theirs", "I built a..."),
    field("link", "Your site, GitHub or LinkedIn", "https://", { type: "url", autocomplete: "url" }));

  const nodes = [back(), ...page(`Write to ${s.name}`),
    el("section", {}, el("h2", {}, el("i", {}, "1"), "Why them"),
      field("why", "What caught your eye?", "I tried your demo and..."),
      el("p", { class: "note" }, "One real detail beats any template. ", out(s.website || s.link, {}, "Take a look at their site"), " first."),
      jobs.length > 0 && el("label", {}, "Which job?", job)),
    el("section", {}, el("h2", {}, el("i", {}, "2"), "Why you"), you),
    el("section", {}, el("h2", {}, el("i", {}, "3"), "Read it over"),
      el("label", {}, "Subject", subject), el("label", {}, "Message", body),
      el("div", { class: "row between" }, count, again)),
    el("section", {}, el("h2", {}, el("i", {}, "4"), "Send it yourself"),
      missing,
      s.contact
        ? [el("p", {}, "Goes to ", el("b", {}, s.contact), ", which they posted for applicants. You press send."), gmail, mail, copy]
        : [el("p", {}, "They haven't posted an email address. Copy your message, then send it one of these ways:"), copy,
          el("ul", { class: "ways" },
            el("li", {}, out(linkedin(`founder ${s.name}`), {}, "Message a founder on LinkedIn")),
            el("li", {}, out(site, {}, jobs[0]?.url ? "Apply through the job post" : "Use the form on their site")),
            s.source !== "vc" && el("li", {}, out(s.link, {}, s.source === "yc" ? "See who the founders are on YC" : "Reply on Hacker News")))],
      did)];
  update();
  return nodes;
}

// ---------- Moving around

const footer = () => el("footer", {},
  el("p", {}, "Startups come from ", out("https://github.com/yc-oss/api", {}, "a public copy of Y Combinator's directory"), ", ", out("https://news.ycombinator.com/submitted?id=whoishiring", {}, "Hacker News hiring threads"), ", SEC filings and a list of venture-backed startups. Jobs, logos and investors come from each company's own pages. Updated daily, but check the post before you write."),
  el("p", {}, "Email addresses are only ones a company posted itself. This site can't send email for you."));

const TABS = [["", "find", "Find"], ["raised", "raised", "Just raised"], ["saved", "saved", "Saved"], ["sent", "sent", "Sent"]];

function drawNav(name = location.hash.slice(1).split("/")[0]) {
  const due = Object.values(state.sent).filter(isDue).length;
  nav.hidden = ["write", "startup"].includes(name);
  document.body.classList.toggle("tabbed", !nav.hidden);
  nav.replaceChildren(...TABS.map(([to, i, label]) => el("a", { href: `#${to}`, "aria-current": to === name ? "page" : null }, icon(i, to === name), label,
    to === "sent" && due > 0 && el("b", { class: "badge", "aria-label": `${due} to follow up` }, due))));
}

let last = null;
function render() {
  const [name, arg] = location.hash.slice(1).split("/");
  if (!loaded) return;
  const key = location.hash;
  if (key !== last && !["startup", "write"].includes(name) && !last?.match(/#(startup|write)/)) shown = PAGE;
  const views = { "": home, raised, saved: savedList, sent: sentList, startup: company, write };
  view.replaceChildren(...[(views[name] ?? home)(arg)].flat(3).filter(Boolean));
  drawNav(name);
  if (key !== last) {
    scrollTo(0, scrolls[key] ?? 0);
    if (last !== null) view.querySelector("h1")?.focus({ preventScroll: true });
    last = key;
  }
}
// Going back to a list returns to the same place in it.
addEventListener("scroll", () => { if (last !== null && !/#(startup|write)/.test(last)) scrolls[last] = scrollY; }, { passive: true });
history.scrollRestoration = "manual";
addEventListener("hashchange", render);
render();

try {
  const res = await fetch("/api/startups");
  if (!res.ok) throw new Error(String(res.status));
  const data = await res.json();
  // One startup can be in two sources. The first here knows the most about it.
  const names = new Set();
  startups = [...data.yc, ...data.vc, ...data.hn].filter((s) => {
    const key = nameKey(s.name) || s.id;
    return !names.has(key) && names.add(key);
  });
  raises = joinRaises(startups, data.raises);
  loaded = true;
  render();
} catch (err) {
  console.error(err);
  view.replaceChildren(empty("The list didn't load.", button("Try again", () => location.reload(), "main")));
}
