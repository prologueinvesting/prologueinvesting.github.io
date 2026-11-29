"use strict";

async function testDatabase() {
  const assert = require("node:assert/strict");
  const fs = require("node:fs");
  const path = require("node:path");
  const { PGlite } = require(process.env.PROLOGUE_TEST_PGLITE || "@electric-sql/pglite");
  const db = new PGlite();
  const sql = fs.readFileSync(path.join(__dirname,"../supabase/migrations/20261129000100_prologue_workspace.sql"),"utf8");
  const alice = "10000000-0000-4000-8000-000000000001";
  const bob = "20000000-0000-4000-8000-000000000002";
  const editor = "30000000-0000-4000-8000-000000000003";
  const draft = "40000000-0000-4000-8000-000000000004";
  const fields = {title:"North Window", pen_name:"Ada Lane", genre:"Fiction", stage:"First chapters", purpose:"Writing time", amount:800, pitch:"An apartment full of letters.", spending_plan:"Two weeks to finish the first three chapters.", sample_text:"Her name was still above the bell."};
  const one = async (statement,vals=[]) => (await db.query(statement,vals)).rows[0];
  async function asUser(id) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id || ""]);
    await db.exec(id ? "set role authenticated" : "set role anon");
  }
  const save = (rev, submit=false, consent=null) => one("select * from public.prologue_save_application($1,$2,$3,$4,$5)",[draft,rev,JSON.stringify(fields),submit,consent]);
  const change = (rev,next,note="",award=null,reference="") => one("select * from public.prologue_transition_application($1,$2,$3,$4,$5,$6)",[draft,rev,next,note,award,reference]);
  try {
    await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$; grant usage on schema auth to anon, authenticated;");
    await db.query("insert into auth.users values ($1),($2),($3)",[alice,bob,editor]);
    await db.exec(sql);
    await db.query("insert into prologue_reviewers values($1)",[editor]);
    await asUser(null);
    assert.equal((await one("select count(*) n from prologue_sample_titles")).n,3);
    await assert.rejects(db.query("select * from prologue_applications"));
    await asUser(alice);
    await db.query("insert into prologue_saved_books(book_slug) values ('salt-orchard')");
    assert.equal((await one("select reader_id from prologue_saved_books")).reader_id,alice);
    await assert.rejects(db.query("insert into prologue_reviewers values($1)",[alice]));
    await assert.rejects(db.query("update prologue_applications set status='paid'"));
    assert.equal((await save(0)).revision,1);
    await assert.rejects(save(0));
    await asUser(bob);
    assert.equal((await db.query("select * from prologue_applications")).rows.length,0);
    assert.equal((await db.query("select * from prologue_saved_books")).rows.length,0);
    await assert.rejects(save(1));
    await asUser(editor);
    assert.equal((await db.query("select * from prologue_applications")).rows.length,0);
    await asUser(alice);
    await assert.rejects(save(1,true,"wrong-version"));
    assert.equal((await save(1,true,"2026-11-29")).status,"submitted");
    await assert.rejects(change(2,"offered","Award",800));
    await asUser(editor);
    assert.equal((await change(2,"in_review")).revision,3);
    await assert.rejects(change(2,"offered","Award",100));
    assert.equal((await change(3,"changes_requested","Please expand the budget.")).revision,4);
    await asUser(alice);
    assert.equal((await save(4,true,"2026-11-29")).revision,5);
    await asUser(editor);
    await assert.rejects(change(5,"offered","Award",900));
    assert.equal((await change(5,"offered","Eight hundred toward writing time.",800)).award_amount,800);
    await asUser(alice);
    assert.equal((await change(6,"accepted")).status,"accepted");
    await asUser(editor);
    await assert.rejects(change(7,"paid"));
    assert.equal((await change(7,"paid","Grant recorded.",null,"Bookkeeping 123")).payment_reference,"Bookkeeping 123");
    await asUser(bob);
    assert.equal((await db.query("select * from prologue_application_events")).rows.length,0);
    await asUser(alice);
    assert.equal((await db.query("select * from prologue_application_events")).rows.length,7);
    const mid = await one("insert into prologue_requests(topic,message) values('Data access or correction','Please correct my details.') returning id");
    await asUser(bob);
    assert.equal((await db.query("select * from prologue_requests")).rows.length,0);
    await assert.rejects(db.query("select prologue_reply_to_request($1,$2)",[mid.id,"OK"]));
    await asUser(editor);
    await db.query("select prologue_reply_to_request($1,$2)",[mid.id,"Please confirm the requested change."]);
    await asUser(alice);
    assert.match((await one("select reply from prologue_requests")).reply,/confirm/);
    console.log("PostgreSQL migration, private shelves, draft isolation, reviewer permissions, version conflicts, consent, grant lifecycle, and correspondence passed.");
  } finally { await db.close(); }
}

testDatabase().catch(error => { console.error(error); process.exitCode = 1; });

