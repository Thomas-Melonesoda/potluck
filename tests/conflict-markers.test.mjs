// A merge resolved by hand can leave git's conflict markers in any file, not
// only the plugin files tools/generate.mjs screens. On 2026-11-28 a resolved
// CHANGES.md reached a PR branch with its markers still in it, and no check saw
// it. This scans every tracked text file instead.
import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const MARKER = /^(<{7}|\|{7}|={7}|>{7})( |$)/;

function markerLines(name, text) {
  return text
    .split("\n")
    .flatMap((line, i) => (MARKER.test(line.replace(/\r$/, "")) ? [`${name}:${i + 1}: ${line}`] : []));
}

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: repoRoot, encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

test("the repository tracks files to check", () => {
  expect(tracked).toContain("CHANGES.md");
});

test("the screen names each marker line of a three-way conflict", () => {
  const text = "a\n<<<<<<< ours\nb\n||||||| base\nc\n=======\nd\n>>>>>>> theirs\r\ne\n";
  expect(markerLines("f.md", text)).toEqual([
    "f.md:2: <<<<<<< ours",
    "f.md:4: ||||||| base",
    "f.md:6: =======",
    "f.md:8: >>>>>>> theirs\r",
  ]);
  expect(markerLines("f.md", "======== eight\n<<<<<<<< eight\n  =======\n")).toEqual([]);
});

test("no tracked file holds an unresolved conflict marker", () => {
  const found = [];
  for (const name of tracked) {
    const path = join(repoRoot, name);
    let stat;
    try {
      stat = lstatSync(path);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    const raw = readFileSync(path);
    if (raw.includes(0)) continue;
    found.push(...markerLines(name, raw.toString("utf8")));
  }
  expect(found).toEqual([]);
});
