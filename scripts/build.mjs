import { copyFileSync, existsSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "dist");
export const publicFiles = [
  "index.html",
  "legal.html",
  "404.html",
  "typography.css",
  "waitlist.css",
  "waitlist.js",
  "config.js",
  "assets/bookmark.svg",
  "assets/bonum/texgyrebonum-regular.otf",
  "assets/bonum/texgyrebonum-italic.otf",
  "assets/bonum/texgyrebonum-bold.otf",
  "assets/bonum/texgyrebonum-bolditalic.otf",
  "assets/bonum/GUST-FONT-LICENSE.txt",
  "assets/bonum/LPPL-1.3c.txt",
  "assets/bonum/SOURCE.txt",
];

const retiredFiles = new Set([
  "styles.css",
  "edition.css",
  "app.js",
  "backend.js",
  "funding.js",
  "desks.js",
  "editorial.js",
  "works.js",
  "library.js",
  "samples.js",
  "assets/fonts/type.css",
  "assets/fonts/DM-Sans-OFL.txt",
  "assets/fonts/Instrument-Serif-OFL.txt",
  "vendor/supabase/supabase-2.119.2.js",
  "vendor/supabase/LICENSE",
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
function directoriesFor(files) {
  return new Set(
    [...files].flatMap((file) => {
      const parts = file.split("/");
      return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join("/"));
    }),
  );
}
const currentDirs = directoriesFor(publicFiles);
const retiredDirs = directoriesFor(retiredFiles);
export function buildWaitlist() {
  const staleFiles = [],
    staleDirs = [];

  // Check the entire tree before replacing any files in a previous build.
  function checkOutput(subdir = "") {
    for (const entry of readdirSync(path.join(output, subdir), { withFileTypes: true })) {
      const name = path.posix.join(subdir, entry.name);
      if (entry.isDirectory() && (currentDirs.has(name) || retiredDirs.has(name))) {
        checkOutput(name);
        if (!currentDirs.has(name)) staleDirs.push(name);
      } else if (entry.isFile() && retiredFiles.has(name)) staleFiles.push(name);
      else if (!entry.isFile() || !publicFiles.includes(name))
        throw new Error("Unexpected entry in dist: " + name);
    }
  }
  if (existsSync(output)) checkOutput();
  for (const file of publicFiles) {
    const target = path.join(output, file);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(root, file), target);
  }
  for (const file of staleFiles) unlinkSync(path.join(output, file));
  for (const dir of staleDirs) rmdirSync(path.join(output, dir));
  console.log("Prepared " + publicFiles.length + " public waitlist files in dist/.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  buildWaitlist();
