# Fewer permission prompts

A potluck task runs many commands: its checks, local git, `gh` reads, and the same again in each subagent. Claude Code and Codex ask before each command they do not already trust, so a task can stop for you many times. Most of those prompts come from the harness, not from potluck. This page lists where they come from and the settings that remove most of them. Every setting here goes in your own files, so it applies to every project, and none of it is needed to use potluck.

## Where the prompts come from

| Source | What asks | What to do |
|---|---|---|
| Claude Code in `default` mode | every command and edit not on an allow list | use auto mode, and add potluck's allow rules |
| Claude Code in `auto` mode | an action its safety classifier blocks, after 3 blocks in a row or 20 in a session; a delete of a critical path | add potluck's allow rules, which run before the classifier |
| Codex with its default settings | every command that needs more than the sandbox gives, which includes each `git commit` and `git worktree add`, because the sandbox keeps `.git` read-only | turn on Codex's auto-review |
| potluck's own hook | a `gh` write to a repository you do not own, when your gates file sets `foreignRepos: "ask"`; a `gh` command whose published text holds one of your private terms ([the operator's gates](operator-gates.md#who-reads-it)) | these are yours to answer, and stay |
| Codex after a potluck update | Codex turns potluck's hooks off until you trust them again in `/hooks` | trust them again |

A body for a pull request or comment that potluck's privacy check cannot read (one built from a variable or a command) used to ask you too. The hook now blocks it and tells the agent to write the body in a form the check reads, so the agent retries without you.

## Claude Code

Auto mode is Claude Code's built-in starting mode in recent versions. If yours starts in another mode, set it in your user settings, `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json`:

```json
{ "permissions": { "defaultMode": "auto" } }
```

`auto` and `bypassPermissions` take effect only from your user settings or a command-line flag; a project's `.claude/settings.json` cannot set them.

Then add potluck's allow rules from a potluck checkout:

```sh
node tools/install-permissions.mjs --dry-run   # see what it adds
node tools/install-permissions.mjs
```

The rules are in [`tools/permissions/claude-allow.json`](../tools/permissions/claude-allow.json): git reads, local commits and worktrees, potluck's own checks (`bun test`, `generate.mjs`, `sync.mjs`, `privacy-check.mjs`, `gitleaks`, `zizmor`), and `gh` reads. None of them pushes, merges, deletes, or publishes anything. Two limits to know: `bun test` and potluck's check scripts run the repository's own code, and git's read commands accept options such as `--output` that write a file. Allow rules skip auto mode's classifier, so use them only in repositories you trust. The script only adds rules, keeps everything already in the file, and saves a copy of the old file next to it first.

### On a VM or container only: bypass mode

`bypassPermissions` asks for almost nothing, and has no safety classifier. Claude Code's documentation says to use it only in an isolated container or VM, where a mistake cannot reach your own machine. On such a machine:

```sh
node tools/install-permissions.mjs --bypass
```

potluck's git guardrail still blocks a git command that would lose work, and its hook still asks about your private terms. Claude Code still asks before deleting a critical path. It refuses to start this mode as root.

## Codex

Codex's auto-review sends a request that would ask you to a separate reviewer agent instead, which allows or denies it. It stops and asks you after 3 denials in a row. To turn it on, with network access in the sandbox:

```sh
node tools/install-permissions.mjs --codex --dry-run
node tools/install-permissions.mjs --codex
```

That adds the lines in [`tools/permissions/codex-config.toml`](../tools/permissions/codex-config.toml) to `${CODEX_HOME:-$HOME/.codex}/config.toml`. If the file already sets one of them, the script leaves it alone and prints the lines to set by hand.

On a VM or container only, `sandbox_mode = "danger-full-access"` with `approval_policy = "never"` runs with no sandbox and no prompts, like `codex --yolo`. The script does not set that.

After each potluck update, open `/hooks` in Codex and trust potluck's hooks again, or Codex runs without them.

## Sources

- [Claude Code permission modes](https://code.claude.com/docs/en/permission-modes) and [permission rules](https://code.claude.com/docs/en/permissions)
- [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference.md) and [auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review.md)
