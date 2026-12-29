import path from "node:path";
import { compile, projectFiles, type BoundaryInfo } from "@lucent-lang/compiler";
import type { Invocation } from "../args.ts";
import { parsePlatforms } from "./build-check.ts";

export function run({ root, flags, out }: Invocation): number {
  const platforms = parsePlatforms(flags.platforms);
  if (typeof platforms === "string") {
    out.error(platforms);
    return 1;
  }
  const functions: BoundaryInfo[] = [];
  const result = compile(projectFiles(root), {
    root,
    ...(platforms ? { platforms } : {}),
    inspect: (info) => functions.push({ ...info, file: path.relative(root, info.file) }),
  });
  const views = (result.components ?? []).map((v) => ({
    id: v.id,
    registration: v.registration,
    source: v.source,
    platforms: Object.keys(v.platforms),
    props: v.props.map((p) => p.name),
    events: v.events.map((e) => e.name),
    commands: v.commands.map((c) => ({ name: c.name, kind: c.result.kind })),
  }));
  const permissions = result.androidPermissions ?? [];
  if (out.json)
    out.data({
      ok: result.ok,
      functions,
      views,
      permissions,
      diagnostics: result.diagnostics,
      warnings: result.warnings,
    });
  else {
    for (const f of functions)
      out.print(
        `${f.file}:${f.line} [${f.target}] ${f.async ? "async " : ""}${f.module}.${f.name}(${f.parameters.map((p) => p.name + " " + p.type + " " + p.conversion).join(", ")})`,
      );
    for (const view of views)
      out.print(
        `${view.id} [${view.platforms.join(", ")}]\n  props  ${view.props.join(", ")}\n  events  ${view.events.join(", ")}\n  commands  ${view.commands.map((c) => c.name + " " + c.kind).join(", ")}`,
      );
    for (const permission of permissions) out.print("Android permission  " + permission);
    for (const d of [...result.diagnostics, ...(result.warnings ?? [])])
      out.error(d.code + " " + d.message);
  }
  return result.ok ? 0 : 1;
}
