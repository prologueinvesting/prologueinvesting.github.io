import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { buildWaitlist, publicFiles } from "./build.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataDir = path.resolve(
  process.env.PROLOGUE_WAITLIST_DATA_DIR || path.join(root, "..", ".prologue-local", "waitlist"),
);
const port = Number(process.env.PROLOGUE_PREVIEW_PORT || 8398);
const rpc = "/rest/v1/rpc/prologue_join_waitlist";
const migration = new URL("../supabase/migrations/20261130000400_waitlist.sql", import.meta.url);
const contentTypes = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".otf": "font/otf",
  ".txt": "text/plain",
};
let database;

async function openDatabase() {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  const db = new PGlite(dataDir);
  try {
    for (const role of ["anon", "authenticated", "service_role"]) {
      await db.exec(
        "do $$ begin create role " + role + "; exception when duplicate_object then null; end $$;",
      );
    }
    await db.exec(await readFile(migration, "utf8"));
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}
function getDatabase() {
  database ??= openDatabase().catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}
async function signup(req, res) {
  const expectedOrigin = "http://" + req.headers.host;
  if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
  if (
    req.headers.apikey !== "local-preview" ||
    (req.headers.origin && req.headers.origin !== expectedOrigin)
  )
    return res.writeHead(403).end();
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") return res.writeHead(415).end();

  const pieces = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 4096) return res.writeHead(413).end();
    pieces.push(part);
  }
  let values;
  try {
    values = JSON.parse(Buffer.concat(pieces).toString());
  } catch {
    return res.writeHead(400).end();
  }
  if (typeof values?.p_name !== "string" || typeof values?.p_email !== "string")
    return res.writeHead(400).end();

  const db = await getDatabase();
  const joined = await db.transaction(async (tx) => {
    await tx.exec("set local role anon");
    const result = await tx.query("select public.prologue_join_waitlist($1, $2) as joined", [
      values.p_name,
      values.p_email,
    ]);
    return result.rows[0].joined;
  });
  res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(joined));
}

export async function handlePreview(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === rpc) return await signup(req, res);
    if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, { Allow: "GET, HEAD" }).end();
    const name = pathname === "/" ? "index.html" : pathname.slice(1);
    const exists = publicFiles.includes(name);
    const file = exists ? name : "404.html";
    const body =
      file === "config.js"
        ? 'const prologueConfig=Object.freeze({url:location.origin,publishableKey:"local-preview",localPreview:true});'
        : await readFile(path.join(root, "dist", file));
    res.writeHead(exists ? 200 : 404, {
      "Content-Type": contentTypes[path.extname(file)] || "application/octet-stream",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    res.writeHead(["23502", "23514"].includes(error.code) ? 400 : 503).end();
  }
}

export async function closeDatabase() {
  if (database) {
    const db = await database;
    database = undefined;
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  buildWaitlist();
  const server = createServer(handlePreview);
  server.on("error", (error) => {
    console.error("Could not start the local preview on port " + port + " (" + error.code + ").");
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () =>
    console.log("Waitlist preview: http://127.0.0.1:" + server.address().port + "/"),
  );
  const close = () =>
    server.close(() => {
      void closeDatabase();
    });
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}
