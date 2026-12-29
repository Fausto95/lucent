/** Host-only JS proxy microbenchmark. Uses the real views.js from both
 * worktrees with the same synchronous mock React and queued Fabric responses.
 * Time the entire operation, including abort handling and promise settlement. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  benchmarkResult,
  hostManifest,
  writeResults,
} from "../packages/lucent/src/cli/bench-results.ts";

const [base, out] = process.argv.slice(2);
if (!base || !out)
  throw new Error("Usage: node scripts/bench-view-requests.ts <baseline-worktree> <output.json>");
const root = path.resolve(import.meta.dirname, "..");
const batch = 1000;
const rounds = 30;

function mount(dir: string) {
  const script = path.join(dir, "packages/runtime/js/views.js");
  const mod = { exports: {} as typeof import("../packages/runtime/js/views.js") };
  new Function("module", "exports", fs.readFileSync(script, "utf8"))(mod, mod.exports);
  let dispatches = 0;
  let attach = () => {};
  let dispose = () => {};
  const host = { __nativeTag: 42 };
  const ref = {
    current: null as null | { read(x: number, opts?: { signal: AbortSignal }): Promise<number> },
  };
  const React = {
    useState: (init: () => unknown) => [init()],
    useRef: () => ({ current: null }),
    useImperativeHandle: (_: unknown, make: () => typeof ref.current) => {
      attach = () => {
        ref.current = make();
      };
    },
    useEffect: (effect: () => () => void) => {
      dispose = effect();
    },
    createElement: (_: unknown, props: { ref: { current: unknown } }) => {
      props.ref.current = host;
      attach();
    },
  };
  const reservations = new Set<number>();
  const native = {
    NativeComponentRegistry: { get: () => "Host" },
    TurboModuleRegistry: {
      get: () => ({
        __lucentViewRequests: (
          _: unknown,
          register?: (control: (id: number, open: boolean) => void) => void,
        ) => {
          register?.((id, open) => {
            if (open) reservations.add(id);
            else if (!reservations.delete(id)) throw new Error("unknown reservation");
          });
          return 0;
        },
      }),
    },
    codegenNativeCommands: () => ({
      read: (_: unknown, id: number, x: number) => {
        dispatches++;
        queueMicrotask(() => mod.exports.settleRequest(id, null, x));
      },
    }),
  };
  const component = mod.exports.lucentComponent(
    {
      name: "Gauge",
      displayName: "Gauge",
      props: [],
      events: [],
      commands: [{ name: "read", request: true, params: [0] }],
    },
    React,
    native,
  );
  component({ ref } as never);
  const api = ref.current!;
  const reason = new Error("stop");
  return {
    dispose,
    async time(abort: boolean) {
      const startCount = dispatches;
      let sum = 0;
      const start = performance.now();
      for (let i = 0; i < batch; i++) {
        if (abort) {
          const c = new AbortController();
          const result = api.read(i, { signal: c.signal });
          c.abort(reason);
          await result.then(
            () => {
              throw new Error("unexpected answer");
            },
            (error) => {
              if (error !== reason) throw error;
              sum++;
            },
          );
        } else {
          const result = await api.read(i);
          if (result !== i) throw new Error("wrong answer");
          sum += result;
        }
      }
      const ms = performance.now() - start;
      assert.equal(reservations.size, 0);
      assert.equal(dispatches - startCount, batch);
      assert.equal(sum, abort ? batch : (batch * (batch - 1)) / 2);
      return ms;
    },
  };
}

const before = hostManifest({}, { cwd: base });
const manifest = hostManifest(
  {},
  {
    cwd: root,
    notes: [
      "JS proxy only, mock host with an optional cancellation registry. Each sample times 1000 sequential requests, including promise settlement.",
      "Alternating order, five unreported warmups per operation.",
      `baseline ${JSON.stringify(before.git)}`,
    ],
  },
);
const implementations = [mount(path.resolve(base)), mount(root)];
const results = [];
for (const abort of [false, true]) {
  const values: number[][] = [[], []];
  for (let i = -5; i < rounds; i++) {
    for (const side of i % 2 ? [1, 0] : [0, 1]) {
      const ms = await implementations[side]!.time(abort);
      if (i >= 0) values[side]!.push(ms);
    }
  }
  results.push(
    ...values.map((samples, i) =>
      benchmarkResult(
        {
          manifestId: manifest.id,
          metric: "throughput",
          unit: "ms/1000",
          scenario: abort ? "view/abort" : "view/resolve",
          implementation: i ? "candidate" : "baseline",
          outputVerified: true,
        },
        samples,
      ),
    ),
  );
}
for (const impl of implementations) impl.dispose();
writeResults(out, { manifest, results });
console.table(
  results.map(({ scenario, implementation, median, p95 }) => ({
    scenario,
    implementation,
    median,
    p95,
  })),
);
