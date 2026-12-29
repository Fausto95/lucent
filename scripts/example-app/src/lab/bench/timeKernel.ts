import { now } from "../../clock";
export type Kernel = (n: number) => number;

/** An even number of pairs gives each implementation the first slot equally often. */
export function timePair(js: Kernel, native: Kernel, n: number) {
  const samples = { js: [] as number[], native: [] as number[] };
  const functions = { js, native };
  const expected = js(n);
  let same = expected === native(n);
  const order = ["js", "native"] as const;
  for (let i = 0; i < 6; i++) {
    for (const key of i % 2 ? order.toReversed() : order) {
      const start = now();
      const actual = functions[key](n);
      samples[key].push(now() - start);
      if (actual !== expected) same = false;
    }
  }
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return (sorted[2]! + sorted[3]!) / 2;
  };
  return { js: median(samples.js), native: median(samples.native), same, samples };
}
