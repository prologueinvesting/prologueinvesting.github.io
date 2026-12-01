"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require(process.env.PROLOGUE_TEST_PGLITE || "@electric-sql/pglite");

async function testDatabase() {
  const db = new PGlite();
  const writer = "10000000-0000-4000-8000-000000000001";
  const reader = "20000000-0000-4000-8000-000000000002";
  const editor = "30000000-0000-4000-8000-000000000003";
  const manuscript = "40000000-0000-4000-8000-000000000004";
  const fields = {
    title: "North Window",
    pen_name: "Proof Desk",
    genre: "Fiction",
    stage: "First chapters",
    purpose: "Writing time",
    amount: 800,
    pitch: "An apartment full of letters.",
    spending_plan: "Rent for two weeks of revision.",
    sample_text: "Her name was still above the bell.",
  };
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
  const one = async (sql, params = []) => (await rows(sql, params))[0];
  const run = (sql, params = []) => db.query(sql, params);
  async function member(id) {
    await db.exec("reset role");
    await run("select set_config('request.jwt.claim.sub',$1,false)", [id || ""]);
    await db.exec(id ? "set role authenticated" : "set role anon");
  }
  async function processor() {
    await db.exec("reset role; set role service_role");
  }
  const save = (revision, submit = false, consent = null) =>
    one("select * from prologue_save_application($1,$2,$3,$4,$5)", [
      manuscript,
      revision,
      fields,
      submit,
      consent,
    ]);
  const transition = (rev, next, note = "") =>
    one("select * from prologue_transition_application($1,$2,$3,$4)", [manuscript, rev, next, note]);
  const catalog = () => rows("select * from prologue_funding_works()");
  const timeline = (rev, stage, fund = "2027-04-30", publication = "2027-06-01") =>
    one("select * from prologue_set_timeline($1,$2,$3,$4,$5)", [manuscript, rev, stage, fund, publication]);
  const receipt = (id, token) => rows("select * from prologue_receipt($1,$2)", [id, token]);
  const settle = (event, time, gift, refund = 0, disputed = false, amount = 5000) =>
    run("select prologue_settle_donation($1,$2,$3,$4,$5,$6,$7,$8,$9)", [
      event,
      time,
      gift.id,
      gift.account_id,
      gift.live,
      "intent_" + gift.id,
      amount,
      refund,
      disputed,
    ]);
  async function issueGift(live, donor) {
    return one(
      "insert into prologue_donations(attempt,campaign_id,donor_id,account_id,live,amount_cents,fee_cents,consent_version) values(gen_random_uuid(),$1,$2,$3,$4,5000,250,'2026-11-29') returning *",
      [manuscript, donor, live ? "account_live_fixture" : "account_test_fixture", live],
    );
  }
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon, authenticated, service_role;",
    );
    await run("insert into auth.users values($1),($2),($3)", [writer, reader, editor]);
    const dir = path.join(__dirname, "../supabase/migrations");
    for (const file of fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      if (file === "20261130000300_fiction_catalog.sql") {
        // Model a reader who already saved a title from an earlier catalog.
        await run(
          "insert into prologue_sample_titles(slug,title) values('retired-serial','Retired serial')",
        );
        await run("insert into prologue_saved_books(reader_id,book_slug) values($1,'retired-serial')", [
          writer,
        ]);
      }
      await db.exec(fs.readFileSync(path.join(dir, file), "utf8"));
    }
    await run("insert into prologue_reviewers values($1)", [editor]);

    await member(null);
    assert.deepEqual(
      (await rows("select slug from prologue_sample_titles order by slug")).map((r) => r.slug),
      ["a-lemon-tree-for-ruth", "the-half-past-ferry"],
    );
    assert.equal((await one("select mode from prologue_payment_settings")).mode, "off");
    await assert.rejects(run("select * from prologue_applications"));
    await member(writer);
    assert.equal((await one("select book_slug from prologue_saved_books")).book_slug, "retired-serial");
    await run("delete from prologue_saved_books where book_slug='retired-serial'");
    await assert.rejects(run("insert into prologue_saved_books(book_slug) values ('retired-serial')"));
    await run("insert into prologue_saved_books(book_slug) values ('a-lemon-tree-for-ruth')");
    await run("insert into prologue_saved_books(book_slug) values ('the-half-past-ferry')");
    await assert.rejects(run("insert into prologue_saved_books(book_slug) values ('salt-orchard')"));
    await assert.rejects(run("insert into prologue_saved_books(book_slug) values ('unpublished')"));
    await assert.rejects(run("insert into prologue_reviewers values($1)", [writer]));
    const saveWork = (revision, form, extra = {}) =>
      one("select * from prologue_save_funding_work($1,$2,$3,false,null)", [
        manuscript,
        revision,
        {
          ...fields,
          work_form: form,
          first_goal_name: "A week to revise",
          publication_goal: 250,
          publication_goal_name: "Typesetting and proofs",
          funding_target_on: "2027-04-15",
          publication_month: "2027-05-01",
          ...extra,
        },
      ]);
    await assert.rejects(saveWork(0, "Unknown"));
    await assert.rejects(saveWork(0, "Story", { first_goal_name: "x".repeat(91) }));
    await assert.rejects(saveWork(0, "Story", { publication_goal: -1 }));
    await assert.rejects(saveWork(0, "Story", { publication_month: "2027-03-01" }));
    const story = await saveWork(0, "Story");
    assert.equal(story.work_form, "Story");
    assert.equal(story.revision, 1);
    await assert.rejects(timeline(story.timeline_revision, "editing"));
    const publishChapter = () =>
      run(
        "insert into prologue_chapters(campaign_id,title,body) values($1,'Late light','The streetlights blinked on.')",
        [manuscript],
      );
    await assert.rejects(publishChapter());
    await assert.rejects(save(0));
    await member(reader);
    assert.deepEqual(await rows("select * from prologue_applications"), []);
    assert.deepEqual(await rows("select * from prologue_saved_books"), []);
    await assert.rejects(save(1));
    await member(editor);
    assert.deepEqual(await rows("select * from prologue_applications"), []);
    await member(writer);
    await assert.rejects(save(1, true, "outdated"));
    assert.equal((await save(1, true, "2026-11-29")).status, "submitted");
    await assert.rejects(transition(2, "approved"));
    await member(editor);
    assert.equal((await transition(2, "in_review")).revision, 3);
    await assert.rejects(transition(2, "approved"));
    await assert.rejects(transition(3, "changes_requested"));
    assert.equal((await transition(3, "changes_requested", "Please expand the estimate.")).revision, 4);
    await member(writer);
    assert.equal((await save(4, true, "2026-11-29")).revision, 5);
    await member(editor);
    assert.equal((await transition(5, "approved")).revision, 6);
    await assert.rejects(transition(6, "published"));
    await member(null);
    assert.deepEqual(await catalog(), []);
    await member(writer);
    assert.equal((await transition(6, "published")).status, "published");
    const scheduled = await timeline(story.timeline_revision, "editing");
    assert.equal(scheduled.timeline_stage, "editing");
    assert.equal(scheduled.publication_goal, 250);
    assert.equal(
      (await timeline(story.timeline_revision, "editing")).timeline_revision,
      scheduled.timeline_revision,
    );
    await assert.rejects(timeline(story.timeline_revision, "released"));
    await assert.rejects(timeline(scheduled.timeline_revision, "unknown"));
    await assert.rejects(timeline(scheduled.timeline_revision, "editing", "2027-04-15", "2027-05-12"));
    await assert.rejects(saveWork(7, "Story", { publication_goal: 500 }));
    assert.equal((await catalog())[0].chapter_count, 1);
    await publishChapter();
    await run(
      "insert into prologue_writer_updates(campaign_id,title,body) values($1,'Revising','The first chapter has a new opening.')",
      [manuscript],
    );
    await member(reader);
    await assert.rejects(timeline(scheduled.timeline_revision, "released"));
    await run("insert into prologue_saved_books(book_slug) values($1)", [manuscript]);
    await assert.rejects(publishChapter());
    await assert.rejects(
      run("insert into prologue_writer_updates(campaign_id,title,body) values($1,'Test','Test')", [
        manuscript,
      ]),
    );
    assert.deepEqual(await rows("select * from prologue_application_events"), []);
    await assert.rejects(run("update prologue_payment_settings set mode='live'"));
    await member(null);
    const [publicPage] = await catalog();
    assert.equal(publicPage.purpose, "Writing time");
    assert.equal(publicPage.first_goal_name, "A week to revise");
    assert.equal(publicPage.publication_goal_name, "Typesetting and proofs");
    assert.equal(publicPage.timeline_stage, "editing");
    assert.equal(publicPage.publication_goal, 250);
    assert.equal(
      (await one("select publication_month::text from prologue_funding_works()")).publication_month,
      "2027-06-01",
    );
    await assert.rejects(timeline(scheduled.timeline_revision, "publishing"));
    assert.equal(publicPage.sample_text, fields.sample_text);
    assert.equal(publicPage.work_form, "Story");
    assert.equal(publicPage.chapter_count, 2);
    assert.equal((await one("select title from prologue_chapters")).title, "Late light");
    await assert.rejects(publishChapter());
    assert.ok(publicPage.profile_id && publicPage.profile_id !== writer);
    await assert.rejects(run("select * from prologue_author_profiles"));
    assert.equal(publicPage.checkout_mode, "off");
    for (const privateField of ["owner_id", "account_id", "email", "consent_version", "receipt_token"])
      assert.equal(Object.hasOwn(publicPage, privateField), false);
    assert.equal((await rows("select * from prologue_writer_updates")).length, 1);
    await db.exec("reset role; update prologue_payment_settings set mode='test'");
    await processor();
    await run(
      "insert into prologue_payout_accounts values($1,false,'account_test_fixture',true,true),($1,true,'account_live_fixture',true,true)",
      [writer],
    );
    const testGift = await issueGift(false, null);
    await settle("test-paid", 10, testGift);
    await member(null);
    assert.equal((await catalog())[0].checkout_mode, "test");
    assert.equal(Number((await catalog())[0].raised_cents), 0);
    assert.deepEqual(await receipt(testGift.id, manuscript), []);
    assert.equal((await receipt(testGift.id, testGift.receipt_token))[0].status, "paid");
    await db.exec("reset role; update prologue_payment_settings set mode='live'");
    await processor();
    const gift = await issueGift(true, reader);
    await assert.rejects(settle("mismatch", 19, gift, 0, false, 1));
    await settle("paid", 20, gift);
    await settle("paid", 20, gift);
    await member(reader);
    assert.equal(Number((await catalog())[0].raised_cents), 5000);
    const ownReceipts = await rows("select * from prologue_my_donations()");
    assert.equal(ownReceipts.length, 1);
    assert.equal(ownReceipts[0].receipt_token, gift.receipt_token);
    await assert.rejects(run("select * from prologue_donations"));
    await assert.rejects(settle("unprivileged", 21, gift));
    await member(writer);
    assert.deepEqual(await rows("select * from prologue_my_donations()"), []);
    await processor();
    await settle("partial", 22, gift, 1200);
    await settle("earlier", 21, gift);
    await member(null);
    assert.equal(Number((await catalog())[0].raised_cents), 3800);
    await processor();
    await settle("disputed", 23, gift, 1200, true);
    await member(null);
    assert.equal(Number((await catalog())[0].gifts), 0);
    await processor();
    await settle("resolved", 24, gift, 1200);
    await settle("refunded", 25, gift, 5000);
    await member(null);
    assert.equal((await receipt(gift.id, gift.receipt_token))[0].status, "refunded");
    await member(writer);
    assert.equal((await transition(7, "paused")).status, "paused");
    await member(null);
    assert.deepEqual(await catalog(), []);
    assert.deepEqual(await rows("select * from prologue_writer_updates"), []);
    assert.deepEqual(await rows("select * from prologue_chapters"), []);
    assert.equal((await receipt(gift.id, gift.receipt_token)).length, 1);
    await member(reader);
    const request = await one(
      "insert into prologue_requests(topic,message) values('Payment or refund','Please check my receipt.') returning id",
    );
    await member(writer);
    assert.deepEqual(await rows("select * from prologue_requests"), []);
    await assert.rejects(run("select prologue_reply_to_request($1,'Reply')", [request.id]));
    await member(editor);
    await run("select prologue_reply_to_request($1,'We found the refund.')", [request.id]);
    await member(reader);
    assert.match((await one("select reply from prologue_requests")).reply, /refund/);
    // Publishing a second manuscript under the same pen name reuses its public profile.
    const another = "60000000-0000-4000-8000-000000000006";
    await member(writer);
    await run("select prologue_save_application($1,0,$2,true,'2026-11-29')", [
      another,
      { ...fields, title: "February", pen_name: "PROOF DESK" },
    ]);
    await member(editor);
    await run("select prologue_transition_application($1,1,'approved','')", [another]);
    await member(writer);
    await run("select prologue_transition_application($1,2,'published','')", [another]);
    await member(null);
    assert.equal((await catalog())[0].profile_id, publicPage.profile_id);
    assert.equal((await catalog())[0].publication_goal, null);
    assert.equal((await catalog())[0].first_goal_name, null);
    assert.equal((await catalog())[0].publication_goal_name, null);
    assert.equal((await catalog())[0].funding_target_on, null);
    console.log(
      "PostgreSQL passed: private drafts, work forms, chapters, review, visibility, bookmarks, support, donation settlement, refunds and disputes.",
    );
  } finally {
    await db.close();
  }
}
testDatabase().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
