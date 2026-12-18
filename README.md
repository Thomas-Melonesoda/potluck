# potluck

**English** | [中文](README.zh-CN.md)

potluck is a plugin for AI coding agents (Claude Code, Codex, and others). You tell it what you want built or fixed, and it plans the work, writes the code, tests it, has a second agent check it, and merges it once every check passes. It is meant for people who do not read code or design architecture, such as product managers and designers, so the checks do the job a human reviewer would.

In one line: potluck is Lauren Tan's pstack with extra safety rails, so you can leave the agent working and trust what it merges without reading the code yourself.

## Where it comes from

potluck is a "potluck" of four open-source projects:

| Source | What potluck takes from it |
| --- | --- |
| Lauren Tan's [pstack](https://github.com/cursor/plugins/tree/main/pstack) | The core: `poteto-mode`, its playbooks, principles, and verification. Where pstack has a way of doing something, potluck uses it. |
| Michael Denyer's [pstack-claude](https://github.com/michael-denyer/pstack-claude) | The base this repository forks: pstack translated for Claude Code, Codex, Pi, GitHub Copilot, Muse, and other harnesses, plus its sync tooling. |
| Matt Pocock's [skills](https://github.com/mattpocock/skills) | `prototype`, `wizard`, and `domain-modeling` (glossary and decision-record formats), synced from upstream, and the question method behind potluck's `grill`. |
| Addy Osmani's [agent-skills](https://github.com/addyosmani/agent-skills) | `constraint-driven-development` (`CONSTRAINTS.md` and the always-on quality floor), synced from upstream, and the idea behind potluck's layered skill evals. |

## How potluck differs from Lauren's pstack

Lauren's pstack is the brain: how the agent plans, delegates, and proves its work. potluck keeps all of that and changes what happens around it. In plain terms:

1. **Merging is guarded more tightly.** In Lauren's design the agent already merges its own PRs one at a time, after an agent that did not write the code verifies them. potluck adds rails: the verdict is recorded on the exact commit that was checked, the merge is pinned to that commit and never left to auto-merge, and CI must be green. A PR that still fails after two rounds of fixes becomes a draft instead of being forced through. Changing an existing test's assertion fails CI until the lead agent signs off in a PR comment. A repository with no CI can be set to wait for you to merge.
2. **A quality floor runs on every PR** (from Addy Osmani). CI looks for skipped tests, deleted assertions, and new "ignore this error" markers. The check runs the copy on the branch the PR merges into (normally `main`), so a PR cannot edit its own gate, and it reports only file and line, so a secret on that line never lands in a log.
3. **Evidence is stricter** (from Michael Denyer). A report quotes the decisive lines of the failing and passing output and trusts the real exit status, not truncated output. A new test must fail for the reason it was written to catch, not just fail. Small, well-understood fixes can skip the full design step.
4. **Several agents can work at once.** Each code-writing agent gets its own copy of the code (a git worktree). Running agents are stopped before a commit. Cleaning up a copy backs it up first and keeps it in a trash folder for 30 days.
5. **Pausing and picking up work.** Saving progress writes a fixed-format checkpoint that the next session reads first (from Michael). Chinese phrases such as 交接 and 存一下进度 work too, and "save progress" without "stop" saves and keeps going.
6. **Features potluck adds:** `grill` asks what you want before a new project starts; state diagrams are attached when a change moves between states (if the drawing tool is installed); a progress overview appears at the end of each stage; [operator gates](docs/operator-gates.md) are a settings file only you can change, to make some things stricter than the default; a privacy check stops commits that hold a home folder path or an email address, and asks before publishing PR or issue text that holds one of your private terms; and the docs come in Chinese as well.
7. **Skills from other authors:** `domain-modeling`, `prototype`, and `wizard` from Matt Pocock (superseded decision records are kept and marked, where Matt deletes them), and `constraint-driven-development` from Addy Osmani.
8. **It runs outside Cursor.** Lauren wrote pstack for Cursor. potluck uses Michael's port, so tool names and scripts fit Claude Code, Codex, Pi, and the other harnesses below. The review and cleanup skills follow Michael's rules. A routing reminder loads at the start of each session (you can turn it off), and the model loads the principle skills itself instead of waiting for you to invoke them.
9. **Removed:** Cursor-only pieces: `make-bot-ui`, Cursor's automations, and the Cursor team-kit skills built on Cursor's own tools, such as `control-ui` and `run-smoke-tests`. A driver skill made for each project takes their place.

Every difference, file by file, with its reason and date, is declared in [`tools/forks.json`](tools/forks.json) and listed in [decisions](docs/decisions.md).

> **Status: under construction.** This repository builds on Michael Denyer's pstack-claude v0.9.146. The plugin still installs under its internal ID `pstack`, and skills keep their upstream names (such as `poteto-mode`) to keep syncing cheap. Stage 3's policy changes, stage 4's borrowed skills, and most of stage 6 are in: see the [roadmap](docs/roadmap.md).

Tell `poteto-mode` your goal and it will invoke the correct workflow for the task. It keeps your code concise, simple and verified.

For concurrency bugs and invariants that tests cannot reach, `/create-formal-verification-skill` picks the riskiest property in your code, verifies it with a tool that fits, and leaves a project skill the next agent reruns. The separate [agent-formal-verify](https://github.com/michael-denyer/agent-formal-verify) plugin goes deeper on the method, with guided TLA+ model checking, Lean proofs, and Kani for Rust.

## Built for Claude Code

This port translates upstream's Cursor skills for Claude Code before installation. [Upstream's Claude Code install](https://github.com/cursor/plugins/tree/aa9d1df/harness/pstack/claude-code) asks agents to translate Cursor names at runtime, using extra tokens and relying on them to apply the mapping correctly. This port also adds a SessionStart hook that routes tasks to `poteto-mode`.

## Install

<details>
<summary><strong>Claude Code</strong></summary>

Run in Claude Code 2.1.292 or later:

```text
/plugin marketplace add Thomas-Melonesoda/potluck
/plugin install pstack@potluck
```

Claude Code leaves auto-update off for third-party marketplaces, so pstack stays on the version you installed. To turn it on, run `/plugin`, open the **Marketplaces** tab, select `potluck`, and choose **Enable auto-update**. To update once by hand, run `claude plugin update pstack@potluck`.

</details>

<a id="codex"></a>
<details>
<summary><strong>Codex</strong></summary>

Run in your terminal:

```shell
codex plugin marketplace add Thomas-Melonesoda/potluck
codex plugin add pstack@potluck
```

Invoke a skill by typing `$` and its name, such as `$poteto-mode` or `$babysit`, then choosing its entry, which inserts `$pstack:<name>`. `/skills` lists every skill.

Then trust potluck's two hooks: run `codex` in a terminal and choose "Trust all and continue" when it says hooks need review. Codex ties that trust to the plugin's contents, so it asks again after any update, even one under the same version; on 2026-11-27 that happened after Codex picked up new content from `main` without a reinstall. Until you trust them again the hooks do not run, and Codex shows only `hook: SessionStart Failed` or `hook: PreToolUse Failed`. The prompt can come back once more on the next start, for the hook it did not take the first time. `codex debug app-server send-message-v2 "hi"` prints the reason, `plugin contents changed; hook approval required`. In the `codex` command line the prompt appears at start, and `/hooks` lists the hooks. If you also use Claude Code with potluck, it tells you at the start of each new session when Codex is not running potluck's hooks, so you know to run `codex` and trust them; `node hooks/codex-trust-check.mjs` in the plugin folder prints the same check. It reads only Codex's `config.toml` and its copy of the plugin, compares the stored approval with the plugin's current content hash computed as Codex computes it, and never changes Codex's trust.

</details>

<details>
<summary><strong>Pi</strong></summary>

Run in your terminal, with Pi 1.5.1 or later:

```shell
pi install git:github.com/Thomas-Melonesoda/potluck
```

The package loads the skills and the pstack Pi extension, which adds the subagent, question, and wake-up tools the skills use, plus `/loop` and the routing instruction. Invoke a skill with `/skill:<name>`.

</details>

<details>
<summary><strong>GitHub Copilot</strong></summary>

Run in your terminal:

```shell
copilot plugin marketplace add Thomas-Melonesoda/potluck
copilot plugin install pstack@potluck
```

This installs pstack for the Copilot CLI and the GitHub Copilot app, which share `~/.copilot`. Start a new session afterwards. Copilot ships no default pstack models, so the first skill that needs one runs `setup-pstack` to pick from the models your account lists, and later sessions reuse that choice.

The Copilot build is tested on Copilot CLI 1.0.87 through 1.0.92. On those versions the routing hook's context reaches the session alongside other plugins' session-start context. If a later version keeps only one plugin's context, `setup-pstack` offers a [standing instruction](plugins/pstack/skills/setup-pstack/copilot.md#wire-it-in) for `~/.copilot/copilot-instructions.md` instead. On 1.0.92, once the CLI caches its computer-use experiment assignment, `copilot -p` sessions list no plugin skills and a `skill` call returns "Skill not found". Interactive sessions, the hooks, and the agents are unaffected.

</details>

<details>
<summary><strong>Muse</strong></summary>

Run in your terminal:

```shell
git clone https://github.com/Thomas-Melonesoda/potluck
cd potluck
muse plugins install ./plugins/pstack
muse plugins approve pstack
```

The first command installs the native Muse plugin bundle. The second approves its `SessionStart` hook and agent definitions, which Muse runs only after approval. Start a new session afterwards. Invoke a skill with `/<name>` (for example `/poteto-mode`), which Muse lists for each user-invocable skill.

</details>

<details>
<summary><strong>OMP</strong></summary>

Run in your terminal:

```shell
omp plugin marketplace add Thomas-Melonesoda/potluck
omp plugin install --scope user pstack@potluck
```

Restart OMP after installing, disabling, or uninstalling pstack. OMP 18.16.0 shares one plugin cache across scopes, so an upgrade or removal can affect other installations; inspect their source and scope before changing them. See [OMP issue 16827](https://github.com/can1357/oh-my-pi/issues/16827).

</details>

<details>
<summary><strong>Kimi Code CLI</strong></summary>

After a release containing `kimi.plugin.json` is published, close other Kimi sessions and install it in a fresh Kimi Code CLI session:

```text
/plugins install https://github.com/Thomas-Melonesoda/potluck
/reload
```

To test an unreleased checkout, use `/plugins install /absolute/path/to/potluck` instead, followed by `/reload`; Kimi copies the whole checkout, including Git metadata and local files, so use a clean, reviewed copy. To update, close other Kimi sessions, reinstall from the same source in a fresh session, and run `/reload`. Invoke a skill as `/skill:pstack:poteto-mode`; see the [Kimi mapping](plugins/pstack/skills/poteto-mode/references/kimi-tools.md) for tool guidance.

</details>

<details>
<summary><strong>Grok Build</strong></summary>

```shell
git clone https://github.com/Thomas-Melonesoda/potluck
cd potluck
grok plugin install "$PWD/plugins/pstack" --trust
grok plugin enable pstack
```

Start a new session and use `/poteto-mode` to load the skill explicitly. To update a local install, quit Grok sessions, inspect `grok plugin details pstack` and back up any edits in the installed copy, pull the checkout, run `grok plugin uninstall pstack --keep-data`, and repeat the last two commands. If pstack was disabled, disable it again before restarting. `grok plugin update` does not refresh a local install.

</details>

<details>
<summary><strong>MiniMax Code</strong></summary>

For a first install, check that `${MINIMAX_DATA_DIR:-$HOME/.minimax}/plugins/pstack` does not already exist. Then run in your terminal:

```shell
git clone https://github.com/Thomas-Melonesoda/potluck
cd potluck
mkdir -p "${MINIMAX_DATA_DIR:-$HOME/.minimax}/plugins"
cp -R plugins/pstack "${MINIMAX_DATA_DIR:-$HOME/.minimax}/plugins/pstack"
```

MiniMax Code loads each directory under `plugins/` in its data directory as a local plugin, and reads pstack through its Claude Code reader with the skills, agents, and routing hook. `mcode plugin list` shows it as `pstack@local`. To update, record its enabled state, quit every `mcode` process, and move `plugins/pstack` to an unused path outside `plugins/`. Run `git pull` and the `cp` line again. Check `mcode plugin list` and restore the previous enabled state if needed.

</details>

<details>
<summary><strong>OpenCode 2</strong></summary>

Clone the repository, then add the absolute path to `plugins/pstack/opencode` to the existing `plugins` array in `~/.config/opencode/opencode.jsonc`. On Windows, use a path such as `C:/Users/name/potluck/plugins/pstack/opencode`. Restart OpenCode after checkout updates.

Alternatively, install, check, or update the native Git package:

```bash
opencode plugin add 'github:Thomas-Melonesoda/potluck#main'
opencode plugin check 'github:Thomas-Melonesoda/potluck#main'
opencode plugin update 'github:Thomas-Melonesoda/potluck#main'
```

A commit-pinned reference does not advance. If a check immediately after installation reports no package plugins, wait for the server to load it and check again.

If you previously installed pstack skills into `~/.agents/skills`, inspect the links and remove only those pointing to your pstack checkout before using the plugin.

The plugin registers `pstack-` skill IDs and adds routing in root sessions. If routing is missing, run `opencode api get /api/skill` and check that each `pstack-` path belongs to this plugin. Resolve any conflicting skill before manually invoking that ID. Use `session hook: off` in the OpenCode model sheet to disable routing. To remove the plugin, remove its configured path and restart the service, or use `opencode plugin remove` with the exact Git specifier. OpenCode 1 is unsupported. See the [OpenCode mapping](plugins/pstack/skills/poteto-mode/references/opencode-tools.md).

</details>

<details>
<summary><strong>Antigravity (agy)</strong></summary>

Run in your terminal:

```shell
git clone https://github.com/Thomas-Melonesoda/potluck
cd potluck
agy plugin install ./plugins/pstack
```

This installs the native Antigravity plugin bundle (`skills`, `agents`, and `SessionStart` routing hook) into `~/.gemini/config/plugins/pstack`.

</details>

<a id="deepseek-harness"></a>
<details>
<summary><strong>DeepSeek Harness (skills-only)</strong></summary>

Use the [shared skills installation](#other-harnesses) below to link each pstack skill directory into `~/.agents/skills/`, which DSH discovers by default. Ask for `poteto-mode` by name and use the [DSH mapping](plugins/pstack/skills/poteto-mode/references/dsh-tools.md), regardless of the model provider. This skills-only installation adds no native DSH bundle, Pi extension, routing hook, or role sheet.

</details>

<a id="other-harnesses"></a>
<details>
<summary><strong>Other harnesses</strong></summary>

Gemini CLI, Prime Agent, DeepSeek Harness skills-only installs, and skills-only Codex installs read skills from `~/.agents/skills/`. Run in your terminal:

```shell
git clone https://github.com/Thomas-Melonesoda/potluck
cd potluck
mkdir -p ~/.agents/skills
for s in plugins/pstack/skills/*/; do
  target=~/.agents/skills/"$(basename "$s")"
  test -e "$target" || test -L "$target" || ln -s "$(pwd)/$s" "$target"
done
```

To update, run `git pull` in the clone, then run the `for` loop again to link skills added since the last run. These installs have no routing hook, so ask for `poteto-mode` by name or add a standing instruction to the harness's instruction file. See [shared installation](docs/reference.md#shared-skills-installation) for per-harness notes and uninstalling.

</details>

### Configure

pstack provides automatic routing on Claude Code, Codex, GitHub Copilot, Muse, MiniMax Code, Antigravity, Pi, Kimi Code CLI, OMP, and OpenCode 2. The runtimes deliver the instruction at different points: Kimi adds it while the plugin is enabled, OMP adds it before each main-agent turn, and OpenCode adds it at each model step in root sessions. Grok Build exposes a routing hint through a skill description; the model may not follow it. Codex requires hook trust through `/hooks`, and Muse requires `muse plugins approve pstack`. Other harnesses have no automatic routing.

Run `setup-pstack` to turn automatic routing on or off, change model defaults, or set a reasoning effort per role (`arena runners: opus @xhigh, fable @max`). On OMP, the session hook setting applies globally across profiles; on Kimi, enable or disable the plugin to control routing. See the [routing reference](docs/reference.md#automatic-routing).

To stop Claude Code and Codex from asking before each command potluck runs, see [fewer permission prompts](docs/permissions.md).

## Git guardrail

On Claude Code, and on Codex once you trust the hook in `/hooks`, potluck checks each shell command the agent runs before it runs. In a repository with uncommitted changes, untracked files, or commits nothing else holds, it blocks the git commands that would lose them: `reset --hard`, `clean -f`, a `checkout`, `switch`, or `restore` that discards changes, a force push without `--force-with-lease`, and deleting a branch whose commits exist nowhere else. The message tells the agent how to save the work first, so it carries on without you. Two push rules hold even in a clean repository, because others build on shared branches: no force push to the default branch (the remote's default, `main`, or `master`), with a lease or without, and no deleting a remote branch (`git push origin :<branch>`, `--delete`, `--prune`, `--mirror`). A plain push, and a push with a lease to any other branch, pass. The check needs `node` on your PATH; without it, commands run as before. A command also runs when a check crashes, cannot parse what the harness sends it, or runs past the hook's time limit, except that the gates lock below blocks a failed check on a command that names a gates file. Only the shell tool and the file-editing tools pass through these hooks: a command run another way, such as through a terminal panel tool, is not checked.

It also blocks any shell command that names `gates.json` or `.potluck`, since only you change [the operator's gates](docs/operator-gates.md#only-the-user-changes-a-gates-file). The one exemption is reading potluck's own folders there, `~/.potluck/decisions`, `trash`, and `backup`, and appending to the decision log.

On a machine with the private privacy rules file, it also asks before a `gh` command publishes pull request or issue text that holds a private term; see [who reads it](docs/operator-gates.md#who-reads-it).

A hook reads the command line, so a script file, or a name or command assembled at run time, gets past it. Codex cannot pause a command to ask you, so a check that asks on Claude Code blocks there and leaves the command for you to run, and the Codex hooks were run live on 2026-11-27 (Codex CLI 0.169). Other harnesses have no such hook. The gaps that stay open are in [known gaps](docs/operator-gates.md#known-gaps).

## Getting started

```text
Use poteto-mode to fix the search filter resetting when I change pages.
```

For a bug, it reproduces the failure, uses `how` and `why` to investigate, delegates the fix, then reruns the failing case. If the fix crosses a function boundary, it brings in `architect` before implementation. You receive the fix and the failing and passing evidence.

A localized bug with a demonstrated cause can use the [focused-fix exception](plugins/pstack/skills/poteto-mode/playbooks/bug-fix.md#focused-fix-exception). One delegate investigates and implements the correction when it preserves existing interfaces and state semantics and has a focused regression check. Reproduction, verification, and required independent review still apply; a small patch alone does not qualify.

[Other playbooks](plugins/pstack/skills/poteto-mode/SKILL.md#playbooks) cover planning, features, refactoring, performance issues, investigations, prototypes, PR maintenance, shipping, and longer projects.

![poteto-mode on Claude Code, Codex, and Pi turns a request into verified work. Choose a playbook, plan and delegate with architect, arena, or swarm, then review and verify with interrogate, tests, and measurements. Project playbooks customize the workflow, and setup-pstack configures the model and reasoning effort per role. Supporting skills include how, why, and unslop.](assets/pstack-overview.png)

## Details

- [Lauren Tan's pstack guide](docs/guide/README.md) ([中文](docs/guide-zh-CN/README.md)): what each skill and playbook is for, with recipes
- [Project documents](docs/project-docs.md) ([中文](docs/project-docs.zh-CN.md)): which documents a project keeps when agents do the work, who writes each, and what is generated
- [Skills and slash commands](docs/reference.md#slash-commands)
- [Runtime setup](docs/reference.md#runtime-support)
- [Models and dependencies](docs/reference.md#configuration-and-dependencies)
- [Maintenance and port scope](docs/reference.md#maintenance)

## Data handling

pstack has no server or telemetry. Anything its skills ask your agent to read, including session transcripts, goes to your model provider. Scripts run locally, and PR tools use your GitHub CLI login.

This port has no automatic agent-diary reporting or diary opt-in setting. For a local decision trail, ask for [`show-me-your-work`](plugins/pstack/skills/show-me-your-work/SKILL.md). Longer or unattended workflows also invoke it. The trail stays uncommitted by default. If the trail is committed and pushed to a shared PR, anyone with access to the PR can read it.

To share feedback, submit a short, manually reviewed report through [GitHub issues](https://github.com/Thomas-Melonesoda/potluck/issues). Include the pstack version, runtime, relevant workflow, and observed result. Remove credentials, customer data, private repository links, and sensitive log or configuration values before posting; share a summary instead of raw transcripts.

## Contributing

Thanks for helping make potluck better. Bug reports, documentation fixes, and runtime improvements are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks and where your change belongs. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

Fixes that belong upstream are better sent upstream: harness and port issues to [pstack-claude](https://github.com/michael-denyer/pstack-claude), skill content issues to [cursor/plugins](https://github.com/cursor/plugins).

## Credits

potluck exists because of the work of Lauren Tan (pstack and poteto-mode), Michael Denyer (the multi-harness port and its sync tooling), Matt Pocock, and Addy Osmani. Thank you.

## License

potluck is [MIT-licensed](LICENSE). Original pstack © 2026 Lauren Tan; the pstack-claude port's modifications and additions © 2026 Michael Denyer; potluck's modifications and additions © 2026 Thomas-Melonesoda; imported cursor-team-kit and thermos skills © 2026 Cursor. See [LICENSE-cursor-team-kit](LICENSE-cursor-team-kit), [LICENSE-thermos](LICENSE-thermos), and [NOTICE.md](NOTICE.md).
