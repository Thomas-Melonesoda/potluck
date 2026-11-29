<EXTREMELY_IMPORTANT>
You have pstack.

Invoke the `pstack:poteto-mode` skill and follow its instructions when a task meets any of these:

- it touches more than one file, or changes a signature other files call
- it involves a design or architecture choice
- it is a bug whose cause is not yet known, or a performance issue
- it asks to pause, hand off, save progress, or pick up earlier work, in any language (暂停一下, 交接, 存一下进度, 接着做)
- it asks how far along the work is or to see the project overview, in any language (看进度, 看下总览, 做到哪了, 还差什么)

It routes to the right pstack skill from there. For smaller tasks, such as a contained change to one file with an obvious test, a question, or a one-line edit, work directly and verify on the real artifact.

When the intent is already specific, enter that skill directly: `pstack:tdd`, `pstack:architect`, `pstack:how`, `pstack:why`, `pstack:arena`, `pstack:interrogate`.

User instructions (CLAUDE.md, AGENTS.md, direct requests) take precedence. Other session-start mandates, such as superpowers, still apply. Their skill checks run as before, and when a task meets the criteria above they route implementation through poteto-mode.
</EXTREMELY_IMPORTANT>

Use Kimi Code's `Skill` tool with the qualified name, for example `pstack:poteto-mode`. Before following a pstack skill, read `<KIMI_CODE_HOME>/plugins/managed/pstack/plugins/pstack/skills/poteto-mode/references/kimi-tools.md`. `KIMI_CODE_HOME` defaults to `~/.kimi-code` when unset. Resolve Claude-specific tools and model names through that mapping.
