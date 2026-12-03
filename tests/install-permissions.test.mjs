// tools/install-permissions.mjs adds potluck's recommended permission settings
// to the user's own Claude Code and Codex files. It only adds, keeps what is
// there, backs up a file before changing it, and leaves a file it cannot merge
// safely alone. The rules themselves stay narrow: none lets an agent run any
// program, push, merge, delete, or write to GitHub without the harness's check.
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { recommended } from "../tools/install-permissions.mjs";

const script = join(import.meta.dir, "../tools/install-permissions.mjs");
const dirs = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), "potluck-permissions-"));
  dirs.push(dir);
  return dir;
}

const run = (args, env = {}) => spawnSync("node", [script, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
const backups = (dir) => readdirSync(dir).filter((name) => name.includes(".bak-"));

describe("the recommended Claude Code rules", () => {
  const rules = recommended();

  test("are narrow Bash rules, each written once", () => {
    expect(rules.length).toBeGreaterThan(0);
    expect(new Set(rules).size).toBe(rules.length);
    for (const rule of rules) expect(rule).toMatch(/^Bash\([a-z][^()]*\)$/);
    // git fetch --upload-pack runs any command, so fetch is allowed only in exact forms.
    expect(rules.filter((rule) => rule.startsWith("Bash(git fetch"))).toEqual(["Bash(git fetch)", "Bash(git fetch origin)"]);
  });

  // A rule that starts with one of these could run any program, publish, push,
  // merge, or lose work without the harness's own check.
  test.each([
    "Bash(*", "Bash(git *", "Bash(gh *", "Bash(gh api", "Bash(node *", "Bash(bun *", "Bash(bun run", "Bash(bunx", "Bash(npx", "Bash(uvx *",
    "Bash(python", "Bash(sh ", "Bash(bash", "Bash(eval", "Bash(rm", "Bash(curl", "Bash(wget",
    "Bash(git push", "Bash(git fetch *", "Bash(git fetch origin *", "Bash(git pull", "Bash(git reset", "Bash(git clean", "Bash(git checkout", "Bash(git restore", "Bash(git rebase", "Bash(git branch -d", "Bash(git branch -D", "Bash(git branch -m", "Bash(git branch -f", "Bash(git branch *",
    "Bash(git remote add", "Bash(git worktree remove", "Bash(git stash",
    "Bash(gh pr merge", "Bash(gh pr create", "Bash(gh pr comment", "Bash(gh pr review", "Bash(gh pr close", "Bash(gh issue create", "Bash(gh issue comment", "Bash(gh release",
  ])("none starts with %s", (prefix) => {
    expect(rules.filter((rule) => rule.startsWith(prefix))).toEqual([]);
  });
});

describe("Claude Code settings", () => {
  test("a missing file is created with the rules", () => {
    const dir = scratch();
    const file = join(dir, "sub", "settings.json");
    const r = run(["--settings", file]);
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(file, "utf8")).permissions.allow).toEqual(recommended());
  });

  test("CLAUDE_CONFIG_DIR names the default file", () => {
    const dir = scratch();
    expect(run([], { CLAUDE_CONFIG_DIR: dir }).status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")).permissions.allow).toEqual(recommended());
  });

  test("keeps every key and rule already there, backs up, and runs twice without change", () => {
    const dir = scratch();
    const file = join(dir, "settings.json");
    const before = { model: "opus", permissions: { defaultMode: "auto", allow: ["Bash(make *)", recommended()[0]], deny: ["Read(./.env)"] }, hooks: { Stop: [] } };
    writeFileSync(file, JSON.stringify(before));
    expect(run(["--settings", file]).status).toBe(0);
    const after = JSON.parse(readFileSync(file, "utf8"));
    expect(after.model).toBe("opus");
    expect(after.hooks).toEqual({ Stop: [] });
    expect(after.permissions.defaultMode).toBe("auto");
    expect(after.permissions.deny).toEqual(["Read(./.env)"]);
    expect(after.permissions.allow).toEqual(["Bash(make *)", ...recommended()]);
    expect(backups(dir).length).toBe(1);
    expect(JSON.parse(readFileSync(join(dir, backups(dir)[0]), "utf8"))).toEqual(before);
    const text = readFileSync(file, "utf8");
    const again = run(["--settings", file]);
    expect([again.status, readFileSync(file, "utf8"), backups(dir).length]).toEqual([0, text, 1]);
    expect(again.stdout).toContain("Nothing changed");
  });

  test("--bypass sets defaultMode, and only then", () => {
    const dir = scratch();
    const file = join(dir, "settings.json");
    writeFileSync(file, JSON.stringify({ permissions: { defaultMode: "auto" } }));
    expect(run(["--settings", file, "--bypass"]).status).toBe(0);
    expect(JSON.parse(readFileSync(file, "utf8")).permissions.defaultMode).toBe("bypassPermissions");
  });

  test("--dry-run writes nothing", () => {
    const dir = scratch();
    const file = join(dir, "settings.json");
    const r = run(["--settings", file, "--dry-run", "--bypass"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("would add");
    expect(existsSync(file)).toBe(false);
  });

  test.each(["{ not json", "[1, 2]", "null", '{"permissions":"str"}', '{"permissions":{"allow":"x"}}', '{"permissions":[]}'])("leaves %s as it is", (text) => {
    const dir = scratch();
    const file = join(dir, "settings.json");
    writeFileSync(file, text);
    const r = run(["--settings", file]);
    expect([r.status, readFileSync(file, "utf8"), backups(dir)]).toEqual([1, text, []]);
  });

  test("an unknown flag is a usage error", () => {
    expect(run(["--yes"]).status).toBe(2);
  });
});

describe("Codex config", () => {
  const wanted = ['sandbox_mode = "workspace-write"', 'approval_policy = "on-request"', 'approvals_reviewer = "auto_review"', "[sandbox_workspace_write]", "network_access = true"];

  test("a missing file is created with the settings", () => {
    const dir = scratch();
    expect(run(["--codex"], { CODEX_HOME: dir }).status).toBe(0);
    const text = readFileSync(join(dir, "config.toml"), "utf8");
    for (const line of wanted) expect(text).toContain(line);
  });

  // TOML puts a key after a [table] header inside that table, so the
  // top-level keys must land above the file's first table.
  test("top-level keys land above existing tables, which are kept", () => {
    const dir = scratch();
    const file = join(dir, "config.toml");
    const before = 'model = "gpt-5"\n\n[mcp_servers.docs]\ncommand = "docs"\n';
    writeFileSync(file, before);
    expect(run(["--codex", "--codex-config", file]).status).toBe(0);
    const text = readFileSync(file, "utf8");
    const firstTable = text.indexOf("[mcp_servers.docs]");
    for (const line of wanted.slice(0, 3)) expect(text.indexOf(line)).toBeLessThan(firstTable);
    expect(text).toContain(before.trim());
    expect(text.indexOf("[sandbox_workspace_write]")).toBeGreaterThan(firstTable);
    expect(backups(dir).length).toBe(1);
    const again = run(["--codex", "--codex-config", file]);
    expect([again.status, readFileSync(file, "utf8")]).toEqual([0, text]);
  });

  test.each([
    'approval_policy = "never"\n',
    'sandbox_mode = "read-only"\n',
    "[sandbox_workspace_write]\nwritable_roots = []\n",
    "sandbox_workspace_write.network_access = false\n",
    "sandbox_workspace_write = { network_access = false }\n",
    "[ sandbox_workspace_write ]\nnetwork_access = false\n",
    'default_permissions = ":workspace"\n',
  ])("leaves a file that already sets %s as it is, printing the lines", (before) => {
    const dir = scratch();
    const file = join(dir, "config.toml");
    writeFileSync(file, before);
    const r = run(["--codex", "--codex-config", file]);
    expect([r.status, readFileSync(file, "utf8"), backups(dir)]).toEqual([1, before, []]);
    expect(r.stderr).toContain("approvals_reviewer");
  });
});
