import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { type Code, Codes, docsUrl, Explanations } from "./codes.ts";
import { CompileError, type Diagnostic, formatDiagnostic, toDiagnostic } from "./diagnostics.ts";
import { emitProgram, type EmitResult } from "./emit/index.ts";
import {
  conformanceErrors,
  declarationErrors,
  inUntypedPlatformCode,
  planModules,
  platformScopes,
  type Target,
} from "./platforms.ts";
import {
  builtinSdkModuleOf,
  type CompileSession,
  createLucentProgram,
  findLucentFiles,
  type LucentModule,
  type LucentProgram,
  moduleNameOf,
  platformOf,
  projectFiles,
  type ReadSource,
  sdkModuleOf,
  usesPlatforms,
} from "./program.ts";
import { sdkAvailable, type UsedSymbol } from "@lucent-lang/bindgen";
import { type Platform, PLATFORMS, platformSdkTyped, type SdkOptions } from "./sdk/schema.ts";
import type { ExtensionBinding } from "./extensions/bind.ts";
import { bindExtensions } from "./extensions/bind.ts";
import { extensionDts } from "./extensions/dts.ts";
import { withSourceRoot } from "./lowering/source.ts";
import { resolveNative } from "./package-config.ts";
import { readPackageNative } from "./package-schema.ts";
import { fileHashes } from "./package-files.ts";
import {
  appPackage,
  ignoreCompatible,
  incompatibility,
  type LucentPackage,
  lucentPackageOf,
  nativePackages,
} from "./packages.ts";
import {
  type AppExtensionCode,
  compileContext,
  currentCompile,
  runInCompile,
} from "./compile-context.ts";
import { sdkUsesOf } from "./sdk/usage.ts";
import { analyzeViews, hasComponentModules } from "./ui/analyze.ts";
import { ts as js } from "@lucent-lang/codegen";
import type { ComponentDescription, ViewType } from "./ui/contract.ts";
import { componentDeclarations } from "./ui/proxy.ts";
import { mergeComponents, type TargetComponents } from "./ui/merge.ts";
import { twinProblems, webTwins } from "./web-twins.ts";

export {
  Codes,
  docsUrl,
  Explanations,
  type Code,
  type Example,
  type Explanation,
} from "./codes.ts";
export { formatDiagnostic, type Diagnostic } from "./diagnostics.ts";
export { type BuildIdentity, identityScript, RUNTIME_ABI } from "./emit/identity.ts";
export { moduleNamespace } from "./types.ts";
export { twinOf, WEB_TWIN, webTwins } from "./web-twins.ts";
export {
  CompileSession,
  findLucentFiles,
  moduleNameOf,
  platformOf,
  projectFiles,
  usesPlatforms,
  coreJsPath,
  coreTypesPath,
  type ReadSource,
} from "./program.ts";
export { closesPodspec, libraryBuildGradle, withPodDependencies } from "./native-build-files.ts";
export { fileHashes, type FileHashes, inNativePackage } from "./package-files.ts";
export { projectHashes, projectSdk, SCHEMA_SET_DIR } from "./project-sdk.ts";
export { coverage as sdkCoverage, type Coverage as SdkCoverage } from "@lucent-lang/bindgen";
export {
  jsxToolkits,
  toolkitModules,
  toolkitModuleText,
  toolkitsFrom,
} from "./ui/toolkit-modules.ts";
export { viewCoverage, type ViewCoverage } from "./ui/view-coverage.ts";
export {
  LUCENT_EXTENSION,
  appPackage,
  lucentPackages,
  nativePackages,
  ignoreCompatible,
  incompatibility,
  lucentVersion,
  satisfies,
  type LucentPackage,
} from "./packages.ts";
export { currentReads, currentRealpaths, foundFile, readsKey } from "./reads.ts";
export {
  EXTENSION_FIELDS,
  PACKAGE_FIELDS,
  resolveNative,
  type ExtensionDeclaration,
  type ExtensionInput,
  type ResolvedExtension,
  type Agreed,
  type From,
  type PackagePath,
  type NativeInputs,
  type PackageNative,
  type PlistValue,
  type ResolvedNative,
} from "./package-config.ts";
export type { EmitResult } from "./emit/index.ts";
export {
  VIEW_CONTRACT_VERSION,
  type CommandDescription,
  type CommandResult,
  type ComponentDescription,
  type EventDelivery,
  type EventDescription,
  type PlatformBinding,
  type ViewField,
  type ViewType,
} from "./ui/contract.ts";
export type { Target } from "./platforms.ts";
export type { SdkOptions } from "./sdk/schema.ts";
export type {
  Platform,
  SdkCallable,
  SdkClassSchema,
  SdkEnumSchema,
  SdkMethodSchema,
  SdkModuleSchema,
  SdkParam,
  SdkPropertySchema,
} from "./sdk/schema.ts";
export { sdkDts } from "./sdk/dts.ts";
export {
  bindExtensions,
  forgetExtensionHeaders,
  type ExtensionBinding,
  type FunctionBinding,
  type HandleBinding,
} from "./extensions/bind.ts";
export { extensionDts } from "./extensions/dts.ts";
export {
  checkRecord,
  type CheckRecord,
  deferredLibraryGradle,
  inputsKey,
  packagePods,
  POD_INSTALL_RECORD,
  podSourcesDigest,
  upToDate,
  writeNativePackage,
  writeWhole,
  runtimeDir,
  type WriteResult,
} from "./native-package.ts";
export {
  cachedModules,
  extractionCount,
  forgetLoadedSdks,
  sdkNames,
  podsSearchPaths,
  prefetch as prefetchSdk,
  sdkAvailable,
} from "@lucent-lang/bindgen";
export { sdkDeclarations, sdkModule, sdkModules } from "./sdk/modules.ts";

export interface CompileResult extends EmitResult {
  ok: boolean;
  /**
   * Each iOS app extension built (decision 0124), whose files are under
   * `ios-extensions/<name>/`: the Apple frameworks its code uses.
   */
  appExtensions?: Record<string, { frameworks: string[] }>;
  /** The SDK symbols the code uses, sorted by key; absent when the compile failed. */
  sdkUses?: UsedSymbol[];
  /** Every file the compile read from disk, with what it found there (see currentReads). */
  read: ReadonlyMap<string, string>;
  /** Every path resolution followed links from, with where it led (see currentRealpaths). */
  realpaths: ReadonlyMap<string, string>;
}

/** What a program, or each target's, compiles to: compile() adds the files they read. */
type Compiled = Omit<CompileResult, "read" | "realpaths">;

export type { BoundaryInfo } from "./compile-context.ts";
export interface CompileOptions {
  /** Observe actual conversions chosen by the binding emitter, without changing output. */
  inspect?: (info: import("./compile-context.ts").BoundaryInfo) => void;
  /**
   * Targets to generate code for when the project has platform modules
   * (`*.ios.lucent.ts`, `*.android.lucent.ts`); each gets a complete set of
   * files under `<target>/`. Default: the platforms whose SDK is installed
   * (all of them when none is, so the diagnostics say what is missing).
   */
  platforms?: Target[];
  /** Unsaved editor text, for files that differ from disk. */
  readSource?: ReadSource;
  /** Where the platform SDKs are, and the schema cache (default: the installed SDKs, ~/.cache/lucent). */
  sdk?: SdkOptions;
  /** The native extensions `lucent:ext/<name>` imports, bound (bindExtensions). */
  extensions?: readonly ExtensionBinding[];
  /**
   * What the last compile with this session kept (editors and watchers
   * check again and again): each target's program, which the next one
   * reuses, so only what changed is parsed and checked again.
   */
  session?: CompileSession;
  /**
   * Platforms whose SDK imports resolve only later (Android's, from the
   * app's dependencies, which its Gradle build resolves). They are not
   * targets (asking for one throws), and the other targets' programs leave
   * their code untyped, as for a platform whose SDK is not installed: their
   * own build checks it.
   */
  deferred?: Platform[];
  /**
   * The project's directory: `#line` directives, error sites and trace
   * sites name sources relative to it (default: the working directory).
   */
  root?: string;
}

/** Compiles `*.lucent.ts` files to C++ sources and JS proxies. */
export function compile(files: string[], options: CompileOptions = {}): CompileResult {
  return compileProject(files, options, false);
}

function compileProject(
  files: string[],
  options: CompileOptions,
  diagnosticsOnly: boolean,
): CompileResult {
  const deferred = options.deferred ?? [];
  const targeted = deferred.filter((p) => options.platforms?.includes(p));
  if (targeted.length)
    throw new Error(`deferred platforms cannot be targets: ${targeted.join(", ")}`);

  // The modules the files' packages create at launch, and LUCENT3015 for a name that is none.
  const launch = launchModules(files, options.root);
  // The modules of each app extension's code, and LUCENT3019 for a name that is none.
  const appExtensions = appExtensionModules(files, options.root);

  // This compile's own options and records: another compile in the process (an editor's check
  // while `lucent dev` builds) has its own.
  const context = compileContext({
    ...(options.inspect ? { inspect: options.inspect } : {}),
    diagnosticsOnly,
    ...(options.sdk ? { sdk: options.sdk } : {}),
    deferred,
    ...(options.extensions ? { extensions: options.extensions } : {}),
    launch: launch.modules,
    appExtensions: appExtensions.modules,
  });
  const result = runInCompile(context, () =>
    withSourceRoot(options.root, () => compileWith(files, options)),
  );
  // The modules' web twins (decision 0133): TypeScript, checked against the modules' exports.
  const twins = runInCompile(context, () => twinProblems(webTwins(files), options.readSource));
  const [read, realpaths, uses] = [context.reads, context.realpaths, sdkUsesOf(context)];

  if (options.session) {
    options.session.reads = new Map(read);
    options.session.realpaths = new Map(realpaths);
  }

  if (launch.problems.length || appExtensions.problems.length || twins.length) {
    result.ok = false;
    result.diagnostics.push(...launch.problems, ...appExtensions.problems, ...twins);
  }

  // The Lucent packages of the files whose `compatible` range leaves this Lucent out.
  const incompatible = packageProblems(files);
  const ignored = ignoreCompatible();
  if (incompatible.length && !ignored) {
    result.ok = false;
    result.diagnostics.push(...incompatible);
  } else if (incompatible.length)
    (result.warnings ??= []).push(
      ...incompatible.map((d) => ({ ...d, severity: "warning" as const })),
    );

  // Every extension's declarations, for editors and tsc: what an import resolves to.
  const types = new Map(result.types ?? []);
  for (const ext of options.extensions ?? []) types.set(`ext/${ext.name}.d.ts`, extensionDts(ext));

  return {
    ...result,
    ...(types.size ? { types } : {}),
    ...(result.ok ? { sdkUses: uses } : {}),
    diagnostics: result.diagnostics.map(explained),
    warnings: (result.warnings ?? []).map(explained),
    read,
    realpaths,
  };
}

/** LUCENT3014 for each Lucent package of `files` this Lucent is outside the range of, at its package.json. */
function packageProblems(files: readonly string[]): Diagnostic[] {
  const seen = new Set<string>();
  const out: Diagnostic[] = [];

  for (const f of files) {
    const pkg = lucentPackageOf(f);
    if (!pkg || seen.has(pkg.dir)) continue;
    seen.add(pkg.dir);

    const why = incompatibility(pkg);
    if (why)
      out.push({
        code: Codes.IncompatiblePackage,
        message: why,
        file: path.join(pkg.dir, "package.json"),
      });
  }

  return out;
}

/**
 * The modules the Lucent packages of `files` create at launch (lucent.json's
 * `launch`), by name, and LUCENT3015 for each listed path that is no module
 * of its package. A lucent.json that fails its check counts none: the
 * build reports it.
 */
function launchModules(
  files: readonly string[],
  root?: string,
): { modules: string[]; problems: Diagnostic[] } {
  const names = new Set(files.map(moduleNameOf));
  const seen = new Set<string>();
  const modules = new Set<string>();
  const problems: Diagnostic[] = [];

  // The app's own lucent.json names its modules as they are named: without a package.
  const app = root ? appPackage(root) : undefined;
  let own: string[] | undefined;
  try {
    own = app && readPackageNative(app)?.launch;
  } catch {
    own = undefined;
  }
  for (const listed of own ?? []) {
    if (names.has(listed)) modules.add(listed);
    else
      problems.push({
        code: Codes.UnknownLaunchModule,
        message: `the app's lucent.json's launch lists "${listed}", but the app has no module ${listed}`,
        file: path.join(app!.dir, "lucent.json"),
      });
  }

  for (const f of files) {
    const pkg = lucentPackageOf(f);
    if (!pkg || seen.has(pkg.dir)) continue;
    seen.add(pkg.dir);

    let launch: string[] | undefined;
    try {
      launch = readPackageNative(pkg)?.launch;
    } catch {
      continue;
    }

    for (const listed of launch ?? []) {
      const name = `${pkg.name}/${listed}`;
      if (names.has(name)) modules.add(name);
      else
        problems.push({
          code: Codes.UnknownLaunchModule,
          message: `lucent.json's launch lists "${listed}", but ${pkg.name} has no module ${name}`,
          file: path.join(pkg.dir, "lucent.json"),
        });
    }
  }

  return { modules: [...modules].sort(), problems };
}

/**
 * The modules of the code each iOS app extension of the files' packages
 * names (lucent.json's `ios.appExtensions`: its `class`, `provider` and
 * `body`), by extension, and LUCENT3019 for each module that is none of its
 * package's. A lucent.json that fails its check counts none: the build
 * reports it.
 */
function appExtensionModules(
  files: readonly string[],
  root?: string,
): { modules: Map<string, AppExtensionCode>; problems: Diagnostic[] } {
  const names = new Set(files.map(moduleNameOf));
  const modules = new Map<string, AppExtensionCode>();
  const problems: Diagnostic[] = [];

  const read = (pkg: LucentPackage) => {
    try {
      return readPackageNative(pkg)?.ios?.appExtensions ?? [];
    } catch {
      return [];
    }
  };
  const named = (pkg: LucentPackage, prefix: string) => {
    for (const e of read(pkg)) {
      const roots = new Set<string>();
      const named: Partial<Record<"class" | "provider" | "body", string>> = {};
      for (const field of ["class", "provider", "body"] as const) {
        const code = e[field];
        if (code === undefined) continue;
        const name = `${prefix}${code.split("#")[0]!}`;
        named[field] = `${prefix}${code}`;
        if (names.has(name)) roots.add(name);
        else
          problems.push({
            code: Codes.UnknownExtensionCode,
            message: `lucent.json's ios.appExtensions ${e.name} names ${code}, but ${pkg.app ? "the app" : pkg.name} has no module ${name}`,
            file: path.join(pkg.dir, "lucent.json"),
          });
      }
      const gallery = {
        ...(e.displayName !== undefined ? { displayName: e.displayName } : {}),
        ...(e.description !== undefined ? { description: e.description } : {}),
        ...(e.families !== undefined ? { families: e.families } : {}),
      };
      // The app's declaration of a name replaces a package's (resolveNative).
      if (pkg.app || !modules.has(e.name))
        modules.set(e.name, {
          kind: e.kind,
          modules: [...roots].sort(),
          ...named,
          ...(Object.keys(gallery).length ? { gallery } : {}),
        });
    }
  };

  const seen = new Set<string>();
  for (const f of files) {
    const pkg = lucentPackageOf(f);
    if (!pkg || seen.has(pkg.dir)) continue;
    seen.add(pkg.dir);
    named(pkg, `${pkg.name}/`);
  }
  // The app's own lucent.json names its modules as they are named: without a package.
  const app = root ? appPackage(root) : undefined;
  if (app) named(app, "");

  return { modules, problems };
}

/**
 * The files of each app extension's build (decision 0124): the program of
 * the modules its code reaches through its imports, from those its
 * declaration names (the compile context's), compiled for iOS. A module of
 * a platform without an iOS file compiles its declaration as stubs, as in
 * the app's program.
 */
function appExtensionBuilds(
  lp: LucentProgram,
  options: CompileOptions,
): [
  string,
  { files: ReadonlyMap<string, string>; diagnostics: Diagnostic[]; frameworks: string[] },
][] {
  const roots = new Map(
    [...(currentCompile()?.appExtensions ?? [])].map(([name, code]) => [name, code.modules]),
  );
  const byFile = new Map<ts.SourceFile, LucentModule>();
  for (const m of lp.modules) {
    byFile.set(m.sourceFile, m);
    if (m.declaration) byFile.set(m.declaration, m);
  }
  // The Lucent modules a module's code imports.
  const imported = (m: LucentModule): LucentModule[] =>
    m.sourceFile.statements.flatMap((s) => {
      if (!ts.isImportDeclaration(s) && !ts.isExportDeclaration(s)) return [];
      const spec = s.moduleSpecifier;
      const target = spec && lp.checker.getSymbolAtLocation(spec)?.valueDeclaration;
      const found = target && ts.isSourceFile(target) ? byFile.get(target) : undefined;
      return found && found !== m ? [found] : [];
    });

  const out: [
    string,
    { files: ReadonlyMap<string, string>; diagnostics: Diagnostic[]; frameworks: string[] },
  ][] = [];
  for (const [name, names] of [...roots].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const reached = new Set<LucentModule>();
    const visit = (m: LucentModule): void => {
      if (reached.has(m)) return;
      reached.add(m);
      imported(m).forEach(visit);
    };
    for (const m of lp.modules) if (names.includes(m.name)) visit(m);
    if (!reached.size) continue;

    const modules = [...reached];
    const stubs = modules.filter((m) => m.stub).map((m) => m.file);
    const references = modules.flatMap((m) => (m.declaration ? [m.declaration.fileName] : []));
    const built = compileOnce(
      createLucentProgram(
        modules.map((m) => m.file),
        options.readSource,
        "ios",
        { references, stubs, appExtension: name },
      ),
      references,
    );
    out.push([
      name,
      { files: built.files, diagnostics: built.diagnostics, frameworks: built.frameworks ?? [] },
    ]);
  }
  return out;
}

/**
 * What an app extension's build keeps (decision 0124): the modules' units,
 * the entry points and their Swift, the shims; not the JSI units, nor
 * views, which need React Native.
 */
function inAppExtension(file: string): boolean {
  return (
    !file.startsWith("views/") &&
    file !== "lucent_bindings.cpp" &&
    file !== "lucent_identity.cpp" &&
    !/\.(js|d\.ts)$/.test(file)
  );
}

/** The session part of a program's options: its target's program to reuse, under `key`. */
function sessionFor(
  options: CompileOptions,
  key: string,
): { session?: { session: CompileSession; key: string } } {
  return options.session ? { session: { session: options.session, key } } : {};
}

/** A diagnostic with its code's usual fix, unless it names its own, and where the code is explained. */
function explained(d: Diagnostic): Diagnostic {
  const e = Explanations[d.code as Code] as (typeof Explanations)[Code] | undefined;
  return e ? { ...d, fix: d.fix ?? e.fix, docs: docsUrl(d.code) } : d;
}

function compileWith(files: string[], options: CompileOptions): Compiled {
  const plan = planModules(files);
  // Shared modules that branch on the platform are compiled per target too.
  const branching = plan.shared.some((f) => usesPlatforms(f, options.readSource));
  if (!plan.platformModules.length && !plan.diagnostics.length && !branching)
    return compileOnce(
      createLucentProgram(files, options.readSource, undefined, sessionFor(options, "program")),
    );

  const out: Compiled = {
    files: new Map(),
    proxies: new Map(),
    diagnostics: [...plan.diagnostics],
    ok: false,
  };
  const declarations = plan.platformModules.map((pm) => pm.declaration!);
  const installed = PLATFORMS.filter(
    (p) => sdkAvailable(p, options.sdk) && !options.deferred?.includes(p),
  );
  const components: TargetComponents[] = [];
  for (const target of options.platforms ?? (installed.length ? installed : PLATFORMS)) {
    let result: Compiled;
    if (target === "host") {
      result = compileOnce(
        createLucentProgram([...plan.shared, ...declarations], options.readSource, undefined, {
          stubs: declarations,
          ...sessionFor(options, target),
        }),
        declarations,
        target,
      );
    } else {
      // A platform module without this target's file compiles its declaration as stubs,
      // as the host does: each export throws, or rejects.
      const present = plan.platformModules.filter((pm) => pm.implementations[target]);
      const stubbed = plan.platformModules
        .filter((pm) => !pm.implementations[target])
        .map((pm) => pm.declaration!);
      const impls = present.map((pm) => pm.implementations[target]!);
      const lp = createLucentProgram(
        [...plan.shared, ...impls, ...stubbed],
        options.readSource,
        target,
        {
          references: present.map((pm) => pm.declaration!),
          stubs: stubbed,
          ...sessionFor(options, target),
        },
      );
      result = compileOnce(lp, declarations);
      collectTypes(lp, (out.types ??= new Map()));
      // Each iOS app extension: a second build of the code it reaches, without React Native
      // (decision 0124).
      if (target === "ios" && result.ok)
        for (const [name, built] of appExtensionBuilds(lp, options)) {
          out.diagnostics.push(...built.diagnostics);
          for (const [file, content] of built.files)
            if (inAppExtension(file)) out.files.set(`ios-extensions/${name}/${file}`, content);
          if (built.files.size) (out.appExtensions ??= {})[name] = { frameworks: built.frameworks };
        }
    }
    out.diagnostics.push(...result.diagnostics);
    (out.warnings ??= []).push(...(result.warnings ?? []));
    if (result.ok) components.push({ target, components: result.components ?? [] });
    for (const [name, content] of result.files) out.files.set(`${target}/${name}`, content);
    for (const [name, proxy] of result.proxies) out.proxies.set(name, proxy);
    // Ada is in the native package once any target's code makes a URL.
    if (result.urls) out.urls = true;
    if (result.identity) {
      const identity = (out.identity ??= { ...result.identity, programs: {}, apis: {} });

      Object.assign(identity.programs, result.identity.programs);
      Object.assign(identity.apis, result.identity.apis);
    }
    if (target === "ios") {
      out.frameworks = result.frameworks;
      out.pods = result.pods;
      out.appDelegateEvents = result.appDelegateEvents;
      out.swiftPackages = result.swiftPackages;
    }
    if (target === "android") {
      out.java = result.java;
      out.javaKeep = result.javaKeep;
      out.kotlin = result.kotlin;
      out.compose = result.compose;
      out.fragments = result.fragments;
      out.androidPermissions = result.androidPermissions;
    }
  }
  // Targets that failed have no descriptions to compare.
  if (!out.diagnostics.length) {
    const merged = mergeComponents(components);

    out.diagnostics.push(...merged.diagnostics);
    if (merged.components.length) out.components = merged.components;
    if (merged.components.length) {
      out.componentTypes = componentTypeFiles(merged.components);
      out.componentModules = componentModuleFiles(merged.components, [
        ...plan.shared,
        ...declarations,
      ]);
      const instances = instanceModuleFiles(merged.components, [...plan.shared, ...declarations]);
      if (instances.size) out.instanceModules = instances;
    }
  }
  out.diagnostics = dedupe(out.diagnostics);
  out.warnings = dedupe(out.warnings ?? []);
  out.ok = out.diagnostics.length === 0;
  if (!out.ok) {
    out.files.clear();
    out.proxies.clear();
    delete out.identity;
  }
  return out;
}

/** The lucent:* declarations a platform program loaded (imports and what they reference). */
function collectTypes(lp: LucentProgram, into: Map<string, string>): void {
  // Another target's program may hold a module by its names only (its JSX runtime names
  // UIView): a full declaration, from a program that imports the module, wins.
  const namesOnly = (text: string | undefined) => text?.startsWith("// Names only:") ?? true;

  for (const sf of lp.program.getSourceFiles()) {
    const sdk = sdkModuleOf(sf);
    const file = sdk && `${sdk.platform}/${sdk.module}.d.ts`;
    if (file && (namesOnly(into.get(file)) || !namesOnly(sf.text))) into.set(file, sf.text);
    const builtin = builtinSdkModuleOf(sf);
    if (builtin) into.set(`${builtin.slice("lucent:".length)}.d.ts`, sf.text);
  }
}

function compileOnce(
  lp: ReturnType<typeof createLucentProgram>,
  declarations: string[] = [],
  target?: Target,
): Compiled {
  let result: Compiled;
  try {
    result = compileChecked(lp, declarations, target);
  } catch (e) {
    // Lowering outside a guarded unit: still a diagnostic, never a crash.
    if (!(e instanceof CompileError)) throw e;
    result = { files: new Map(), proxies: new Map(), diagnostics: [toDiagnostic(e)], ok: false };
  }
  if (result.ok) return result;
  // Several passes may lower the same failing node; a failed compile has no output.
  return {
    ...result,
    files: new Map(),
    proxies: new Map(),
    diagnostics: dedupe(result.diagnostics),
  };
}

function compileChecked(
  lp: ReturnType<typeof createLucentProgram>,
  declarations: string[],
  target: Target | undefined,
): Compiled {
  const untyped = PLATFORMS.filter((p) => p !== lp.platform && !platformSdkTyped(p));
  const checks = [
    ...lp.diagnostics.filter((d) => !inUntypedPlatformCode(lp, d, untyped)),
    ...declarations.flatMap((d) => declarationErrors(lp, d)),
    // A split module's declaration (the host's stub) names each platform's types, in no code.
    ...lp.modules
      .filter((m) => !platformOf(m.file) && !m.stub)
      .flatMap((m) => platformScopes(lp.checker, m.sourceFile).errors),
  ];
  // Stop at TypeScript errors: the checker's types are unreliable past them.
  if (checks.length)
    return { files: new Map(), proxies: new Map(), diagnostics: checks, ok: false };
  const conformance = conformanceErrors(lp);
  if (conformance.length)
    return { files: new Map(), proxies: new Map(), diagnostics: conformance, ok: false };
  // Components are described, not emitted as module functions.
  const views = hasComponentModules(lp) ? analyzeViews(lp) : undefined;
  if (views?.diagnostics.length)
    return { files: new Map(), proxies: new Map(), diagnostics: views.diagnostics, ok: false };

  // An app extension's build has no views: they need React Native (decision 0124).
  const fabric =
    views?.components.length && lp.appExtension === undefined ? views.components : undefined;
  const { identity, ...result } = emitProgram(
    lp,
    target,
    views?.declarations,
    fabric,
    fabric ? views?.setups : undefined,
    views?.mainState,
    views?.widgets,
  );
  const ok = result.diagnostics.length === 0;
  const components = views?.components.length ? { components: views.components } : {};

  return { ...result, ...components, ...(ok ? { identity } : {}), ok };
}

/** Each module's components' React-facing declarations. */
function componentTypeFiles(components: readonly ComponentDescription[]): Map<string, string> {
  const out = new Map<string, string>();

  for (const name of [...new Set(components.map((c) => c.jsModule))].sort())
    out.set(
      name,
      js.printUnit(componentDeclarations(components.filter((c) => c.jsModule === name))),
    );

  return out;
}

/** The file JavaScript imports for each module with components, among the non-platform `files`. */
function componentModuleFiles(
  components: readonly ComponentDescription[],
  files: readonly string[],
): Map<string, string> {
  const modules = new Set(components.map((c) => c.jsModule));

  return new Map(
    files
      .map((file) => [moduleNameOf(file), path.resolve(file)] as const)
      .filter(([name]) => modules.has(name)),
  );
}

/** The file of each module, among the non-platform `files`, whose classes components' props take instances of. */
function instanceModuleFiles(
  components: readonly ComponentDescription[],
  files: readonly string[],
): Map<string, string> {
  const modules = new Set<string>();
  const visit = (t: ViewType): void => {
    if (t.k === "instance") modules.add(t.module);
    else if (t.k === "nullable") visit(t.inner);
    else if (t.k === "array") visit(t.element);
    else if (t.k === "object") t.fields.forEach((f) => visit(f.type));
  };

  for (const c of components) for (const p of c.props) visit(p.type);

  return new Map(
    files
      .map((file) => [moduleNameOf(file), path.resolve(file)] as const)
      .filter(([name]) => modules.has(name)),
  );
}

/** The same problem, reported by the program of each target, once. */
function dedupe(ds: Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return ds.filter((d) => {
    const key = `${d.code}|${d.file}|${d.line}|${d.column}|${d.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Diagnostics for editors: checks `files` (the project's `*.lucent.ts`
 * modules) as `compile` does, reading unsaved text through `readSource`.
 */
export function checkSources(
  files: string[],
  readSource?: ReadSource,
  options: {
    extensions?: readonly ExtensionBinding[];
    sdk?: SdkOptions;
    session?: CompileSession;
  } = {},
): Diagnostic[] {
  const r = compileProject(files, { readSource, ...options }, true);
  return [...r.diagnostics, ...(r.warnings ?? [])];
}

/**
 * The native extensions of the Lucent packages `root` depends on, bound;
 * none when they cannot be (the build reports why): for editors, whose
 * checks should not fail on what the build explains.
 */
export function projectExtensions(root: string): ExtensionBinding[] {
  // The build's file hashes, by their stats: a check re-reads only what changed.
  const hashes = fileHashes(path.join(root, ".lucent/file-hashes.json"));

  try {
    const bound = bindExtensions(resolveNative(nativePackages(root), { hashes }).extensions);
    hashes.save();
    return bound;
  } catch {
    return [];
  }
}

/**
 * The files of `files` (an editor's project) that `lucent build` compiles
 * in `root`: not those of a Lucent package inside the app that the app
 * does not depend on. All of them when root's packages cannot be resolved
 * (the build reports why).
 */
export function filesInBuild(root: string, files: readonly string[]): string[] {
  let built: Set<string>;
  try {
    built = new Set(projectFiles(root).map((f) => fs.realpathSync(f)));
  } catch {
    return [...files];
  }

  return files.filter((f) => fs.existsSync(f) && built.has(fs.realpathSync(f)));
}

export function compileDirectory(root: string): CompileResult {
  return compile(findLucentFiles(root));
}

export function report(diagnostics: Diagnostic[]): string {
  return diagnostics.map(formatDiagnostic).join("\n");
}
