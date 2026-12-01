// tools/forks.json and the docs/decisions.md generated from it are public, and
// AGENTS.md lets owner rulings appear there only as English paraphrase; the
// owner's original wording is kept privately. On 2026-11-28 a ruling quoted the
// owner's own Chinese sentences, and no check saw it. This fails on a quoted
// Chinese sentence or a "原话" (original words) label in any entry's text.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const HAN = /[㐀-鿿]/;
const QUOTED = /「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"/g;

function quotedWords(where, text) {
  const found = [...text.matchAll(QUOTED)].filter((m) => HAN.test(m[0])).map((m) => `${where}: ${m[0]}`);
  if (text.includes("原话")) found.push(`${where}: 原话`);
  return found;
}

function strings(value, path, out) {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, `${path}/${k}`, out);
  return out;
}

test("the screen finds quoted Chinese and leaves paraphrase alone", () => {
  expect(quotedWords("x", "the owner said 「我希望是自动会给」 then")).toEqual(["x: 「我希望是自动会给」"]);
  expect(quotedWords("x", 'asked "这个东西会自动给我看吗？" once')).toEqual(['x: "这个东西会自动给我看吗？"']);
  expect(quotedWords("x", "用户 2026-11-28 原话如下")).toEqual(["x: 原话"]);
  expect(quotedWords("x", 'a "quoted" English word, 中文转述，和 S4-R5 一样')).toEqual([]);
});

test("tools/forks.json quotes none of the owner's own words", () => {
  const registry = JSON.parse(readFileSync(join(repoRoot, "tools/forks.json"), "utf8"));
  const found = strings(registry, "", []).flatMap(([path, text]) => quotedWords(path, text));
  expect(found).toEqual([]);
});

test("docs/decisions.md quotes none of the owner's own words", () => {
  const text = readFileSync(join(repoRoot, "docs/decisions.md"), "utf8");
  const found = text.split("\n").flatMap((line, i) => quotedWords(`docs/decisions.md:${i + 1}`, line));
  expect(found).toEqual([]);
});
