import type { cpp } from "@lucent-lang/codegen";
import ts from "typescript";
import type { CompileSession, LucentModule, LucentProgram } from "../program.ts";

interface Contribution {
  source: ts.SourceFile;
  namespace: string;
  imports: Contribution[];
  declarations: cpp.Decl[];
  definitions: cpp.Decl[];
}

const sessions = new WeakMap<CompileSession, Map<string, Map<string, Contribution>>>();

/**
 * Cache a complete, closed subset. Scalar functions contribute just two C++ lists.
 * An SDK unit, type registration, closure or mutable global would require replaying
 * additional effects, so a module touching any of those always takes the full path.
 */
function closed(m: LucentModule, deps: LucentModule[]): boolean {
  if (m.stub || m.declaration || !ts.isExternalModule(m.sourceFile)) return false;
  const names = new Set<string>();
  const scalar = (t?: ts.TypeNode) =>
    t?.kind === ts.SyntaxKind.NumberKeyword || t?.kind === ts.SyntaxKind.BooleanKeyword;
  let imports = 0;
  for (const s of m.sourceFile.statements) {
    if (ts.isImportDeclaration(s)) {
      const clause = s.importClause;
      const bindings = clause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings) || clause?.name || clause?.isTypeOnly)
        return false;
      for (const b of bindings.elements) names.add(b.name.text);
      imports++;
    } else if (
      ts.isFunctionDeclaration(s) &&
      s.name &&
      s.body &&
      !s.asteriskToken &&
      !s.typeParameters &&
      !s.modifiers?.some((mod) => mod.kind !== ts.SyntaxKind.ExportKeyword) &&
      scalar(s.type) &&
      !ts.getJSDocTags(s).length
    )
      names.add(s.name.text);
    else return false;
  }
  if (imports !== deps.length) return false;
  for (const s of m.sourceFile.statements) {
    if (!ts.isFunctionDeclaration(s)) continue;
    const locals = new Set<string>();
    for (const p of s.parameters) {
      if (
        !ts.isIdentifier(p.name) ||
        !scalar(p.type) ||
        p.initializer ||
        p.questionToken ||
        p.dotDotDotToken
      )
        return false;
      locals.add(p.name.text);
    }
    function safe(e: ts.Expression): boolean {
      if (ts.isIdentifier(e)) return locals.has(e.text);
      if (ts.isCallExpression(e))
        return (
          ts.isIdentifier(e.expression) &&
          names.has(e.expression.text) &&
          !e.questionDotToken &&
          !e.typeArguments &&
          e.arguments.every(safe)
        );
      if (ts.isParenthesizedExpression(e)) return safe(e.expression);
      if (ts.isBinaryExpression(e)) return safe(e.left) && safe(e.right);
      if (ts.isConditionalExpression(e))
        return safe(e.condition) && safe(e.whenTrue) && safe(e.whenFalse);
      if (ts.isPrefixUnaryExpression(e)) return safe(e.operand);
      return (
        ts.isNumericLiteral(e) ||
        e.kind === ts.SyntaxKind.TrueKeyword ||
        e.kind === ts.SyntaxKind.FalseKeyword
      );
    }
    for (const st of s.body!.statements) {
      if (ts.isReturnStatement(st) && st.expression && safe(st.expression)) continue;
      if (!ts.isVariableStatement(st) || st.modifiers) return false;
      for (const d of st.declarationList.declarations) {
        if (
          !ts.isIdentifier(d.name) ||
          !d.initializer ||
          !safe(d.initializer) ||
          (d.type && !scalar(d.type))
        )
          return false;
        locals.add(d.name.text);
      }
    }
  }
  return true;
}

/** Replacing a dependency's contribution invalidates every importer, even on a body-only edit. */
export function replay(
  lp: LucentProgram,
  edges: Map<LucentModule, LucentModule[]>,
  declarations: Map<LucentModule, cpp.Decl[]>,
  definitions: Map<LucentModule, cpp.Decl[]>,
) {
  const hits = new Set<LucentModule>();
  if (!lp.session) return { hits, finish() {} };
  const { session, key } = lp.session;
  const targets = sessions.get(session) ?? new Map<string, Map<string, Contribution>>();
  sessions.set(session, targets);
  const old = targets.get(key);
  const next = new Map<string, Contribution>();
  const seen = new Set<LucentModule>();
  function visit(m: LucentModule): Contribution | undefined {
    if (seen.has(m)) return next.get(m.file);
    seen.add(m);
    const deps = edges.get(m)!;
    if (!closed(m, deps)) return;
    const imports: Contribution[] = [];
    for (const dep of deps) {
      const entry = visit(dep);
      if (!entry) return;
      imports.push(entry);
    }
    const cached = old?.get(m.file);
    if (
      cached &&
      cached.source === m.sourceFile &&
      cached.namespace === m.ns &&
      cached.imports.length === imports.length &&
      imports.every((d, i) => d === cached.imports[i])
    ) {
      hits.add(m);
      declarations.get(m)!.push(...cached.declarations);
      definitions.get(m)!.push(...cached.definitions);
      next.set(m.file, cached);
      return cached;
    }
    const entry = {
      source: m.sourceFile,
      namespace: m.ns,
      imports,
      declarations: declarations.get(m)!,
      definitions: definitions.get(m)!,
    };
    next.set(m.file, entry);
    return entry;
  }
  lp.modules.forEach(visit);
  return {
    hits,
    finish(clean: boolean) {
      // Drop removed modules and never cache a partial lowering or suppress a diagnostic.
      if (clean) {
        for (const entry of next.values()) {
          entry.declarations = entry.declarations.slice();
          entry.definitions = entry.definitions.slice();
        }
        targets.set(key, next);
      } else targets.delete(key);
      session.replayed.set(
        key,
        [...hits].map((m) => m.name),
      );
    },
  };
}
