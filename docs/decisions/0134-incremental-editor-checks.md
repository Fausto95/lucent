# 0134. Editor checks reuse semantic diagnostics and skip unused output

- **Date:** 2026-12-29
- **Status:** accepted

Keep the full differential corpus for [T158](../tasks.md#t158).
Give each target in a compiler session a TypeScript semantic builder.
A changed resolution discards its builder too. Keep checking Lucent
bodies and native exports because unchanged signatures can hide changes
in ownership or effects. For shared code with no views or widgets, editor
diagnostics stop after the final validation pass.

_Why:_ Unchanged TypeScript inputs and output formatting cost time on
every keystroke. Removing checks to meet a budget would hide errors.

_Changed:_ The editor still reports the full compiler's errors and
warnings. A regular compile continues to write all artifacts. Compare
two installed worktrees with the same compiler inputs and verify output
parity before interpreting timing data. No performance threshold changes.
