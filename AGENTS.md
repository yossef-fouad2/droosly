# Repository Instructions

## Knowledge Graph First

- Before answering any question about this repository's code, architecture, dependencies, file relationships, or project documentation, load the `graphify` skill and consult the knowledge graph.
- Use `graphify-out/graph.json` at the repository root. Run `graphify query "<question>"` from that root before answering or starting broad source-file searches. Use `graphify path` or `graphify explain` when a specific relationship or entity needs tracing.
- Use graph results to select the relevant source files. Cite `source_file` and `source_location` where available, and verify current source code before making edits or asserting implementation details.
- Preserve the distinction between `EXTRACTED`, `INFERRED`, and `AMBIGUOUS` relationships. Documentation and diagrams can describe planned work rather than implemented behavior.
- If the graph is missing, stale, unusable, or does not cover the question, state that limitation and follow the skill's update or fallback workflow. Do not silently skip an available graph, invent graph evidence, or claim to have queried it without doing so.
- After modifying source code, run `graphify update .` from the repository root before the final response. If the update fails, report the failure and that the graph may be stale.

These rules apply throughout the repository alongside any directory-specific `AGENTS.md` instructions.

## Project Skills

Kilo loads the Wondel skills from `.agents/skills/`. Claude Code enables the same ten collections in `.claude/settings.json`. When updating, keep its marketplace `ref` and `skills-lock.json` on the same upstream revision.

On Windows, `.\.claude\claude-local.cmd` launches Claude Code with a cache isolated to this checkout. Run `.\.claude\claude-local.cmd plugin list` to check the installed collections.
