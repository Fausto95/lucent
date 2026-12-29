/**
 * What one compile works with and records: the SDK locations and the
 * platforms whose imports are deferred, the native extensions it binds,
 * the modules created at launch, the code each app extension runs,
 * the files it reads (reads.ts) and the SDK symbols it uses (sdk/usage.ts).
 *
 * Each compile has its own context, so two compiles in one process (the
 * editor plugin's checks and `lucent dev`'s builds) never see each other's
 * options or records. The compiler host of a program holds its compile's
 * context explicitly; code deeper in the compiler reads the context of the
 * compile it runs in (`currentCompile`), which `runInCompile` scopes to
 * the call, synchronous or not.
 *
 * Without TypeScript or the compiler's other modules: reads.ts, which
 * lucent doctor loads alone, uses it.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { Platform, SdkOptions, UsedSymbol } from "@lucent-lang/bindgen";
import type { ExtensionBinding } from "./extensions/bind.ts";

/** The Lucent code an app extension names (decision 0124). */
export interface AppExtensionCode {
  kind: string;
  /** The modules of its code, by name. */
  modules: readonly string[];
  /** A notification service or share extension's principal class, as `<module>#<Class>`. */
  class?: string;
  /** A widget's provider, as `<module>#<Class>`. */
  provider?: string;
  /** A widget's body, as `<module>#<function>`. */
  body?: string;
  /** A widget's name, description and families in the widget gallery, as lucent.json gives them. */
  gallery?: { displayName?: string; description?: string; families?: readonly string[] };
}

export interface BoundaryInfo {
  module: string;
  name: string;
  file: string;
  line: number;
  target: string;
  async: boolean;
  parameters: { name: string; type: string; conversion: "borrow" | "copy" | "convert" }[];
}

export interface CompileContext {
  readonly inspect?: (info: BoundaryInfo) => void;
  /** Editor queries consume diagnostics only. */
  readonly diagnosticsOnly: boolean;
  /** Where the platform SDKs are, and the schema cache. */
  readonly sdk: SdkOptions;
  /** Platforms whose SDK imports resolve only later: other programs leave their code untyped. */
  readonly deferred: readonly Platform[];
  /** The native extensions `lucent:ext/<name>` imports. */
  readonly extensions: readonly ExtensionBinding[];
  /** The modules created at app launch (their packages' lucent.json `launch`), by name. */
  readonly launch: readonly string[];
  /**
   * Each iOS app extension (lucent.json's `ios.appExtensions`, decision
   * 0124) → the code it names: its modules, by name (what it reaches starts
   * there), and its class, provider and body as `<module>#<name>`.
   */
  readonly appExtensions: ReadonlyMap<string, AppExtensionCode>;
  /** Each file read, with what was found there (reads.ts). */
  readonly reads: Map<string, string>;
  /** Each path resolution followed links from, with where it led. */
  readonly realpaths: Map<string, string>;
  /** The SDK symbols binding plans accepted a use of, by key (sdk/usage.ts). */
  readonly sdkUses: Map<string, UsedSymbol>;
}

/** A context of its own: options as given, nothing recorded yet. */
export function compileContext(
  options: {
    inspect?: (info: BoundaryInfo) => void;
    diagnosticsOnly?: boolean;
    sdk?: SdkOptions;
    deferred?: readonly Platform[];
    extensions?: readonly ExtensionBinding[];
    launch?: readonly string[];
    appExtensions?: ReadonlyMap<string, AppExtensionCode>;
  } = {},
): CompileContext {
  return {
    ...(options.inspect ? { inspect: options.inspect } : {}),
    diagnosticsOnly: options.diagnosticsOnly ?? false,
    sdk: { ...options.sdk },
    deferred: options.deferred ?? [],
    extensions: options.extensions ?? [],
    launch: options.launch ?? [],
    appExtensions: options.appExtensions ?? new Map(),
    reads: new Map(),
    realpaths: new Map(),
    sdkUses: new Map(),
  };
}

const current = new AsyncLocalStorage<CompileContext>();

/** Runs `f` in compile context `context`: what it calls reads its options and records into it. */
export function runInCompile<T>(context: CompileContext, f: () => T): T {
  return current.run(context, f);
}

/** The context of the compile running, if any. */
export function currentCompile(): CompileContext | undefined {
  return current.getStore();
}
