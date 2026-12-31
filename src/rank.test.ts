import test from "node:test";
import assert from "node:assert/strict";
import { blockedForVisa, mentions, rank, seniorOnly } from "./rank.ts";
import { batchAge, citiesIn, contactIn, fromHn, plain } from "./sources.ts";

const post = (text: string) => fromHn({ id: 1, text }, "December 2026", 0)!;

test("terms match whole words, and * matches any ending", () => {
  assert.equal(mentions("a medieval game", "eval*"), false);
  assert.equal(mentions("we run evaluations", "eval*"), true);
  assert.equal(mentions("RAGs to riches", "rag"), false);
  assert.equal(mentions("C++ systems", "c++"), true);
});

test("addresses are read as the company wrote them", () => {
  assert.equal(contactIn("mail tim@radar.com."), "tim@radar.com");
  assert.equal(contactIn("Contact: ai at nx1 dot com"), "ai@nx1.com");
  assert.equal(contactIn("jobs [at] foo [dot] io"), "jobs@foo.io");
  assert.equal(contactIn("email my-last-name@agentastic.ai"), null);
  assert.equal(contactIn("Meet us at our office"), null);
});

test("jobs that rule out a Canadian are caught", () => {
  assert.ok(blockedForVisa("San Francisco (U.S. Person Required)"));
  assert.ok(blockedForVisa("we cannot sponsor a new visa."));
  assert.ok(blockedForVisa("No visa sponsorship."));
  assert.ok(blockedForVisa("Visa sponsorship is not available."));
  assert.ok(blockedForVisa("Must have US work authorization."));
  assert.equal(blockedForVisa("Full-time | Visa sponsorship |"), null);
});

test("senior-only posts are told apart from mixed ones", () => {
  assert.equal(seniorOnly(post("A | Senior Software Engineer | NYC")), true);
  assert.equal(seniorOnly(post("A | Senior Software Engineer, Software Engineer | NYC")), false);
});

test("cities, entities and batch age", () => {
  assert.deepEqual(citiesIn("Remote (US), NYC, SF"), ["sf", "nyc", "remote"]);
  assert.deepEqual(citiesIn("SFO airport"), []);
  assert.equal(plain("a &amp; b<p>it&#x27;s"), "a & b\nit's");
  assert.equal(batchAge("Summer 2026", new Date("2026-12-30T00:00:00Z")), 5);
  assert.equal(batchAge("Winter 2027", new Date("2026-12-30T00:00:00Z")), 0);
});

test("better matches come first and non-matches are dropped", () => {
  const skills = [{ label: "Evals", weight: 5, terms: ["eval*"] }, { label: "Python", weight: 1, terms: ["python"] }];
  const out = rank([post("Py | Engineer | SF<p>python"), post("Ev | Engineer | SF<p>evals"), post("No | Chef | SF")], skills);
  assert.deepEqual(out.map((r) => r.startup.name), ["Ev", "Py"]);
});
