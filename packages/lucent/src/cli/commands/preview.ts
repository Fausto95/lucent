import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
import { compile } from "@lucent-lang/compiler";
import type { Invocation } from "../args.ts";

/** Trusted project code only. The timeout bounds accidental loops. A VM is not a security sandbox. */
export function preview(file: string, name: string, args: string): unknown {
  if (!file.endsWith(".lucent.ts") || /\.(android|ios)\.lucent\.ts$/.test(file))
    throw new Error("Choose a shared .lucent.ts file");
  if (!Array.isArray(JSON.parse(args))) throw new Error("Pass a JSON array of arguments");
  const source = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (
    sf.statements.some(
      (s) => ts.isImportDeclaration(s) || (ts.isExportDeclaration(s) && s.moduleSpecifier),
    )
  )
    throw new Error("Preview supports standalone shared logic without imports");
  const checked = compile([file]);
  if (!checked.ok) throw new Error(checked.diagnostics.map((d) => d.message).join("\n"));
  const js = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const code = `const exports=Object.create(null);\n${js}\n{
    const fn=exports[${JSON.stringify(name)}];
    if(typeof fn!=="function") throw new Error("Unknown exported function");
    const value=fn(...JSON.parse(${JSON.stringify(args)}));
    if(value && typeof value.then==="function") throw new Error("Choose a synchronous function");
    JSON.stringify(value);
  }`;
  const encoded = vm.runInNewContext(
    code,
    {},
    { filename: file, timeout: 1000, microtaskMode: "afterEvaluate" },
  );
  if (typeof encoded !== "string") throw new Error("Expected a JSON result");
  return JSON.parse(encoded);
}
export function run({ root, positionals, out }: Invocation): number {
  try {
    const [file, name, args = "[]"] = positionals;
    if (!file || !name || positionals.length > 3)
      throw new Error("Usage: lucent preview <file.lucent.ts> <export> '[args]'");
    const value = preview(path.resolve(root, file), name, args);
    if (out.json) out.data({ mode: "javascript", value });
    else out.print(JSON.stringify(value, null, 2));
    return 0;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (out.json) out.data({ error: message });
    else out.error(message);
    return 1;
  }
}
