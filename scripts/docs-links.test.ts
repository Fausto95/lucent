import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vite-plus/test";

it("keeps repository links in contributor guides and website pages resolvable", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const files = execFileSync("git", ["ls-files", "-z", "--", "*.md", "*.mdx"], {
    cwd: root,
    encoding: "utf8",
  });
  const missing: string[] = [];
  const github = "https://github.com/Fausto95/lucent/blob/main/";
  for (const file of files.split("\0")) {
    if (!file || file.includes("third_party/") || file.startsWith(".changeset/")) continue;
    const source = fs.readFileSync(path.join(root, file), "utf8");
    for (const [, href] of source.matchAll(/\]\(([^ )#\n]+)(?:#[^ )\n]*)?\)/g)) {
      const target = href!;
      const dest = target.startsWith(github)
        ? path.join(root, target.slice(github.length))
        : /^(?:\/|\w+:)/.test(target)
          ? undefined
          : path.resolve(root, path.dirname(file), target);
      if (dest && !fs.existsSync(dest)) missing.push(file + " → " + target);
    }
  }
  expect(missing).toEqual([]);
});
