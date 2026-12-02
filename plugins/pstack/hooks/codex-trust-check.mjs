// potluck: tells the user, from Claude Code, when Codex has switched potluck's
// hooks off. Codex ties hook trust to the plugin's contents, so after any
// update the git guardrail, the gates lock, and the routing hook stop running
// on Codex until the user trusts them again, and Codex itself says only
// `hook: <event> Failed` (#96). A hook Codex has switched off cannot warn about
// itself, so this runs on Claude Code's SessionStart instead.
//
// It reads only local files and starts no Codex process, so nothing leaves the
// machine. For each hook in Codex's copy of potluck it reads the hook's entry
// under `[hooks.state]` in Codex's config.toml and compares its
// `trusted_content_hash` with the plugin's current content hash, computed the
// way Codex computes it (codex-rs/hooks/src/engine/plugin_fingerprint.rs). Every
// file of the plugin, the hooks file included, goes into that hash, so any
// update shows. It never writes Codex's trust: the user trusts the hooks in
// Codex's own prompt. It stays silent when Codex's copy of potluck is missing or
// turned off, for a hook the user turned off, for an approval stored in Codex's
// older format, when anything cannot be read, and when PSTACK_SESSION_HOOK=off.
//
// `node codex-trust-check.mjs --hook` prints Claude Code's SessionStart JSON;
// with no flag it prints the status for a person and exits 1 when hooks are off.
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

export function codexHome(env = process.env) {
  return env.CODEX_HOME || join(env.HOME || homedir(), ".codex");
}

function u64(n) {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(BigInt(n));
  return bytes;
}

// Codex's plugin_content_hash: a depth-first walk in byte order of names,
// hashing each entry's relative path, its kind, and a file's length and bytes.
export function contentHash(root) {
  const hash = createHash("sha256").update("codex-plugin-bundle-v1");
  const pending = [root];
  while (pending.length) {
    const path = pending.pop();
    const rel = relative(root, path);
    const base = rel.split(sep).pop();
    if (rel && (base === "__pycache__" || base === ".venv" || base.endsWith(".pyc") || base.endsWith(".egg-info"))) continue;
    const name = Buffer.from(rel);
    hash.update(u64(name.length)).update(name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      hash.update("directory");
      const entries = readdirSync(path).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
      for (const entry of entries.reverse()) pending.push(join(path, entry));
    } else if (stat.isFile()) {
      const bytes = readFileSync(path);
      hash.update("file").update(u64(bytes.length)).update(bytes);
    } else {
      throw new Error(`unsupported plugin entry: ${path}`);
    }
  }
  return `sha256:${hash.digest("hex")}`;
}

// A plain TOML value: a basic or literal string, true, false, or the bare text
// before an inline comment.
function tomlValue(text) {
  const quoted = text.match(/^"((?:[^"\\]|\\.)*)"/) ?? text.match(/^'([^']*)'/);
  if (quoted) return quoted[1];
  const bare = text.replace(/\s*#.*$/, "");
  return bare === "true" ? true : bare === "false" ? false : bare;
}

// The tables of config.toml this needs: `[plugins."<id>"]` and
// `[hooks.state."<key>"]`, each with its plain `key = value` lines.
export function readTables(text) {
  const tables = new Map();
  let current = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const header = line.match(/^\[\s*(plugins|hooks\.state)\.(?:"([^"]+)"|'([^']+)')\s*\](?:\s*#.*)?$/);
    if (header) {
      current = {};
      tables.set(`${header[1]}:${header[2] ?? header[3]}`, current);
      continue;
    }
    if (line.startsWith("[")) {
      current = null;
      continue;
    }
    const pair = current && line.match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (!pair) continue;
    current[pair[1]] = tomlValue(pair[2].trim());
  }
  return tables;
}

const EVENT_KEYS = {
  PreToolUse: "pre_tool_use",
  PostToolUse: "post_tool_use",
  SessionStart: "session_start",
  UserPromptSubmit: "user_prompt_submit",
  Stop: "stop",
};

// One entry per hook in a version folder's hooks/codex-hooks.json, keyed the
// way Codex keys `[hooks.state]`.
function hookKeys(pluginId, versionDir) {
  const config = JSON.parse(readFileSync(join(versionDir, "hooks", "codex-hooks.json"), "utf8"));
  const keys = [];
  for (const [event, groups] of Object.entries(config.hooks ?? {})) {
    const eventKey = EVENT_KEYS[event] ?? event.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
    groups.forEach((group, g) =>
      (group.hooks ?? []).forEach((_, h) => keys.push({ event, key: `${pluginId}:hooks/codex-hooks.json:${eventKey}:${g}:${h}` })),
    );
  }
  return keys;
}

function list(dir) {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
}

// Returns potluck's hooks that Codex will not run until the user trusts them,
// [] when every one is trusted, or null when there is nothing to check.
export function check(env = process.env) {
  const home = codexHome(env);
  let tables;
  try {
    tables = readTables(readFileSync(join(home, "config.toml"), "utf8"));
  } catch {
    return null;
  }
  const off = [];
  let checked = false;
  // Codex runs one version folder; a leftover older folder must not raise an
  // alarm, so a hook counts as trusted when any folder's hash matches.
  for (const marketplace of list(join(home, "plugins", "cache"))) {
    const pluginId = `pstack@${marketplace}`;
    if (tables.get(`plugins:${pluginId}`)?.enabled !== true) continue;
    const hashes = new Set();
    const keys = new Map();
    for (const version of list(join(home, "plugins", "cache", marketplace, "pstack"))) {
      const versionDir = join(home, "plugins", "cache", marketplace, "pstack", version);
      try {
        for (const hook of hookKeys(pluginId, versionDir)) keys.set(hook.key, hook.event);
        hashes.add(contentHash(versionDir));
      } catch {
        continue;
      }
    }
    for (const [key, event] of keys) {
      const state = tables.get(`hooks.state:${key}`);
      if (state?.enabled === false) continue;
      checked = true;
      if (!state?.trusted_hash) off.push({ event, status: "untrusted" });
      else if (state.trusted_content_hash && !hashes.has(state.trusted_content_hash)) off.push({ event, status: "modified" });
    }
  }
  return checked ? off : null;
}

export function notice(off) {
  const events = [...new Set(off.map((hook) => hook.event))].join(" and ");
  return `potluck: Codex is not running potluck's hooks (${events}), because the plugin changed since you trusted them or they were never trusted. Until you trust them, the git guardrail, the gates lock, and pstack routing do not run in Codex. To turn them on, run \`codex\` in a terminal and choose "Trust all and continue"; it may ask once more on the next start.`;
}

function main() {
  const hookMode = process.argv.includes("--hook");
  if (hookMode && process.env.PSTACK_SESSION_HOOK === "off") return;
  let off;
  try {
    off = check();
  } catch {
    off = null;
  }
  if (hookMode) {
    if (!off?.length) return;
    const text = notice(off);
    process.stdout.write(
      `${JSON.stringify({
        systemMessage: text,
        hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `${text} Tell the user this once, in their language.` },
      })}\n`,
    );
    return;
  }
  if (off === null) console.log("potluck: no Codex copy of potluck to check.");
  else if (!off.length) console.log("potluck: Codex trusts potluck's hooks; they run.");
  else {
    console.log(notice(off));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
