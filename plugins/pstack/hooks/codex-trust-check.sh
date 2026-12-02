#!/bin/sh
# potluck: Claude Code's SessionStart check that Codex still runs potluck's
# hooks; see codex-trust-check.mjs. Without node on PATH it does nothing.
command -v node >/dev/null 2>&1 || exit 0
exec node "$(dirname "$0")/codex-trust-check.mjs" --hook
