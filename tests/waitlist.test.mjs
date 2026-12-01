import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("waitlist submissions are private, durable, and safe to repeat", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "prologue-signups-"));
  const previous = process.env.PROLOGUE_WAITLIST_DATA_DIR;
  process.env.PROLOGUE_WAITLIST_DATA_DIR = directory;
  const { handlePreview, closeDatabase } = await import("../scripts/preview-waitlist.mjs");

  async function submit(name, email, options = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify({ p_name: name, p_email: email }))]);
    req.method = options.method || "POST";
    req.url = "/rest/v1/rpc/prologue_join_waitlist";
    req.headers = {
      host: "localhost:8398",
      apikey: "local-preview",
      "content-type": "application/json",
      ...options.headers,
    };
    const res = {
      setHeader() {},
      writeHead(status) {
        this.status = status;
        return this;
      },
      end(body) {
        this.body = body;
      },
    };
    await handlePreview(req, res);
    return [res.status, res.body];
  }

  let db;
  try {
    const first = await submit("  Reading Desk  ", "  Hello+Books@EXAMPLE.invalid  ");
    assert.deepEqual(first, [200, "true"]);
    const repeats = await Promise.all([
      submit("Changed", "hello+books@example.invalid"),
      submit("Other", "HELLO+BOOKS@example.invalid"),
    ]);
    for (const result of repeats) assert.deepEqual(result, first);
    for (const [name, email] of [
      [" ", "unused@example.invalid"],
      [null, "unused@example.invalid"],
      ["x".repeat(121), "unused@example.invalid"],
      ["Desk", "without-domain"],
      ["Desk", "a@b"],
      ["Desk", "a b@example.invalid"],
    ])
      assert.equal((await submit(name, email))[0], 400);
    assert.equal((await submit("Desk", "unused@example.invalid", { method: "GET" }))[0], 405);
    assert.equal(
      (await submit("Desk", "unused@example.invalid", { headers: { origin: "https://other.invalid" } }))[0],
      403,
    );
    await closeDatabase();

    // A fresh connection reads the committed row after the preview is closed.
    db = new PGlite(directory);
    const rows = (await db.query("select name,email,joined_at from public.prologue_waitlist")).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Reading Desk");
    assert.equal(rows[0].email, "hello+books@example.invalid");
    assert.ok(rows[0].joined_at);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(db.query("select name,email from public.prologue_waitlist"));
      await assert.rejects(
        db.query(
          "insert into public.prologue_waitlist(name,email) values ('Desk','direct@example.invalid')",
        ),
      );
      await assert.rejects(db.query("update public.prologue_waitlist set name='Changed'"));
      await assert.rejects(db.query("delete from public.prologue_waitlist"));
      assert.equal(
        (
          await db.query(
            "select public.prologue_join_waitlist('Desk', 'hello+books@example.invalid') as ok",
          )
        ).rows[0].ok,
        true,
      );
      await db.exec("reset role");
    }
  } finally {
    await closeDatabase();
    await db?.close();
    if (previous === undefined) delete process.env.PROLOGUE_WAITLIST_DATA_DIR;
    else process.env.PROLOGUE_WAITLIST_DATA_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
