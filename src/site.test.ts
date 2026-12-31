import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { draft, followUp, gmailLink, unfinished, words } from "../public/static/draft.js";
import { joinRaises, match, joinSources } from "../public/static/match.js";
import { details, docxText } from "../public/static/resume.js";
import { kindsOf, skillsIn } from "../public/static/skills.js";
import { filingsIn, raiseFrom, xmlUrl } from "./formd.ts";
import { boardIn, fundedIn, introIn, job, jobLinks, jobsFrom, jobsInPost, visaIn } from "./jobs.ts";
import { isLate, isStartup, roundIn, shortName, siteInPosts, siteOf, slugsIn, stageOf } from "./boards.ts";
import { addressIn, foundersInData, foundersInPosts, foundersOnPage, together } from "./people.ts";
import { guesses, ownerOf } from "../public/static/people.js";
import { fundingFrom } from "./funding.ts";
import { investorsIn } from "./investors.ts";
import { aboutIn, iconsIn, imageType } from "./logos.ts";
import { disallowed } from "./robots.ts";
import { fromHn, siteIn } from "./sources.ts";

test("everyday words aren't read as skills", () => {
  assert.deepEqual(skillsIn("We go fast, react to feedback, excel at unity of purpose and swift delivery. Rust-free, no sparks."), ["Rust"]);
  assert.deepEqual(skillsIn("Python, Go, React.js, C++ and Node"), ["Python", "Go", "C++", "React", "Node.js"]);
  assert.deepEqual(skillsIn("JavaScript only"), ["JavaScript"]);
});

test("job boards are found from links, and never guessed", () => {
  assert.deepEqual(boardIn('<a href="https://jobs.ashbyhq.com/hopper-inference/123">'), { host: "ashby", slug: "hopper-inference" });
  assert.deepEqual(boardIn('<script src="https://boards.greenhouse.io/embed/job_board/js?for=baton">'), { host: "greenhouse", slug: "baton" });
  assert.deepEqual(boardIn('<a href="http://job-boards.greenhouse.io/baton/jobs/52">'), { host: "greenhouse", slug: "baton" });
  assert.deepEqual(boardIn('<a href="https://jobs.lever.co/acme">'), { host: "lever", slug: "acme" });
  assert.equal(boardIn("<a href='/careers'>"), null);
});

test("jobs are read from each board's own format", () => {
  const [a] = jobsFrom("ashby", { jobs: [{ title: "Engineer", jobUrl: "https://a", location: "SF", descriptionPlain: "Python. We sponsor visas.", isListed: true }, { title: "Hidden", isListed: false }] });
  assert.deepEqual([a.cities, a.skills, a.visa, a.kinds], [["sf"], ["Python"], "yes", ["eng"]]);
  const [g] = jobsFrom("greenhouse", { jobs: [{ title: "Senior Designer", absolute_url: "https://g", location: { name: "NYC" }, content: "&lt;p&gt;Figma &amp;amp; UX&lt;/p&gt;" }] });
  assert.deepEqual([g.senior, g.skills, g.cities], [true, ["Figma", "Product design"], ["nyc"]]);
  const [l] = jobsFrom("lever", [{ text: "Data Analyst", hostedUrl: "https://l", categories: { location: "Austin, TX" }, descriptionPlain: "SQL", lists: [{ text: "You", content: "<li>Python</li>" }] }]);
  assert.deepEqual([l.cities, l.skills], [["aus"], ["Python", "SQL"]]);
});

test("roles come out of a Hacker News post's first line", () => {
  const jobs = jobsInPost("Acme | Founding Engineer, Designer (web, print) | San Francisco | Full-time\nWe use Rust.", "https://x");
  assert.deepEqual(jobs.map((j) => j.title), ["Founding Engineer", "Designer (web, print)"]);
  assert.deepEqual(jobs[0].cities, ["sf"]);
});

test("visa lines are told apart", () => {
  assert.equal(visaIn("We are happy to sponsor visas"), "yes");
  assert.equal(visaIn("We do not sponsor visas"), "no");
  assert.equal(visaIn("Visa sponsorship is not available"), "no");
  assert.equal(visaIn("Series A, sponsored by nobody"), null);
});

test("robots rules for everyone are kept, others are not", () => {
  assert.deepEqual(disallowed("User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\nDisallow: /tmp*"), ["/admin", "/tmp"]);
});

const startup = (id: string, over = {}) => ({ id, name: id, cities: ["sf"], skills: [], jobs: [], age: 3, team: 4, hiring: false, contact: null, investors: [], open: 0, visa: null, ...over });
const want = { city: "sf", kind: "any", early: false, visa: false, skills: ["Evals"] };

test("job posts count, not only the one-line description", () => {
  const pax = startup("Pax", { jobs: [job("Engineer", "u", "San Francisco", "You'll own evals and LLM reliability")] });
  assert.deepEqual(match([startup("Other"), pax], want).map((r) => r.startup.name), ["Pax"]);
});

test("a job abroad doesn't make a San Francisco startup a match", () => {
  const abroad = startup("Abroad", { skills: ["Evals"], jobs: [job("Growth Lead", "u", "Bengaluru, India", "evals")] });
  const [row] = match([abroad], want);
  assert.equal(row.jobs.length, 0);
  assert.equal(match([abroad], { ...want, kind: "eng" }).length, 0);
});

test("the visa and senior switches hide what they say", () => {
  const s = startup("S", { skills: ["Evals"], jobs: [job("Senior Engineer", "a", "SF", "evals"), job("Engineer", "b", "SF", "evals. No visa sponsorship.")] });
  assert.deepEqual(match([s], { ...want, early: true })[0].jobs.map((j) => j.title), ["Engineer"]);
  assert.deepEqual(match([s], { ...want, visa: true })[0].jobs.map((j) => j.title), ["Senior Engineer"]);
  assert.equal(match([{ ...s, visa: "no" }], { ...want, visa: true }).length, 0);
});

test("drafts keep blanks visible until they're filled in", () => {
  const base = { company: "Pax & Co", job: { title: "Engineer" }, shared: ["Evals", "Python"] };
  const empty = draft({ ...base, me: {} });
  assert.equal(unfinished(empty.body), true);
  const full = draft({ ...base, me: { why: "I lost a war in your game", who: "I'm a student", proud: "I built a chess coach", name: "Sam", link: "https://sam.dev" } });
  assert.equal(unfinished(full.body), false);
  assert.ok(full.body.includes("Evals and Python, and I've worked with both.") && words(full.body) < 120);
  const url = new URL(gmailLink("jobs@pax.com", full.subject, full.body));
  assert.deepEqual([url.searchParams.get("to"), url.searchParams.get("su"), url.searchParams.get("body")], ["jobs@pax.com", "Engineer at Pax & Co", full.body]);
});

const FORM = (over: Record<string, string> = {}) => {
  const v = { amendment: "false", type: "Corporation", field: "Other Technology", sold: "2500000", city: "SAN FRANCISCO", young: "<withinFiveYears>true</withinFiveYears>", ...over };
  return `<?xml version="1.0"?><edgarSubmission><primaryIssuer><cik>1</cik><entityName>ACME AI, INC.</entityName>
<issuerAddress><street1>1 Home St</street1><city>${v.city}</city><stateOrCountry>CA</stateOrCountry></issuerAddress><issuerPhoneNumber>555</issuerPhoneNumber>
<entityType>${v.type}</entityType><yearOfInc>${v.young}<value>2025</value></yearOfInc></primaryIssuer>
<relatedPersonsList><relatedPersonInfo><relatedPersonName><firstName>Ada</firstName><lastName>Byron</lastName></relatedPersonName><relatedPersonRelationshipList><relationship>Executive Officer</relationship></relatedPersonRelationshipList></relatedPersonInfo>
<relatedPersonInfo><relatedPersonName><firstName>Ivy</firstName><lastName>Vest</lastName></relatedPersonName><relatedPersonRelationshipList><relationship>Director</relationship></relatedPersonRelationshipList></relatedPersonInfo></relatedPersonsList>
<offeringData><industryGroup><industryGroupType>${v.field}</industryGroupType></industryGroup><typeOfFiling><newOrAmendment><isAmendment>${v.amendment}</isAmendment></newOrAmendment><dateOfFirstSale><value>2026-12-10</value></dateOfFirstSale></typeOfFiling>
<offeringSalesAmounts><totalOfferingAmount>3000000</totalOfferingAmount><totalAmountSold>${v.sold}</totalAmountSold></offeringSalesAmounts></offeringData></edgarSubmission>`;
};
const filing = { name: "ACME AI, INC.", cik: "123", path: "edgar/data/123/0000123-26-000004.txt" };

test("the SEC's daily list keeps young companies' names and drops funds", () => {
  const index = [
    "Form Type   Company Name                  CIK         Date Filed  File Name",
    "-----------------------------------------------------------------------------",
    "D           ACME AI, INC.                 123         20261222    edgar/data/123/0000123-26-000004.txt",
    "D           Big Tech Fund III, L.P.       124         20261222    edgar/data/124/0000124-26-000001.txt",
    "D/A         Older Co                      125         20261222    edgar/data/125/0000125-26-000001.txt",
    "10-K        Public Co                     126         20261222    edgar/data/126/0000126-26-000001.txt",
  ].join("\n");
  assert.deepEqual(filingsIn(index), [filing]);
  assert.equal(xmlUrl(filing), "https://www.sec.gov/Archives/edgar/data/123/000012326000004/primary_doc.xml");
});

test("a raise keeps the name, amount and officers, and no addresses or phones", () => {
  const r = raiseFrom(FORM(), filing, "2026-12-22")!;
  assert.deepEqual([r.name, r.amount, r.cities, r.date, r.people], ["Acme Ai, Inc.", 2500000, ["sf"], "2026-12-10", ["Ada Byron"]]);
  assert.equal(raiseFrom(FORM({ city: "LONDON" }).replace("<stateOrCountry>CA", "<stateOrCountry>X0"), filing, "2026-12-22")!.place, "London");
  assert.ok(!/Home St|555/.test(JSON.stringify(r)));
});

test("funds, property, updates, small and old filings are left out", () => {
  for (const over of [{ field: "Pooled Investment Fund" }, { field: "Commercial" }, { type: "Limited Partnership" }, { amendment: "true" }, { sold: "20000" }, { young: "<overFiveYears>true</overFiveYears>" }, { city: "FRESNO" }]) {
    assert.equal(raiseFrom(FORM(over), filing, "2026-12-22"), null, JSON.stringify(over));
  }
  assert.throws(() => raiseFrom("<html>Undeclared Automated Tool</html>", filing, "2026-12-22"));
});

test("a raise joins a startup only with the same name and city", () => {
  const r = raiseFrom(FORM(), filing, "2026-12-22")!;
  const here: any = startup("Acme AI"), there: any = startup("Acme AI", { cities: ["nyc"] });
  assert.equal(joinRaises([here], [r]).length, 0);
  assert.equal(here.raised.amount, 2500000);
  assert.equal(joinRaises([there], [r]).length, 1);
});

test("a name and link are read from a resume", () => {
  assert.deepEqual(details("Sam Lee\nToronto | github.com/samlee\nPython"), { name: "Sam Lee", link: "https://github.com/samlee" });
  assert.equal(details("CURRICULUM VITAE OF A PERSON WHO\nx").name, "");
});

test("a Word file is unpacked", async () => {
  const xml = Buffer.from("<w:p><w:t>Python &amp; SQL</w:t></w:p>"), name = Buffer.from("word/document.xml"), data = deflateRawSync(xml);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(local.length + name.length + data.length, 16);
  const zip = Buffer.concat([local, name, data, dir, name, end]);
  const buffer = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length) as ArrayBuffer;
  assert.equal((await docxText(buffer)).trim(), "Python & SQL");
});

test("titles sort into kinds of work", () => {
  assert.deepEqual(kindsOf("Founding Engineer"), ["eng"]);
  assert.deepEqual(kindsOf("Product Designer"), ["design"]);
  assert.deepEqual(kindsOf("Machine Learning Engineer"), ["eng", "ai"]);
});

test("jobs are read from a company's own careers page", () => {
  const html = `<a href="/careers">Careers</a><a class="x" href="/careers/founding-engineer"><h3>Founding Engineer</h3><p>SF, Full-time</p></a>
    <a href="/careers/designer"><div>Product Designer</div><div>Apply</div></a><a href="/careers/our-values">Values</a><a href="https://else.com/careers/engineer">Engineer</a>`;
  assert.deepEqual(jobLinks(html, "https://acme.com/careers"), [
    { title: "Founding Engineer", url: "https://acme.com/careers/founding-engineer" },
    { title: "Product Designer", url: "https://acme.com/careers/designer" },
  ]);
});

test("Hacker News links are kept whole, and a job board isn't the company's site", () => {
  const s = fromHn({ id: 1, text: 'Acme | Engineer | SF<p><a href="https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;acme&#x2F;long-id">https:&#x2F;&#x2F;jobs.ashbyhq.com&#x2F;ac...</a> <a href="https:&#x2F;&#x2F;acme.com">https:&#x2F;&#x2F;acme.com</a>' }, "December 2026", 0)!;
  assert.equal(s.website, "https://acme.com");
  assert.equal(boardIn(s.text)?.slug, "acme");
});

test("a news link in a post isn't taken for the company's site", () => {
  assert.equal(siteIn("https://www.mercurynews.com/2026/x https://paramark.com/jobs", "Paramark", null), "https://paramark.com/jobs");
  assert.equal(siteIn("https://www.mercurynews.com/2026/x", "Paramark", null), "");
  assert.equal(siteIn("https://foo.dev", "Bar", "jobs@foo.dev"), "https://foo.dev");
});

test("a name is cut loose from its headline", () => {
  assert.equal(fromHn({ id: 1, text: "*Thinkwell Is Hiring: AI Engineers | London" }, "December 2026", 0)!.name, "Thinkwell");
  assert.equal(fromHn({ id: 1, text: "Use This Code: | NYC" }, "December 2026", 0)!.name, "Use This Code");
});

test("a post that opens with a sentence is skipped", () => {
  assert.equal(fromHn({ id: 1, text: "Backed by Sequoia Capital, Peregrine is the operational AI platform | SF" }, "December 2026", 0), null);
});

test("a follow-up names the job", () => {
  assert.ok(followUp({ company: "Pax", job: "Engineer", me: { name: "Sam" } }).includes("the Engineer role"));
});

test("funding is read from a post", () => {
  assert.deepEqual(["We're a Series A company", "Foo (YC S25) | SF", "seed-stage startup", "we plant seeds"].map(fundedIn), ["Series A", "YC S25", "Seed", null]);
});

test("a startup hiring somewhere we can't read stays, below real matches", () => {
  const rows = match([startup("Unread", { hiring: true, team: 5, contact: "a@b.c" }), startup("Fits", { skills: ["Evals"], team: 90, age: 13 }), startup("Neither")], want);
  assert.deepEqual(rows.map((r) => [r.startup.name, r.bars]), [["Fits", 5], ["Unread", 0]]);
});

test("benefits in a job post aren't skills", () => {
  assert.deepEqual(job("Engineer", "u", "SF", "Python. Great healthcare and a quick recruiting process.").skills, ["Python"]);
  assert.deepEqual(job("Recruiting Lead", "u", "SF", "").skills, ["Recruiting"]);
});

test("investors are read only from sentences about backing", () => {
  assert.deepEqual(investorsIn("We're backed by a16z, Sequoia and Index Ventures."), ["a16z", "Sequoia", "Index Ventures"]);
  assert.deepEqual(investorsIn("We raised a $30M Series B led by Kleiner Perkins with Y Combinator."), ["Y Combinator", "Kleiner Perkins"]);
  assert.deepEqual(investorsIn("You'll index documents and run the Benchmark suite. Our customers include Sequoia."), []);
  assert.deepEqual(investorsIn("Supported by investors we admire, including Garry Tan (YC & Initialized) and a16z."), ["a16z"]);
  assert.deepEqual(investorsIn("With $125M in funding from top investors (Redpoint, CRV). Backed by Khosla Ventures (Keith Rabois)."), ["Khosla Ventures", "Redpoint", "CRV"]);
  assert.deepEqual(investorsIn("Backed by Accel. Our team is led by alumni of Benchmark."), ["Accel"]);
});

test("the investor filter keeps only startups that name one", () => {
  const rows = match([startup("A", { skills: ["Evals"], investors: ["a16z"] }), startup("B", { skills: ["Evals"] })], { ...want, backer: "a16z" });
  assert.deepEqual(rows.map((r) => r.startup.name), ["A"]);
});

test("a description is found in job posts when the site gives none", () => {
  assert.equal(introIn("Beli", ["Beli is hiring a designer.", "About us\nBeli is a restaurant app that helps people track where they've been."]), "Beli is a restaurant app that helps people track where they've been.");
  assert.equal(introIn("Beli", ["Beli is an equal opportunity employer."]), "");
});

test("a site's best icon is picked, and only real images are kept", () => {
  const icons = iconsIn('<link rel="icon" href="/f.ico" sizes="32x32"><link rel="icon" type="image/svg+xml" href="/l.svg"><link rel="apple-touch-icon" href="/a.png"><link rel="mask-icon" href="/m.svg">', "https://x.com/home");
  assert.deepEqual(icons.slice(0, 3), ["https://x.com/a.png", "https://x.com/l.svg", "https://x.com/f.ico"]);
  assert.equal(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), "image/png");
  assert.equal(imageType(Buffer.from("<svg xmlns='x'></svg>")), "image/svg+xml");
  assert.equal(imageType(Buffer.from("<!DOCTYPE html><svg>")), null);
  assert.equal(aboutIn(`<meta property="og:description" content="We make 'things'">`), "We make 'things'");
});

test("a round is read only from what a company says about itself", () => {
  assert.equal(roundIn(["We recently raised a $25M Series B led by Accel.", "We closed our Series A last year."]), "Series B");
  assert.equal(roundIn(["Maze is a well-funded Series A startup using agents."]), "Series A");
  assert.equal(roundIn(["We are a seed-stage company."]), "Seed");
  assert.equal(roundIn(["Experience at a hardware startup, ideally Seed to Series B, is required."]), null);
  assert.equal(roundIn(["You've been an engineer at a Series D company."]), null);
  assert.equal(roundIn(["Our customers include Series E companies."]), null);
  assert.ok(isLate(roundIn(["We just announced our $200M Series D."])));
  assert.ok(isLate(roundIn(["We are a publicly traded company."])));
  assert.ok(!isLate("Series C") && !isLate(null));
});

test("rounds from the funding database are put in the same words", () => {
  assert.deepEqual(["Series A Extension", "Series A+", "Pre-seed", "Seed+", "Post-IPO Debt", "Growth", "Undisclosed", null].map((s) => stageOf(s)), ["Series A", "Series A", "Pre-seed", "Seed", "Late", "Late", null, null]);
});

test("a company in the funding database keeps its highest round and known investors", () => {
  const company = { slug: "a", name: "A", websiteUrl: "https://www.a.com", founderName: "Jane Doe and John Roe" };
  const round = (stage: string, ...names: string[]) => ({ companySlug: "a", stage, investors: names.map((name) => ({ name })) });
  assert.deepEqual(fundingFrom([company], [round("Seed", "Andreessen Horowitz"), round("Series A", "Accel-KKR", "Somebody")]), [{ slug: "a", name: "A", site: "https://www.a.com", round: "Series A", late: false, investors: ["a16z"], founders: ["Jane Doe", "John Roe"] }]);
  assert.equal(fundingFrom([company], [round("Series B", "Accel"), round("IPO")])[0].late, true);
});

test("investors and agencies with a job board aren't startups", () => {
  assert.deepEqual(["a16z", "Aegis Ventures", "LB Capital", "Sequoia", "Runlayer", "Index Exchange"].map(isStartup), [false, false, false, false, true, true]);
  assert.deepEqual(["Phylo, Inc.", "Happyrobot Inc.", "Meshy LLC", "Zinc"].map(shortName), ["Phylo", "Happyrobot", "Meshy", "Zinc"]);
});

test("a company's site comes from its board, never the board itself", () => {
  assert.equal(siteOf("ashby", '{"publicWebsite":"https://www.runlayer.com/jobs"}', "Runlayer", []), "https://www.runlayer.com");
  assert.equal(siteOf("ashby", '{"publicWebsite":"https://jobs.ashbyhq.com/aim"}', "AIM", []), "");
  assert.equal(siteOf("greenhouse", "", "Pallet", [{ url: "https://job-boards.greenhouse.io/pallet/jobs/1", text: "See https://www.pallet.com/about and https://techcrunch.com/x" }]), "https://www.pallet.com");
});

test("board names are read from Common Crawl's list of pages", () => {
  const line = (u: string) => `com,ashbyhq,jobs)/x 2026 {"url": "${u}", "status": "200"}`;
  assert.deepEqual(slugsIn([line("https://jobs.ashbyhq.com/acme/12"), line("https://jobs.ashbyhq.com/acme"), line("https://jobs.ashbyhq.com/The%20Co?x=1"), line("https://jobs.ashbyhq.com/robots.txt"), line("https://boards.greenhouse.io/embed/job_app?for=x"), line("https://other.com/a")].join("\n")), ["acme", "The Co"]);
});

test("a startup in two sources is shown once, with the address from its own domain", () => {
  const a = startup("Acme", { website: "https://www.acme.com", investors: ["a16z"], funded: null });
  const post = startup("hn-1", { name: "Acme Inc", website: "https://acme.com", contact: "jobs@acme.com", investors: ["Accel"], funded: "Seed" });
  const { startups, ids } = joinSources([a], [post]);
  assert.equal(startups.length, 1);
  assert.deepEqual([startups[0].contact, startups[0].investors, startups[0].funded], ["jobs@acme.com", ["a16z", "Accel"], "Seed"]);
  assert.equal(ids.get("hn-1"), startups[0]);
  const other = startup("hn-2", { name: "Acme", website: "https://acme.dev", contact: "hi@acme.dev", investors: ["GV"] });
  const b = startup("Acme", { website: "https://www.acme.com" });
  joinSources([b], [other]);
  assert.deepEqual([b.contact, b.investors], [null, []]);
});

test("a site is found in posts only under the company's own name", () => {
  assert.equal(siteInPosts('<a href="https://www.acuitymd.com/about">us</a> write to jobs@acuitymd.com, see https://techcrunch.com/acuitymd', ["AcuityMD"]), "https://acuitymd.com");
  assert.equal(siteInPosts("https://www.warp.dev/blog https://warpstream.com", ["Warp"]), "https://warp.dev");
  assert.equal(siteInPosts("We use https://notion.so and https://evernote.com", ["Eve"]), "");
  assert.equal(siteInPosts("https://job-boards.greenhouse.io/fay/jobs/1 https://fay.health", ["Fay"]), "https://fay.health");
  assert.equal(siteInPosts("https://withpulley.com", ["Pulley, Inc."]), "https://withpulley.com");
});

test("founders are read from a team page, not from customer quotes", () => {
  const html = "<div><h3>Karan Goel</h3><p>Co-Founder &amp; CEO</p></div><div><h3>Duco van Lanschot</h3><p>Co-founder</p></div><div><h3>Pat Smith</h3><p>Head of Sales</p></div><div><p>Aaron Levie</p><p>Co-founder & CEO, Box</p></div><h2>Meet Our</h2><p>Founders</p>";
  assert.deepEqual(foundersOnPage(html, "Cartesia"), ["Karan Goel", "Duco van Lanschot"]);
  assert.deepEqual(foundersInData('{"founder":[{"@type":"Person","name":"Jane Doe"},{"name":"Stanford University"},{"name":"Acme"},{"name":"Book Demo"}]}', "Acme"), ["Jane Doe"]);
});

test("founders are read from job posts, not investors or old bosses", () => {
  assert.deepEqual(foundersInPosts(["Acme was founded in 2023 by Jane Doe and John Roe. You'll report to our CEO, Jane Doe."]), ["Jane Doe", "John Roe"]);
  assert.deepEqual(foundersInPosts(["Backed by angels including the founder Elad Gil.", "Founded by Stanford Researchers.", "Our customers love the CEO Pat Smith."]), []);
  assert.deepEqual(together(["Jérémy Marciacq"], ["Jeremy Marciacq", "Jane Doe"]), ["Jérémy Marciacq", "Jane Doe"]);
});

test("a published address is a founder's or an inbox meant for this", () => {
  const page = 'privacy@acme.com <a href="mailto:hello@acme.com"> pat@acme.com jobs@other.com';
  assert.equal(addressIn(page, "https://www.acme.com", []), "hello@acme.com");
  assert.equal(addressIn(`${page} jane@acme.com`, "https://www.acme.com", ["Jane Doe"]), "jane@acme.com");
  assert.equal(addressIn("privacy@acme.com pat@acme.com", "https://acme.com", ["Jane Doe"]), null);
});

test("addresses are worked out from a name, likeliest first", () => {
  assert.deepEqual(guesses("Jérémy O’Reilly", "https://www.acme.com/about"), ["jeremy@acme.com", "jeremy.oreilly@acme.com", "jeremyoreilly@acme.com", "joreilly@acme.com"]);
  assert.deepEqual(guesses("Jane", "https://acme.com"), ["jane@acme.com"]);
  assert.deepEqual([guesses("", "https://acme.com"), guesses("Jane Doe", "")], [[], []]);
  assert.equal(ownerOf("jane@acme.com", ["John Roe", "Jane Doe"]), "Jane Doe");
  assert.equal(ownerOf("jobs@acme.com", ["Jane Doe"]), null);
  assert.ok(draft({ company: "Acme", shared: [], me: {}, to: "Jane" }).body.startsWith("Hi Jane,"));
});

test("other companies' founders and stray words aren't taken for founders", () => {
  assert.deepEqual(foundersInPosts(["We're backed by Peter Fenton (Benchmark), Gustav Söderström (CEO, Spotify), and only hire the best."]), []);
  assert.deepEqual(foundersInPosts(["Afore Capital, Worklife Capital, Guillermo Rauch (CEO/Founder @ Vercel), Scott Belsky (CPO @ Adobe)"]), []);
  assert.deepEqual(foundersInPosts(["You'll work directly with the Co-Founders, Hiring Managers, and engineers.", "Hey, I'm Tom, the founder and CEO of Svix"]), []);
  assert.deepEqual(foundersInPosts(["You'll report to Eli Wachs, our co-founder and CEO.", "- Anton Lin, Co-Founder, CTO:", "Shachar Hirshberg (CEO) led Amazon GuardDuty"]), ["Eli Wachs", "Anton Lin", "Shachar Hirshberg"]);
  assert.deepEqual(foundersOnPage("<p>Read more</p><h4>Arvid Lunnemark</h4><p>Founder</p><p>Read more</p>", "WorkOS"), []);
  assert.deepEqual(together(["Daniel Katzman", "OO Robert Qiu"].slice(0, 1), ["Dan Katzman", "Dave Yaffe"], ["David Yaffe", "Imad Mokadem", "Amin Mokadem"]), ["Daniel Katzman", "Dave Yaffe", "Imad Mokadem", "Amin Mokadem"]);
});
