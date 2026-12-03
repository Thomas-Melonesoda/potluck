# 少一点权限询问

[English](permissions.md)

potluck 做一个任务要跑很多命令：各种检查、本地 git、`gh` 读取，每个子 agent 还要再跑一遍。Claude Code 和 Codex 遇到没信任过的命令就会问你，所以一个任务会停下来问很多次。这些询问大多来自 Claude Code 和 Codex 本身，不是 potluck。下面的设置都写在你自己的文件里，对所有项目生效；不设也能正常用 potluck。

## 询问从哪来

| 来源 | 什么时候问 | 怎么办 |
|---|---|---|
| Claude Code 的 `default` 模式 | 不在允许列表里的命令和编辑 | 用 auto 模式，加 potluck 的允许列表 |
| Claude Code 的 `auto` 模式 | 安全检查连续拦 3 次或一共拦 20 次后；删除重要路径 | 加 potluck 的允许列表，它在安全检查之前生效 |
| Codex 默认设置 | 超出沙盒的命令都问，包括每次 `git commit` 和 `git worktree add`，因为沙盒里 `.git` 是只读的 | 打开 Codex 的自动审核 |
| potluck 自己的 hook | gates 文件设了 `foreignRepos: "ask"` 时写别人的仓库；发出去的文字里有你的私密词 | 这些该由你决定，保留 |
| potluck 更新后的 Codex | Codex 会关掉 potluck 的 hook，要你在 `/hooks` 里重新信任 | 重新信任 |

以前 PR 或评论的正文如果是用变量拼出来的，隐私检查读不到，也会问你。现在 hook 直接拦下，告诉 agent 换一种检查读得到的写法，agent 自己重试，不再问你。

## Claude Code

新版 Claude Code 默认就是 auto 模式。如果你的不是，在你自己的设置 `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json` 里写：

```json
{ "permissions": { "defaultMode": "auto" } }
```

`auto` 和 `bypassPermissions` 只有写在你自己的设置里或用命令行参数才生效，写在项目的 `.claude/settings.json` 里没用。

然后在 potluck 目录里加允许列表：

```sh
node tools/install-permissions.mjs --dry-run   # 先看会加什么
node tools/install-permissions.mjs
```

规则在 [`tools/permissions/claude-allow.json`](../tools/permissions/claude-allow.json)：git 读取、本地提交和 worktree、potluck 自己的检查、`gh` 读取。没有一条会推送、合并、删除或发布东西。但要知道两点：`bun test` 和 potluck 的检查脚本会运行仓库自己的代码；git 的读取命令可以加 `--output` 这类参数写文件。允许规则会跳过 auto 模式的安全检查，所以只在你信任的仓库里用。脚本只加不删，改之前先把旧文件存一份在旁边。

### 只在虚拟机或容器里：bypass 模式

`bypassPermissions` 几乎什么都不问，也没有安全检查。官方说只在隔离的虚拟机或容器里用，出事也碰不到你自己的电脑。在这种机器上：

```sh
node tools/install-permissions.mjs --bypass
```

potluck 的 git 护栏照样拦会丢代码的命令，私密词照样会问你，删除重要路径照样会问。不能用 root 用户启动这个模式。

## Codex

Codex 的自动审核会把本来要问你的请求交给另一个审核 agent 决定。连续拒绝 3 次才停下来问你。打开它，并允许沙盒联网：

```sh
node tools/install-permissions.mjs --codex --dry-run
node tools/install-permissions.mjs --codex
```

它把 [`tools/permissions/codex-config.toml`](../tools/permissions/codex-config.toml) 里的几行加进 `${CODEX_HOME:-$HOME/.codex}/config.toml`。如果你的文件已经设了其中某一项，脚本不改，只把要改的几行打印出来。

只在虚拟机或容器里：`sandbox_mode = "danger-full-access"` 加 `approval_policy = "never"`，没有沙盒也不问，等于 `codex --yolo`。脚本不会帮你设这个。

每次 potluck 更新后，在 Codex 里打开 `/hooks`，重新信任 potluck 的 hook，不然 Codex 会不带它们跑。
