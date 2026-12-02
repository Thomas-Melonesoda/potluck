// The Claude Code SessionStart check that tells the user when Codex has
// switched potluck's hooks off. Fixtures build a Codex home with a copy of the
// plugin and a config.toml; nothing here starts Codex.
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { check, contentHash, readTables } from "../plugins/pstack/hooks/codex-trust-check.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const script = join(repoRoot, "plugins/pstack/hooks/codex-trust-check.sh");
const homes = [];

afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

const HOOKS = {
  hooks: {
    SessionStart: [{ matcher: "startup", hooks: [{ type: "command", command: "x" }] }],
    PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "y" }] }],
  },
};

function plugin(dir, body = "one") {
  mkdirSync(join(dir, "hooks"), { recursive: true });
  mkdirSync(join(dir, "skills", "a"), { recursive: true });
  writeFileSync(join(dir, "hooks", "codex-hooks.json"), JSON.stringify(HOOKS));
  writeFileSync(join(dir, "skills", "a", "SKILL.md"), body);
}

// A Codex home whose potluck copy is trusted at `trustedBody`'s content.
function codexHome({ trustedBody = "one", body = "one", states, pluginEnabled = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), "codex-trust-"));
  homes.push(home);
  const reference = join(home, "reference");
  plugin(reference, trustedBody);
  const trusted = contentHash(reference);
  rmSync(reference, { recursive: true });
  plugin(join(home, "plugins", "cache", "potluck", "pstack", "1.0.0"), body);
  const entry = (key, extra = "") =>
    `[hooks.state."pstack@potluck:hooks/codex-hooks.json:${key}:0:0"]\ntrusted_hash = "sha256:aa"\ntrusted_content_hash = "${trusted}"\n${extra}`;
  const tables = states ?? [entry("session_start"), entry("pre_tool_use")];
  writeFileSync(
    join(home, "config.toml"),
    [`model = "m"`, `[plugins."pstack@potluck"]`, `enabled = ${pluginEnabled}`, `[hooks.state]`, ...tables].join("\n") + "\n",
  );
  return { home, trusted, entry };
}

describe("contentHash", () => {
  test("gives the pinned hash for a fixed tree", () => {
    const home = mkdtempSync(join(tmpdir(), "codex-hash-"));
    homes.push(home);
    plugin(home, "one");
    // Pinned from this implementation after it matched `codex app-server`'s
    // hooks/list currentHash on a real install (2026-12-01, Codex CLI
    // 0.169.0-alpha.11.1), so a change to the walk or the framing fails here.
    expect(contentHash(home)).toBe("sha256:66437eb8205f3f9e1544b7af2ccce2b3eb2cb59969b1db6b4dfee8956112399b");
  });

  test("changes when any file's bytes change and ignores Python bytecode", () => {
    const home = mkdtempSync(join(tmpdir(), "codex-hash-"));
    homes.push(home);
    plugin(home, "one");
    const before = contentHash(home);
    writeFileSync(join(home, "x.pyc"), "bytecode");
    expect(contentHash(home)).toBe(before);
    writeFileSync(join(home, "skills", "a", "SKILL.md"), "two");
    expect(contentHash(home)).not.toBe(before);
  });
});

describe("readTables", () => {
  test("reads plugin and hook-state tables and ignores the rest", () => {
    const tables = readTables('a = 1\n[plugins."p@m"]\nenabled = true\n[hooks.state."k"]\ntrusted_hash = "sha256:x"\nenabled = false\n[other]\nz = 2\n');
    expect(tables.get("plugins:p@m")).toEqual({ enabled: true });
    expect(tables.get("hooks.state:k")).toEqual({ trusted_hash: "sha256:x", enabled: false });
    expect(tables.size).toBe(2);
  });

  test("reads literal strings, inline comments, and spaced headers as TOML does", () => {
    const tables = readTables("[ plugins.'p@m' ] # note\nenabled = true # on\n[hooks.state.\"k\"]\ntrusted_content_hash = 'sha256:x' # set\n");
    expect(tables.get("plugins:p@m")).toEqual({ enabled: true });
    expect(tables.get("hooks.state:k")).toEqual({ trusted_content_hash: "sha256:x" });
  });
});

describe("check", () => {
  test("does not raise an alarm for a leftover older version folder", () => {
    const { home } = codexHome();
    plugin(join(home, "plugins", "cache", "potluck", "pstack", "0.9.0"), "old");
    expect(check({ CODEX_HOME: home })).toEqual([]);
  });

  test("is empty when every hook is trusted at the current contents", () => {
    const { home } = codexHome();
    expect(check({ CODEX_HOME: home })).toEqual([]);
  });

  test("reports each hook as modified after the plugin's contents change", () => {
    const { home } = codexHome({ body: "updated" });
    expect(check({ CODEX_HOME: home })).toEqual([
      { event: "SessionStart", status: "modified" },
      { event: "PreToolUse", status: "modified" },
    ]);
  });

  test("reports a hook with no stored approval as untrusted", () => {
    const { home } = codexHome({ states: [] });
    expect(check({ CODEX_HOME: home })).toEqual([
      { event: "SessionStart", status: "untrusted" },
      { event: "PreToolUse", status: "untrusted" },
    ]);
  });

  test("skips a hook the user turned off and an approval in the older format", () => {
    const off = '[hooks.state."pstack@potluck:hooks/codex-hooks.json:session_start:0:0"]\nenabled = false\n';
    const legacy = '[hooks.state."pstack@potluck:hooks/codex-hooks.json:pre_tool_use:0:0"]\ntrusted_hash = "sha256:aa"\n';
    const { home } = codexHome({ body: "updated", states: [off, legacy] });
    expect(check({ CODEX_HOME: home })).toEqual([]);
  });

  test("has nothing to check when potluck is turned off in Codex or Codex is absent", () => {
    expect(check({ CODEX_HOME: codexHome({ body: "updated", pluginEnabled: false }).home })).toBeNull();
    const empty = mkdtempSync(join(tmpdir(), "codex-none-"));
    homes.push(empty);
    expect(check({ CODEX_HOME: empty })).toBeNull();
  });
});

describe("the SessionStart hook", () => {
  const run = (env) => spawnSync("sh", [script], { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" });

  test("prints a message for the user and context for the model when hooks are off", () => {
    const { home } = codexHome({ body: "updated" });
    const result = run({ CODEX_HOME: home });
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.systemMessage).toContain("run `codex` in a terminal");
    expect(output.hookSpecificOutput.hookEventName).toBe("SessionStart");
    expect(output.hookSpecificOutput.additionalContext).toContain("Trust all and continue");
  });

  test("is silent when the hooks are trusted, when Codex is absent, and when PSTACK_SESSION_HOOK=off", () => {
    expect(run({ CODEX_HOME: codexHome().home }).stdout).toBe("");
    const empty = mkdtempSync(join(tmpdir(), "codex-none-"));
    homes.push(empty);
    expect(run({ CODEX_HOME: empty }).stdout).toBe("");
    expect(run({ CODEX_HOME: codexHome({ body: "updated" }).home, PSTACK_SESSION_HOOK: "off" }).stdout).toBe("");
  });
});
