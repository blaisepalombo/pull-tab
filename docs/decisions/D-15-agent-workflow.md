# D-15: Multi-agent workflow with role-based reviewers
**Status:** Accepted, 2026-11-23

**Decision:** Features follow the loop in `docs/workflow.md`. Reviewers have different roles (architect, staff reviewer, design critic, UX skeptic; see `.claude/agents/`). Each can block a change and judges against the written docs, not personal taste. Disagreements between reviewers go to the owner.

**Why:** Several copies of the same model agreeing with each other tend to settle on the average answer, which leads to generic results. Different roles judging against written standards catch more problems.
