# potluck

[English](README.md) | **中文**

potluck 是一个给 AI 写代码工具（Claude Code、Codex 等）用的插件。你告诉它要做什么或修什么，它会自己做计划、写代码、跑测试，让另一个 agent 检查一遍，所有检查都通过后再合并。它是给不看代码、不做架构设计的人用的（比如产品经理、设计师），所以本来要人来审的地方，都换成了检查。

一句话说：potluck 就是 Lauren Tan 的 pstack 加上更多保险，让你可以放手让 agent 干活，不用自己读代码也能信得过它合并的东西。

## 它从哪里来

名字取"百家饭"的意思，它来自四个开源项目：

| 来源 | potluck 从中拿什么 |
| --- | --- |
| Lauren Tan 的 [pstack](https://github.com/cursor/plugins/tree/main/pstack) | 主体：`poteto-mode`、它的 playbook、原则和验证方法。pstack 有现成做法的地方，potluck 就用它的。 |
| Michael Denyer 的 [pstack-claude](https://github.com/michael-denyer/pstack-claude) | 本仓库 fork 的基础：把 pstack 翻译到 Claude Code、Codex、Pi、GitHub Copilot、Muse 等工具上，以及他的同步工具。 |
| Matt Pocock 的 [skills](https://github.com/mattpocock/skills) | `prototype`、`wizard` 和 `domain-modeling`（术语表和决定记录的格式），从上游同步，以及 potluck `grill` 所用的提问方法。 |
| Addy Osmani 的 [agent-skills](https://github.com/addyosmani/agent-skills) | `constraint-driven-development`（`CONSTRAINTS.md` 和始终生效的质量底线），从上游同步；potluck 分层 skill eval 的思路也来自他。 |

## 和 Lauren 的 pstack 有什么不同

Lauren 的 pstack 是大脑：agent 怎么做计划、怎么分派任务、怎么证明自己做对了。potluck 把这些全部保留，改的是它周围的东西。用大白话说：

1. **合并 PR 的保险更严。** Lauren 的设计里 agent 本来就会自己合并 PR，一次一个，合并前由没写这段代码的 agent 验证。potluck 再加几道：验证结论记在验证过的那一版提交上，合并只对准那一版，不用自动合并；CI 必须全部通过。修了两轮还不过的 PR 改成草稿放着，不硬修。改了已有测试的判断条件，CI 会拦下，直到主 agent 在 PR 评论里签字确认。没有 CI 的仓库，可以设成等你来合并。
2. **每个 PR 都查质量底线**（来自 Addy Osmani）。CI 会查有没有偷偷跳过测试、删掉断言、加忽略报错的标记。这个检查用 PR 要合进的那个分支（通常是 `main`）上的版本，所以 PR 改不了查自己的那道关；发现问题只报文件名和行号，免得把那一行里的密码之类印进日志。
3. **证据要求更严**（来自 Michael Denyer）。汇报时贴出失败和通过输出里关键的那几行，以真实的退出状态为准，不看被截断的输出。新写的测试不光要先失败，失败的原因还要和预想的一样。原因清楚的小修复可以不走完整的设计流程。
4. **多个 agent 可以同时干活。** 每个写代码的 agent 用自己单独的一份代码副本（git worktree）。提交前先停掉还在跑的 agent。清理副本时先备份再删，删掉的放进回收目录保留 30 天。
5. **暂停和接着做。** 存进度时写成固定格式的检查点，下次接手先读它（来自 Michael）。用中文说"交接""存一下进度"也能识别；只说存档、没说停下时，存完继续做。
6. **potluck 自己加的功能：** `grill` 在开始新项目前先把要做什么问清楚；改动涉及状态变化时附上状态图（前提是装好了画图工具）；每个阶段结束时给你看进度总览；[操作者的门](docs/operator-gates.md)是一份只有你能改的设置文件，可以让某些事比默认更严；隐私检查会拦下含个人目录路径或邮箱地址的提交，PR 或 issue 文字里含你的私人词时先问你再发；还有中文文档。
7. **其他作者的 skill：** Matt Pocock 的 `domain-modeling`、`prototype`、`wizard`（被取代的决定记录我们保留并标记，Matt 的做法是删掉），以及 Addy Osmani 的 `constraint-driven-development`。
8. **不只在 Cursor 上跑。** Lauren 的 pstack 是给 Cursor 写的。potluck 用 Michael 的移植版，所以工具名和脚本都适配了 Claude Code、Codex、Pi 等工具。代码审查和清理类的 skill 用 Michael 的规则。每次开对话时会加载路由提醒（可以关掉），原则类 skill 由模型自己加载，不用等你手动调用。
9. **去掉的：** Cursor 专用的部分：`make-bot-ui`、Cursor 的自动化任务，以及 Cursor 工具包里依赖 Cursor 自家工具的 skill，比如 `control-ui`、`run-smoke-tests`。它们的活由每个项目自己生成的驱动 skill 接手。

每一处不同（逐个文件、写明原因和日期）都登记在 [`tools/forks.json`](tools/forks.json)，汇总在[决定记录](docs/decisions.md)里。

> **现状：施工中。** 本仓库建立在 Michael Denyer 的 pstack-claude v0.9.146 之上。插件安装后的内部 ID 仍是 `pstack`，各个 skill 也保留上游的名字（比如 `poteto-mode`），这样跟进上游更新的成本最低。阶段 3 的政策调整、阶段 4 借用的 skill 和阶段 6 的大部分都已经加进来，进度见[路线图](docs/roadmap.md)。

把目标告诉 `poteto-mode`，它会为这个任务选对工作流程，让代码保持简洁、简单、经过验证。

## 安装

下面只列 Claude Code 和 Codex。其它工具（Pi、GitHub Copilot、Muse、OMP、Kimi Code CLI、Grok Build、MiniMax Code、OpenCode 2、Antigravity 等）的安装方法见[英文 README](README.md#install)。

### Claude Code

在 Claude Code 2.1.292 或更新版本里运行：

```text
/plugin marketplace add Thomas-Melonesoda/potluck
/plugin install pstack@potluck
```

Claude Code 默认不给第三方 marketplace 开自动更新。要开的话，运行 `/plugin`，打开 **Marketplaces** 标签，选 `potluck`，再选 **Enable auto-update**。想手动更新一次，运行 `claude plugin update pstack@potluck`。

### Codex

在终端里运行：

```shell
codex plugin marketplace add Thomas-Melonesoda/potluck
codex plugin add pstack@potluck
```

输入 `$` 加 skill 名（比如 `$poteto-mode`）来调用，`/skills` 会列出所有 skill。

然后信任 potluck 的两个钩子：在终端里运行 `codex`，看到 "Hooks need review" 时选 "Trust all and continue"。Codex 的信任绑在插件内容上，所以插件每次更新后都会再问一次，版本号没变也一样；2026-11-27 就是 Codex 没重装、从 `main` 拿到新内容以后出现的。重新信任之前钩子不会运行，Codex 只显示 `hook: SessionStart Failed` 或 `hook: PreToolUse Failed`。下次启动时可能还会再问一次，补上第一次没批到的那个钩子。运行 `codex debug app-server send-message-v2 "hi"` 能看到原因：`plugin contents changed; hook approval required`。在 `codex` 命令行里，这个确认框会在启动时出现，`/hooks` 会列出所有钩子。如果你同时在 Claude Code 里用 potluck，每次开新会话时它会检查：Codex 没在运行 potluck 的钩子，就直接告诉你，提醒你去运行 `codex` 重新信任；在插件目录里运行 `node hooks/codex-trust-check.mjs` 也能做同样的检查。它只读 Codex 的 `config.toml` 和它那份插件，用和 Codex 一样的算法算出插件当前的内容指纹，和存下的批准对比，不会改动 Codex 的信任设置。

## git 护栏

在 Claude Code 里（Codex 要你先在 `/hooks` 里信任这个钩子），agent 每次执行 shell 命令前，potluck 会先检查一下。仓库里有未提交的改动、未跟踪的文件，或者只有这里才有的提交时，它会拦住会弄丢这些东西的 git 命令：`reset --hard`、`clean -f`、会丢掉改动的 `checkout`、`switch` 或 `restore`、不带 `--force-with-lease` 的强推，以及删除一个提交只在它上面的分支。报错会告诉 agent 先怎么保存，所以它不用等你就能接着做。有两条 push 规则在仓库干净时也照样生效，因为共享分支上有别人的工作：不许强推默认分支（远程的默认分支、`main` 或 `master`），带不带 lease 都不行；不许删除远程分支（`git push origin :<分支>`、`--delete`、`--prune`、`--mirror`）。普通的 push，以及带 lease 强推到其他分支，都直接放行。这项检查需要电脑上有 `node`；没有的话，命令照常执行。检查本身崩溃、读不懂工具传来的输入、或者超过钩子的时限时，命令也会照常执行；只有下面的门锁例外，检查失败而命令又提到了门文件时会拦下。只有 shell 工具和改文件的工具会经过这些钩子，用别的方式（比如终端面板工具）执行的命令不受检查。

凡是提到 `gates.json` 或 `.potluck` 的 shell 命令也会被拦，读也算，不只是写，因为[操作者的门](docs/operator-gates.md#only-the-user-changes-a-gates-file)只有你能改。唯一的例外是读 potluck 自己放在那里的 `~/.potluck/decisions`、`trash`、`backup`，以及往决策记录里追加。

钩子只读命令行，所以脚本文件、运行时才拼出来的名字或命令拦不住。Codex 没法暂停命令来问你，所以在 Claude Code 上会问你的检查，在 Codex 上直接拦下，由你自己运行；Codex 的钩子 2026-11-27 已经真实跑过（Codex CLI 0.169）。其他工具没有这个钩子。还没补上的漏洞写在[已知漏洞](docs/operator-gates.md#known-gaps)（英文）里。

## 开始使用

```text
Use poteto-mode to fix the search filter resetting when I change pages.
```

遇到 bug 时，它会先复现失败，用 `how` 和 `why` 查原因，把修复交给子 agent，再重跑失败的用例。你拿到的是修复本身，以及修复前失败、修复后通过的证据。

Lauren Tan 写的使用指南见 [中文版](docs/guide-zh-CN/README.md)（[英文原版](docs/guide/README.md)）。项目需要哪些文档、各由谁写、哪些自动生成，见[项目文档指南](docs/project-docs.zh-CN.md)。更多细节（skill 和命令列表、各工具的设置、模型配置）见 [docs/reference.md](docs/reference.md)（英文）。

## 数据

potluck 没有服务器，也没有遥测。skill 让 agent 读的任何内容（包括会话记录）都会发给你用的模型服务商。脚本都在本地运行，PR 相关工具用的是你自己的 GitHub CLI 登录。

## 参与

欢迎提 bug、改文档、改进各工具的适配。检查方法和改动该放哪里见 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

属于上游的问题，最好直接报给上游：工具适配问题报给 [pstack-claude](https://github.com/michael-denyer/pstack-claude)，skill 内容问题报给 [cursor/plugins](https://github.com/cursor/plugins)。

## 致谢

potluck 建立在 Lauren Tan（pstack 和 poteto-mode）、Michael Denyer（多工具移植和同步工具）、Matt Pocock 和 Addy Osmani 的工作之上。谢谢他们。

## 许可证

potluck 使用 [MIT 许可证](LICENSE)。原版 pstack © 2026 Lauren Tan；pstack-claude 移植的修改和新增 © 2026 Michael Denyer；potluck 的修改和新增 © 2026 Thomas-Melonesoda；来自 cursor-team-kit 和 thermos 的 skill © 2026 Cursor。详见 [LICENSE-cursor-team-kit](LICENSE-cursor-team-kit)、[LICENSE-thermos](LICENSE-thermos) 和 [NOTICE.md](NOTICE.md)。
