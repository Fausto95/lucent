/**
 * Compare two installed worktrees on exactly the same editor inputs. Run
 * from the candidate with node scripts/bench-session.ts ../before 10 out.json.
 * Each worker owns a compiler session. Only one runs at a time. Timing ends
 * before output verification, and the first compile is reported separately.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import {
  benchmarkResult,
  hostManifest,
  writeResults,
} from "../packages/lucent/src/cli/bench-results.ts";

interface Fixture {
  root: string;
  app: string;
  files: string[];
  editor: boolean;
}
interface Sample {
  ms: number;
  digest: string;
  typescript: string;
  outputs: number;
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function measure({ root, app, files, editor }: Fixture) {
  const entry = path.join(root, "packages/compiler/src/index.ts");
  const compiler: typeof import("../packages/compiler/src/index.ts") = await import(
    pathToFileURL(entry).href
  );
  const typescript = createRequire(entry)("typescript").version;
  const session = new compiler.CompileSession();
  const edited = path.join(app, "basics.lucent.ts");
  const original = fs.readFileSync(edited, "utf8");
  parentPort!.on("message", (round: number) => {
    const body =
      original +
      "\nexport function benchEdit(): number { return " +
      (round < 0 ? '"wrong type"' : round) +
      "; }\n";
    const readSource = (file: string) => (file === edited ? body : undefined);
    const start = performance.now();
    if (editor) {
      const diagnostics = compiler.checkSources(files, readSource, { session });
      const ms = performance.now() - start;
      parentPort!.postMessage(
        {
          ms,
          digest: hash(JSON.stringify(diagnostics)),
          typescript,
          outputs: diagnostics.length,
        } satisfies Sample,
        [],
      );
      return;
    }
    const result = compiler.compile(files, { root: app, session, readSource });
    const ms = performance.now() - start;
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    // Disk lookup paths differ between worktrees. Compare every public output,
    // including the file contents, proxies, warnings, SDK uses and identities.
    const { read, realpaths, ...output } = result;
    assert.ok(read.size && realpaths && output.files.size && output.proxies.size);
    const digest = hash(JSON.stringify(output, (_, v) => (v instanceof Map ? [...v] : v)));
    parentPort!.postMessage(
      {
        ms,
        digest,
        typescript,
        outputs: output.files.size,
      } satisfies Sample,
      [],
    );
  });
}

async function compare() {
  const [base, count = "10", out, mode = "compile"] = process.argv.slice(2);
  const rounds = Number(count);
  assert.ok(mode === "editor" || mode === "compile" || mode === "scalar");
  const editor = mode === "editor";
  if (!base || !out || !Number.isSafeInteger(rounds) || rounds < 2)
    throw new Error(
      "Usage: node scripts/bench-session.ts <baseline-worktree> <rounds >= 2> <output.json> [compile|editor|scalar]",
    );
  const roots = [path.resolve(base), path.resolve(import.meta.dirname, "..")];
  const app = fs.mkdtempSync(path.join(os.tmpdir(), "lucent-pair-"));
  const workers: Worker[] = [];
  try {
    const dir = path.join(roots[0]!, "packages/compiler/test/e2e/cases");
    const names =
      mode === "scalar"
        ? ["basics.lucent.ts", ...Array.from({ length: 96 }, (_, i) => "calc" + i + ".lucent.ts")]
        : fs
            .readdirSync(dir)
            .filter((f) => f.endsWith(".lucent.ts"))
            .sort();
    const files = names.map((name) => {
      const file = path.join(app, name);
      if (mode === "scalar" && name !== "basics.lucent.ts") {
        fs.writeFileSync(
          file,
          Array.from(
            { length: 8 },
            (_, j) =>
              "export function f" +
              j +
              "(x:number,y:number):number { const z=x*y+" +
              j +
              "; return z>0 ? z*x : z-y; }",
          ).join("\n"),
        );
      } else fs.copyFileSync(path.join(dir, name), file);
      return file;
    });
    const fixture = hash(
      JSON.stringify(files.map((file) => [path.basename(file), fs.readFileSync(file, "utf8")])),
    );
    const baseline = hostManifest({}, { cwd: roots[0] });
    const values: number[][] = [[], []];
    let last = "";
    let typescript = "";
    for (let i = 0; i <= rounds; i++) {
      const pair: Sample[] = [];
      for (const side of i % 2 ? [1, 0] : [0, 1]) {
        const root = roots[side]!;
        const worker = (workers[side] ??= new Worker(import.meta.filename, {
          workerData: { root, app, files, editor } satisfies Fixture,
        }));
        const answer = once(worker, "message");
        worker.postMessage(i, []);
        const [sample] = (await answer) as [Sample];
        pair[side] = sample;
        values[side]!.push(sample.ms);
      }
      const [a, b] = pair as [Sample, Sample];
      assert.equal(a.typescript, b.typescript, "TypeScript versions differ");
      assert.equal(a.digest, b.digest, `output mismatch on edit ${i}`);
      if (!editor) assert.notEqual(a.digest, last, "edit did not affect the output");
      last = a.digest;
      typescript = a.typescript;
      console.log(i, a.ms.toFixed(1), b.ms.toFixed(1), a.outputs, a.digest);
    }
    if (editor) {
      // A sequence of valid edits alone cannot detect a checker returning [].
      // Inject one invalid edit outside the reported samples on both sides.
      const bad: Sample[] = [];
      for (const worker of workers) {
        const answer = once(worker, "message");
        worker.postMessage(-1, []);
        const [sample] = (await answer) as [Sample];
        assert.ok(sample.outputs > 0, "missing diagnostic for invalid edit");
        bad.push(sample);
      }
      assert.equal(bad[0]!.digest, bad[1]!.digest, "diagnostics differ for invalid edit");
    }
    const manifest = hostManifest(
      { typescript },
      {
        cwd: roots[1],
        notes: [
          `baseline ${JSON.stringify(baseline.git)}`,
          `${files.length} modules, fixture ${fixture}`,
          "Same unsaved edits, alternating order. First call excludes import. Timed entry point: " +
            mode,
        ],
      },
    );
    const results = values.flatMap(([cold, ...warm], i) =>
      (["first", "edit"] as const).map((scenario) =>
        benchmarkResult(
          {
            manifestId: manifest.id,
            scenario: mode + "/" + scenario,
            implementation: i ? "candidate" : "baseline",
            metric: "build",
            unit: "ms",
            outputVerified: true,
          },
          scenario === "first" ? [cold!] : warm,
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
    await Promise.all(workers.map((worker) => worker.terminate()));
    fs.rmSync(app, { recursive: true, force: true });
  }
}

if (isMainThread) await compare();
else await measure(workerData);
