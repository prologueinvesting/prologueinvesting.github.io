import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const git = (args) => execFileSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const names = (args) => git(args).toString("utf8").split("\0").filter(Boolean);
const flags = new Set(names(["ls-files", "-ci", "--exclude-standard", "-z"]));
const patterns = [
  /(?:sk|rk)_(?:live|test)_[a-zA-Z0-9]{12,}/,
  /(?:whsec_|sb_secret_|sbp_)[a-zA-Z0-9_-]{12,}/,
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  /(?:postgres|postgresql):\/\/[^\s:@/]+:[^\s@/]+@/i,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16})\b/,
];

function containsCredential(buffer) {
  if (buffer.subarray(0, 8192).includes(0)) return false;
  const source = buffer.toString("utf8");
  if (patterns.some((pattern) => pattern.test(source))) return true;
  for (const [, payload] of source.matchAll(/\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
    try {
      if (JSON.parse(Buffer.from(payload, "base64url")).role === "service_role") return true;
    } catch {
      /* Non-token strings can occur in bundled sources. */
    }
  }
  return false;
}

const workingFiles = names(["ls-files", "-co", "--exclude-standard", "-z"]);
for (const file of workingFiles) {
  try {
    if (containsCredential(readFileSync(join(root, file)))) flags.add(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
for (const file of names(["diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z"])) {
  if (containsCredential(git(["show", ":" + file]))) flags.add(file);
}
if (flags.size) {
  for (const file of flags) console.error("Review before publishing: " + file);
  process.exitCode = 1;
} else {
  console.log(
    "Checked " +
      workingFiles.length +
      " Git-visible files. No recognized private credentials or tracked ignore matches.",
  );
}
