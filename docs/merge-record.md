# Merges that broke a rule

A merge that skipped a step `AGENTS.md` says may not be skipped is recorded here: what was skipped, what was made up afterwards, and what is still missing. Only the owner may waive such a step, in their own words and with the date, so an entry here is a violation, not a waiver.

## #50, 2026-11-24

[#50](https://github.com/Thomas-Melonesoda/potluck/pull/50) (`59eab4f`, "expected checks decide when a PR has no checks") merged without meeting two conditions that applied then:

- **No real run before the merge.** It changed behavior a user can trigger, and no harness run was pasted into the PR.
- **Over the size limit.** It added 502 lines, above the 400-line limit `AGENTS.md` had at the time. The owner removed that limit on 2026-11-25, but it applied when #50 merged.

Made up afterwards: a real run after the merge covered three of its five cases before it reached its spending cap, at $0.21.

Still missing: the other two cases never ran. The merge gate script #50 changed was retired on 2026-11-25, so they cannot be run against the code they were written for.

The owner asked for this record in their written answers to the stage 5 round 2 and 3 questions (root decision, 2026-11-24): "#50 这次两条没做到就合并了，在决定日志里记一笔违规，写明后来补跑了哪些、还缺哪些" (Chinese: #50 merged with two conditions unmet; record a violation saying what was run afterwards and what is still missing).

## #102, 2026-11-29

[#102](https://github.com/Thomas-Melonesoda/potluck/pull/102) (`02a2674`, "Sync to upstream ca782ed (v0.15.48), add /reframe") merged one second after a `FAIL` verdict on the head it merged:

- **Merged against the newest verdict.** Two verifiers checked head `8d6fc59`. The first set `potluck/verdict` to success at 02:53:48 UTC. The second set it to failure at 03:03:48, because `tools/upstream.json` pinned pstack to the short SHA `ca782ed`. The root agent merged at 03:03:49 UTC on the first verdict, while the second verifier it had started was still running, so condition 5 did not hold at the moment of the merge.

Made up afterwards: [#105](https://github.com/Thomas-Melonesoda/potluck/pull/105) (`ff9f814`) wrote the full SHA and made `tools/sync.mjs` write the full SHA it resolves, with a test, after an independent `PASS` and green CI. The guide paragraph the first verifier noted came in [#104](https://github.com/Thomas-Melonesoda/potluck/pull/104).

Still missing: nothing in a check stops the race. No ruleset requires `potluck/verdict` (the owner disabled `potluck-verdict` on 2026-11-26), and a merge that reads the status a second before a new verdict lands passes. The rule that would have caught it is a habit, not a check: do not merge while a verifier started on that head is still running, and read every `potluck/verdict` status on the head right before the merge, not only the latest success.
