import { useState } from "react";
import { Stack } from "../../ui/Stack";
import { TableRow } from "../../ui/TableRow";
import { logLine } from "../report.lucent";
import { RunPanel } from "../RunPanel";
import { summaryLine } from "../summary";
import { useRun } from "../useRun";
import { modules } from "./modules";
import { RUNS, timeNumbers, timeStrings, warmup } from "./timeCalls";
import type { AddModule } from "./types";

/** Each loop runs this many times, interleaved across modules; report the median. */
const ROUNDS = 7;

type Key = "numbers" | "strings";

interface Row {
  name: string;
  numbers: number;
  strings: number;
  error?: string;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 30));

const ms = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "–");

function best(rows: readonly Row[], key: Key, lucent: boolean): number {
  return Math.min(
    ...rows.filter((r) => (r.name === "Lucent") === lucent && !r.error).map((r) => r[key]),
  );
}

/** The fastest other module's time over Lucent's, per loop. */
function verdict(rows: readonly Row[]): string {
  if (
    !rows.some((r) => r.name === "Lucent" && !r.error) ||
    !rows.some((r) => r.name !== "Lucent" && !r.error)
  )
    return "No verified comparison available";
  const ratio = (key: Key) => (best(rows, key, false) / best(rows, key, true)).toFixed(2);

  return `fastest other ÷ Lucent: numbers ${ratio("numbers")}x, strings ${ratio("strings")}x`;
}

/**
 * NitroBenchmarks (github.com/mrousavy/NitroBenchmarks) with Lucent next to
 * the native module kinds it compares: 100,000 calls of addNumbers and of
 * addStrings through each.
 */
export function CompareLab() {
  const [rows, setRows] = useState<Row[]>([]);

  const { running, run } = useRun(async (token) => {
    const out: Row[] = modules.map((m) => ({ name: m.name, numbers: Infinity, strings: Infinity }));
    setRows(out.map((r) => ({ ...r })));

    // Loaded on first use, so a module the native build lacks fails its own row.
    const loaded: (AddModule | null)[] = modules.map(() => null);
    const attempt = (i: number, f: (m: AddModule) => void) => {
      if (out[i]!.error) return;

      try {
        loaded[i] ??= modules[i]!.load();
        if (!loaded[i]) throw new Error("not linked");
        f(loaded[i]!);
      } catch (e) {
        out[i]!.error = e instanceof Error ? e.message : String(e);
      }
    };

    modules.forEach((_, i) => attempt(i, warmup));

    for (const key of ["numbers", "strings"] as const) {
      const time = key === "numbers" ? timeNumbers : timeStrings;

      const samples = modules.map(() => [] as number[]);
      for (let round = 0; round < ROUNDS; round++) {
        for (let offset = 0; offset < modules.length; offset++) {
          const i = (round + offset) % modules.length;
          await tick();
          if (token.stopped) return;

          attempt(i, (m) => {
            const values = samples[i]!;
            values.push(time(m));
            const sorted = [...values].sort((a, b) => a - b);
            const mid = sorted.length >> 1;
            out[i]![key] = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
          });
          setRows(out.map((r) => ({ ...r })));
        }
      }
      logLine(
        JSON.stringify({
          key,
          runs: RUNS,
          rows: out.map((r, i) => ({ module: r.name, error: r.error, samplesMs: samples[i] })),
        }),
      );
    }

    logLine(summaryLine("compare", verdict(out)));
  });

  const done = !running && rows.length > 0;

  return (
    <Stack>
      <RunPanel
        running={running}
        result={done ? { text: verdict(rows), ok: rows.every((r) => !r.error) } : null}
        progress={`${RUNS.toLocaleString("en-US")} calls of addNumbers(num, 5) and addStrings("hello ", "world") per module · median of ${ROUNDS}, in ms`}
        onRun={run}
        timed
      />

      <TableRow header cells={["module", "addNumbers", "addStrings"]} />

      {rows.map((r) => (
        <TableRow
          key={r.name}
          testID={`compare-${r.name}`}
          tone={r.error ? "danger" : r.name === "Lucent" ? "success" : undefined}
          cells={[r.name, r.error ?? ms(r.numbers), r.error ? "" : ms(r.strings)]}
        />
      ))}
    </Stack>
  );
}
