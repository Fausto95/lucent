import path from "node:path";
import { expect, it } from "vite-plus/test";
import { compile, sdkAvailable } from "../../src/index.ts";

const root = path.resolve(import.meta.dirname, "../../../../examples/lucent-rating");
const sources = ["rating.lucent.tsx", "stars.lucent.ts"].map((f) => path.join(root, "src", f));

for (const platform of ["android", "ios"] as const) {
  it.skipIf(!sdkAvailable(platform))(
    `preserves Rating's public surface on ${platform}`,
    () => {
      const result = compile(sources, { root, platforms: [platform] });
      expect(result.diagnostics).toEqual([]);
      expect(result.components).toMatchObject([
        {
          export: "Rating",
          props: [
            { name: "value", type: { k: "number" }, optional: false },
            { name: "max", type: { k: "number" }, optional: true },
          ],
          events: [
            {
              name: "onChange",
              optional: true,
              delivery: "discrete",
              params: [{ type: { k: "number" } }],
            },
          ],
          commands: [
            { name: "clear", params: [], result: { kind: "enqueue" } },
            { name: "value", params: [], result: { kind: "request", value: { k: "number" } } },
          ],
        },
      ]);
    },
    300_000,
  );
}
