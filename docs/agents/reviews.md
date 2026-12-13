# Independent reviews: how a session runs one

**Workflow rule 3 requires an independent review before work is declared done.** Codex did this until
2026-12-12; the owner is now Claude-only and Codex is not used.

1. Start a **fresh-context** Claude agent (Agent tool) on a **different model** than the one that wrote the diff:
   opus wrote it → `model: sonnet`; sonnet wrote it → `model: opus`. The author never reviews its own work.
2. Give it the diff command, the acceptance criteria and the project rules that apply. Don't give it your
   conclusions. Ask it to disagree: bugs, edge cases, security, performance, and to run things, not just read.
3. It is read-only. It returns findings with file:line and a concrete failure, then one verdict line.
4. Fix or rebut every finding. A run that timed out or gave no verdict is INCONCLUSIVE, never clean.
5. Write in the PR which model wrote the change and which reviewed it.

The round limit in Workflow rule 3 still applies.
