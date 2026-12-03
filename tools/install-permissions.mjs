#!/usr/bin/env node
// Add potluck's recommended permission settings to your own Claude Code and
// Codex settings, so the commands potluck runs on every task stop asking.
// See docs/permissions.md.
//
//   node tools/install-permissions.mjs                Claude Code allow rules
//   node tools/install-permissions.mjs --bypass       also start Claude Code in
//                                                     bypassPermissions (a VM or container only)
//   node tools/install-permissions.mjs --codex        Codex auto-review settings (only)
//   add --dry-run to print what would change, --settings <file> or
//   --codex-config <file> to name another file
//
// The Claude Code file is settings.json in ${CLAUDE_CONFIG_DIR:-$HOME/.claude},
// and the Codex file is config.toml in ${CODEX_HOME:-$HOME/.codex}; both apply
// to every project. It only adds: it keeps every key and rule already there and
// never removes one. A Claude Code defaultMode already set is changed only by
// --bypass. A Codex file that already sets one of the keys is left as it is,
// with the lines to change printed. Before changing a file it copies it to
// <file>.bak-<time>. A Claude Code file that is not valid JSON is left as it is.
//
// Exit status: 0 done (or nothing to add), 1 a file was left as it is because
// it cannot be read, parsed, or merged safely, 2 usage error.

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(`./permissions/${name}`, import.meta.url));

export function recommended() {
  return JSON.parse(readFileSync(here("claude-allow.json"), "utf8")).permissions.allow;
}

// The Claude Code settings with the missing rules appended, and what changed.
export function merge(settings, rules, { bypass = false } = {}) {
  const permissions = settings.permissions ?? {};
  const allow = Array.isArray(permissions.allow) ? permissions.allow : [];
  const added = rules.filter((rule) => !allow.includes(rule));
  const next = { ...permissions, allow: [...allow, ...added] };
  const changes = added.map((rule) => `allow ${rule}`);
  if (bypass && permissions.defaultMode !== "bypassPermissions") {
    next.defaultMode = "bypassPermissions";
    changes.push("defaultMode bypassPermissions");
  }
  return { settings: { ...settings, permissions: next }, changes };
}

const CODEX_TOP = ["sandbox_mode", "approval_policy", "approvals_reviewer"];

// The Codex config with potluck's settings added, or the keys already set
// that stop a safe merge. Top-level keys go first, since TOML puts every key
// after a [table] header inside that table.
export function mergeCodex(text) {
  const recommendedText = readFileSync(here("codex-config.toml"), "utf8");
  const lines = recommendedText.split("\n").filter((line) => line && !line.startsWith("#"));
  const tableAt = lines.findIndex((line) => line.startsWith("["));
  const top = lines.slice(0, tableAt);
  const table = lines.slice(tableAt);
  const has = (line) => text.split("\n").some((l) => l.trim() === line);
  if (lines.every(has)) return { text, already: true, conflicts: [] };
  const setKey = (key) => new RegExp(`^\\s*${key}\\s*=`, "m");
  const conflicts = CODEX_TOP.filter((key) => setKey(key).test(text));
  if (/^\s*(?:\[\s*sandbox_workspace_write\s*\]|sandbox_workspace_write\s*[.=])/m.test(text)) conflicts.push("sandbox_workspace_write");
  if (setKey("default_permissions").test(text)) conflicts.push("default_permissions");
  if (conflicts.length) return { text, conflicts, wanted: lines };
  const body = text.trimEnd();
  const out = `${top.join("\n")}\n${body ? `\n${body}\n` : ""}\n${table.join("\n")}\n`;
  return { text: out, conflicts: [], added: lines };
}

function backup(file) {
  const copy = `${file}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  copyFileSync(file, copy);
  console.log(`potluck: the old file is saved at ${copy}.`);
}

function claude(file, { bypass, dryRun }) {
  let current = {};
  const exists = existsSync(file);
  if (exists) {
    try {
      current = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      console.error(`potluck: ${file} is not valid JSON (${error.message}), so it was left as it is. Fix it and run this again.`);
      return 1;
    }
    const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    if (!isObject(current)) {
      console.error(`potluck: ${file} does not hold a JSON object, so it was left as it is.`);
      return 1;
    }
    if ((current.permissions !== undefined && !isObject(current.permissions)) || (current.permissions?.allow !== undefined && !Array.isArray(current.permissions.allow))) {
      console.error(`potluck: ${file} has a permissions value that is not an object, or an allow value that is not a list, so it was left as it is.`);
      return 1;
    }
  }
  const { settings, changes } = merge(current, recommended(), { bypass });
  if (changes.length === 0) {
    console.log(`potluck: ${file} already has every recommended setting. Nothing changed.`);
    return 0;
  }
  console.log(`potluck: ${dryRun ? "would add" : "adding"} ${changes.length} setting(s) to ${file}:`);
  for (const change of changes) console.log(`  ${change}`);
  if (dryRun) return 0;
  if (exists) backup(file);
  else mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
  console.log("potluck: done. Start a new Claude Code session for it to apply.");
  return 0;
}

function codex(file, { dryRun }) {
  const exists = existsSync(file);
  const text = exists ? readFileSync(file, "utf8") : "";
  const result = mergeCodex(text);
  if (result.already) {
    console.log(`potluck: ${file} already runs without asking. Nothing changed.`);
    return 0;
  }
  if (result.conflicts.length) {
    console.error(`potluck: ${file} already sets ${result.conflicts.join(", ")}, so it was left as it is. To use potluck's recommendation, make it hold these lines (top-level keys above any [table]):`);
    for (const line of result.wanted) console.error(`  ${line}`);
    return 1;
  }
  console.log(`potluck: ${dryRun ? "would add" : "adding"} to ${file}:`);
  for (const line of result.added) console.log(`  ${line}`);
  if (dryRun) return 0;
  if (exists) backup(file);
  else mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, result.text);
  console.log("potluck: done. Start a new Codex session for it to apply.");
  return 0;
}

export function main(argv, env = process.env) {
  let settings = join(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json");
  let codexConfig = join(env.CODEX_HOME || join(homedir(), ".codex"), "config.toml");
  const flags = { dryRun: false, bypass: false, codex: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dry-run") flags.dryRun = true;
    else if (argv[i] === "--bypass") flags.bypass = true;
    else if (argv[i] === "--codex") flags.codex = true;
    else if (argv[i] === "--settings" && argv[i + 1]) settings = argv[++i];
    else if (argv[i] === "--codex-config" && argv[i + 1]) codexConfig = argv[++i];
    else {
      console.error("usage: node tools/install-permissions.mjs [--bypass] [--codex] [--dry-run] [--settings <file>] [--codex-config <file>]");
      return 2;
    }
  }
  return flags.codex ? codex(codexConfig, flags) : claude(settings, flags);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
