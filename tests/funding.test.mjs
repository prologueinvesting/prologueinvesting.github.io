import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../funding.js", import.meta.url), "utf8");
const view = runInNewContext(source + "\nprologueFunding({esc,money})", {
  esc: String,
  money: (n) => "$" + n.toLocaleString("en-US"),
});
const novel = {
  id: "novel",
  purpose: "Editing",
  goal: 10000,
  publicationGoal: 2500,
  raisedCents: 424100,
  gifts: 42,
  mode: "live",
};

test("shows actual USD for the next goal and the amount still needed", () => {
  const goal = view.goal(novel);
  assert.equal(goal.raised, 424100);
  assert.equal(goal.remaining, 575900);
  const panel = view.panel(novel);
  for (const text of ["An editor", "$4,241", "/ $10,000 USD", "$5,759 still needed"])
    assert.ok(panel.includes(text));
});
test("publication counts only money above the first target, including cents and refunds", () => {
  assert.equal(view.goal({ ...novel, raisedCents: 1000000 }).raised, 0);
  const publication = view.goal({ ...novel, raisedCents: 1000001 });
  assert.equal(publication.label, "Publication costs");
  assert.equal(publication.raised, 1);
  assert.equal(publication.remaining, 249999);
  assert.equal(view.goal({ ...novel, raisedCents: 999999 }).remaining, 1);
  assert.match(view.panel({ ...novel, raisedCents: 1250000 }), /Funding goal met/);
  const legacy = view.goal({
    ...novel,
    publicationGoal: null,
    purpose: "Writing time",
    raisedCents: 1100000,
  });
  assert.equal(legacy.label, "Writing time");
  assert.equal(legacy.raised, 1100000);
});
test("readers see the writer's names for the current and following goals", () => {
  const named = { ...novel, goalLabel: "A line edit", publicationGoalLabel: "Page proofs" };
  assert.equal(view.goal(named).label, "A line edit");
  assert.match(view.panel(named), /After this goal · Page proofs/);
  assert.equal(view.goal({ ...named, raisedCents: 1010000 }).label, "Page proofs");
});
test("funding deadlines use the reader's calendar date, including the final day", () => {
  class FixedDate extends Date {
    constructor(...args) {
      if (args.length) super(...args);
      else super(2027, 2, 15, 12);
    }
  }
  const timed = runInNewContext(source + "\nprologueFunding({esc,money})", {
    Date: FixedDate,
    esc: String,
    money: String,
  });
  const day = (fundingTarget) => timed.timeline({ ...novel, fundingTarget });
  assert.match(day("2027-03-14"), /target date has passed/);
  assert.match(day("2027-03-15"), /falls today/);
  assert.match(day("2027-03-16"), /1 day until/);
});
test("money does not imply editing or publication and private targets are optional", () => {
  const full = { ...novel, raisedCents: 1500000 };
  assert.match(view.timeline(full), /aria-current="step"[^<]*><span[^>]*><\/span><span>Fundraising/);
  assert.match(
    view.timeline({
      ...full,
      timelineStage: "editing",
      fundingTarget: "2027-02-01",
      publicationMonth: "2027-06-01",
    }),
    /Target Feb 1, 2027/,
  );
  assert.match(view.timeline({ ...full, timelineStage: "released" }), />Published</);
  const manuscript = { chapters: [{}] };
  assert.doesNotMatch(view.timeline(manuscript), /Invalid Date/);
  assert.doesNotMatch(view.panel(manuscript), /data-action="donate"|\$0/);
  assert.doesNotMatch(view.panel({ ...novel, raisedCents: 0, chapters: [{}] }), /data-action="donate"/);
});

test("the built-in stories identify their origin and accept no gifts", () => {
  const catalog = readFileSync(new URL("../works.js", import.meta.url), "utf8");
  const works = runInNewContext(catalog + "\nprologueFiction");
  assert.ok(works.length);
  for (const work of works) {
    assert.equal(work.author, "Prologue");
    assert.equal(work.credit, "AI-written fiction");
    assert.ok(work.chapters.length && work.chapters.every((chapter) => chapter.body.trim()));
    assert.doesNotMatch(JSON.stringify(work), /https?:\/\//);
    assert.match(view.panel(work), /accepts no gifts/);
    assert.doesNotMatch(view.panel(work), /data-action="donate"/);
  }
});
