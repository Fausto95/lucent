/** Isolate the source refactor. Use one compiler and SDK for both Rating implementations. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { compile, sdkAvailable } from "../packages/compiler/src/index.ts";
import type { ComponentDescription } from "../packages/compiler/src/ui/contract.ts";
import {
  benchmarkResult,
  hostManifest,
  writeResults,
} from "../packages/lucent/src/cli/bench-results.ts";

const [base, out, platform] = process.argv.slice(2);
if (!base || !out || (platform !== "ios" && platform !== "android"))
  throw new Error(
    "Usage: node scripts/bench-rating.ts <baseline-worktree> <output.json> android|ios",
  );
assert.ok(sdkAvailable(platform), "This measurement requires the target SDK");
const root = path.resolve(import.meta.dirname, "..");
const variants = [path.resolve(base), root].map((dir) => {
  const pkg = path.join(dir, "examples/lucent-rating");
  const src = path.join(pkg, "src");
  const files = fs
    .readdirSync(src)
    .filter((f) => /^(rating|stars)\..*\.tsx?$/.test(f))
    .sort()
    .map((f) => path.join(src, f));
  assert.ok(files.length >= 2);
  return { pkg, files, times: [] as number[] };
});
const manifest = hostManifest(
  { platform },
  {
    cwd: root,
    notes: [
      "baseline " + JSON.stringify(hostManifest({}, { cwd: base }).git),
      "One candidate compiler and installed SDK. Three warm-up pairs then twenty alternating pairs. Each compile starts without a session. Only Rating and stars are included.",
      "Checks public component identity, registration, props, events, commands and children. Native implementation and source locations differ. No UI is mounted.",
      "Input counts: " + variants.map((v) => v.files.length).join(", "),
    ],
  },
);
for (let i = -3; i < 20; i++) {
  const surfaces: Omit<ComponentDescription, "platforms" | "source">[] = [];
  for (const side of i % 2 ? [1, 0] : [0, 1]) {
    const v = variants[side]!;
    const start = performance.now();
    const result = compile(v.files, { root: v.pkg, platforms: [platform] });
    const ms = performance.now() - start;
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    assert.equal(result.components?.length, 1);
    const { platforms, source: _source, ...surface } = result.components![0]!;
    assert.ok(platforms[platform]);
    assert.equal(surface.export, "Rating");
    surfaces.push(surface);
    if (i >= 0) v.times.push(ms);
  }
  assert.deepEqual(surfaces[0], surfaces[1], "public surface changed");
}
const results = variants.map((v, i) =>
  benchmarkResult(
    {
      manifestId: manifest.id,
      scenario: "rating/" + platform,
      implementation: i ? "candidate" : "baseline",
      metric: "build",
      unit: "ms",
      outputVerified: true,
    },
    v.times,
  ),
);
writeResults(out, { manifest, results });
console.table(results.map(({ implementation, median, p95 }) => ({ implementation, median, p95 })));
