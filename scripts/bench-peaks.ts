/** Compare native code generators on one generated kernel and the same prebuilt runtime. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { peakWindow } from "../examples/lucent-sensors/src/peaks.lucent.ts";
import { compile, projectFiles } from "../packages/compiler/src/index.ts";
import {
  benchmarkResult,
  hostManifest,
  writeResults,
} from "../packages/lucent/src/cli/bench-results.ts";

const [objects, out] = process.argv.slice(2);
if (!objects || !out)
  throw new Error("Usage: node scripts/bench-peaks.ts <lucent-runtime-test_objs> <output.json>");
const root = path.resolve(import.meta.dirname, "..");
const pkg = path.join(root, "examples/lucent-sensors");
const generated = compile(projectFiles(pkg), { root: pkg, platforms: ["host"] });
assert.ok(generated.ok, JSON.stringify(generated.diagnostics));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lucent-peaks-"));
const expected: number[] = [];
const feed = peakWindow(100, (s) => expected.push(s.timestamp));
for (let i = 0; i < 100003; i++)
  feed({ timestamp: i, x: (i * 17) % 97, y: (i * 13) % 101, z: (i * 7) % 19 });
assert.equal(expected.length, 1000);
const tools = ["clang++", "g++"];
const flags = ["-std=c++20", "-O2", "-ffp-contract=off"];
const versions = Object.fromEntries(
  tools.map((cxx) => [cxx, execFileSync(cxx, ["--version"], { encoding: "utf8" }).split("\n")[0]!]),
);
const manifest = hostManifest(
  { ...versions, flags: flags.join(" ") },
  {
    cwd: root,
    notes: [
      "Same Lucent-generated C++ and runtime objects. Only the peak module changes compiler. Driver compiled once with Clang.",
      "100003 preallocated samples, groups of 100. Verify all 1000 timestamps on every round against the TypeScript implementation. No JSI, sensor hardware or rendering.",
      "Six alternating process pairs, three warmups then five timed passes per process. Object size and build are single observations.",
    ],
  },
);
try {
  for (const [name, text] of generated.files)
    if (name.startsWith("host/")) fs.writeFileSync(path.join(dir, path.basename(name)), text);
  const args = [...flags, "-I" + dir, "-I" + path.join(root, "packages/runtime/cpp")];
  const shared = fs
    .readdirSync(objects)
    .filter(
      (f) => f !== "runtime_test.o" && /^(runtime_.*|cutils|libregexp|libunicode)\.o$/.test(f),
    )
    .map((f) => path.join(objects, f));
  const driver = path.join(dir, "driver.o");
  execFileSync(
    "clang++",
    [...args, "-c", path.join(import.meta.dirname, "bench-peaks.cpp"), "-o", driver],
    { stdio: "inherit" },
  );
  const variants = tools.map((implementation) => {
    const bin = path.join(dir, implementation);
    const start = performance.now();
    execFileSync(
      implementation,
      [...args, "-c", path.join(dir, "m_lucent_u2d_sensors_u2f_peaks.cpp"), "-o", bin + ".o"],
      { stdio: "inherit" },
    );
    const ms = performance.now() - start;
    execFileSync("clang++", [driver, bin + ".o", ...shared, "-lpthread", "-o", bin], {
      stdio: "inherit",
    });
    return { implementation, bin, ms, bytes: fs.statSync(bin + ".o").size, times: [] as number[] };
  });
  for (let i = 0; i < 6; i++)
    for (const v of i % 2 ? variants.toReversed() : variants) {
      const lines = execFileSync(v.bin, { encoding: "utf8" }).trim().split("\n");
      assert.equal(lines.length, 5);
      for (const line of lines) {
        const [us, ...indices] = line.split(" ").map(Number);
        assert.deepEqual(indices, expected);
        v.times.push(us!);
      }
    }
  const results = variants.flatMap(({ implementation, ms, bytes, times }) => {
    const base = {
      manifestId: manifest.id,
      scenario: "sensor/peaks",
      implementation,
      outputVerified: true,
    };
    return [
      benchmarkResult({ ...base, metric: "latency", unit: "us" }, times),
      benchmarkResult({ ...base, metric: "size", unit: "bytes" }, [bytes]),
      benchmarkResult({ ...base, metric: "build", unit: "ms" }, [ms]),
    ];
  });
  writeResults(out, { manifest, results });
  console.table(
    results.map(({ implementation, metric, unit, median, p95 }) => ({
      implementation,
      metric,
      unit,
      median,
      p95,
    })),
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
