/** Compare the real native dependency graph in two checkouts. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  benchmarkResult,
  hostManifest,
  writeResults,
} from "../packages/lucent/src/cli/bench-results.ts";

const [base, out] = process.argv.slice(2);
if (!base || !out)
  throw new Error("Usage: node scripts/bench-observers.ts <baseline-worktree> <output.json>");
const root = path.resolve(import.meta.dirname, "..");
const cxx = process.env.CXX || "c++";
const flags = [
  "-std=c++20",
  "-ffp-contract=off",
  "-O2",
  "-ffunction-sections",
  "-fdata-sections",
  process.platform === "darwin" ? "-Wl,-dead_strip" : "-Wl,--gc-sections",
];
const manifest = hostManifest(
  {
    cxx: execFileSync(cxx, ["--version"], { encoding: "utf8" }).split("\n")[0]!,
    flags: flags.join(" "),
  },
  {
    cwd: root,
    notes: [
      "baseline " + JSON.stringify(hostManifest({}, { cwd: base }).git),
      "Six alternating process pairs. Each size has three warmups then five samples per process. Seed 114.",
      "Track and finish, then unlink in shuffled order. Total sums these times. Excludes allocation of nodes, verification, scheduling and rendering.",
    ],
  },
);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lucent-observers-"));
try {
  const binaries = [path.resolve(base), root].map((dir, i) => {
    const cpp = path.join(dir, "packages/runtime/cpp");
    const bin = path.join(tmp, "run" + i);
    execFileSync(
      cxx,
      [
        ...flags,
        "-I" + cpp,
        path.join(import.meta.dirname, "bench-observers.cpp"),
        path.join(cpp, "lucent/reactive.cpp"),
        "-o",
        bin,
      ],
      { stdio: "inherit" },
    );
    return bin;
  });
  const samples = new Map<string, [number[], number[]]>();
  for (let i = 0; i < 6; i++) {
    for (const side of i % 2 ? [1, 0] : [0, 1]) {
      const raw = execFileSync(binaries[side]!, { encoding: "utf8" }).trim().split("\n");
      assert.equal(raw.length, 30);
      for (const [j, line] of raw.entries()) {
        const [n, a, b] = line.split(" ").map(Number) as [number, number, number];
        assert.equal(n, [16, 128, 512, 1024, 4096, 10000][Math.floor(j / 5)]);
        assert.ok(Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0);
        for (const [phase, us] of Object.entries({ subscribe: a, unlink: b, total: a + b })) {
          const key = "observers/" + n + "/" + phase;
          if (!samples.has(key)) samples.set(key, [[], []]);
          samples.get(key)![side]!.push(us);
        }
      }
    }
  }
  const results = [...samples].flatMap(([scenario, pair]) =>
    pair.map((values, side) =>
      benchmarkResult(
        {
          manifestId: manifest.id,
          scenario,
          implementation: side ? "candidate" : "baseline",
          metric: "latency",
          unit: "us",
          outputVerified: true,
        },
        values,
      ),
    ),
  );
  writeResults(out, { manifest, results });
  console.table(
    results.map(({ scenario, implementation, median, p95 }) => ({
      scenario,
      implementation,
      median,
      p95,
    })),
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
