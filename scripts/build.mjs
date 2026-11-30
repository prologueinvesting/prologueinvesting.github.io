import { copyFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "dist");
const files = [
  "index.html",
  "legal.html",
  "styles.css",
  "edition.css",
  "config.js",
  "app.js",
  "backend.js",
  "funding.js",
  "desks.js",
  "editorial.js",
  "works.js",
  "assets/bookmark.svg",
  "assets/fonts/type.css",
  "assets/fonts/DM-Sans-OFL.txt",
  "assets/fonts/Instrument-Serif-OFL.txt",
  "vendor/supabase/supabase-2.119.2.js",
  "vendor/supabase/LICENSE",
];
const directories = new Set(
  files.flatMap((file) => {
    const parts = file.split("/");
    return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join("/"));
  }),
);

const retiredFiles = new Set([
  "library.js",
  "samples.js",
  "assets/art/evening-library.webp",
  "assets/art/writer-at-work.jpg",
  "assets/art/shivering-sand.jpg",
  "assets/art/distant-fleet.jpg",
  "assets/art/return-road.jpg",
  "assets/art/reading-table.webp",
  "assets/art/salt-orchard.webp",
  "assets/art/night-post.webp",
  "assets/art/glasshouse-ledger.webp",
]);
const retiredOutput = [];

// Refuse an unexpected output entry instead of publishing or deleting someone else's file.
function checkOutput(subdir = "") {
  for (const entry of readdirSync(path.join(output, subdir), { withFileTypes: true })) {
    const relative = path.posix.join(subdir, entry.name);
    if (entry.isDirectory() && (directories.has(relative) || relative === "assets/art"))
      checkOutput(relative);
    else if (entry.isFile() && retiredFiles.has(relative)) retiredOutput.push(relative);
    else if (!entry.isFile() || !files.includes(relative))
      throw new Error("Unexpected entry in dist: " + relative);
  }
}
if (existsSync(output)) checkOutput();
for (const file of files) {
  const target = path.join(output, file);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join(root, file), target);
}
for (const file of retiredOutput) unlinkSync(path.join(output, file));
console.log("Prepared " + files.length + " public site files in dist/.");
