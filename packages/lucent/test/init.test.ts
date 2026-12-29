import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { addExpoPlugin, applyGradleTask, GRADLE_LINES, wrapMetro } from "../src/cli/init/patch.ts";
import { planInit } from "../src/cli/init/plan.ts";
import { withLucentTsconfig, withVscodeSettings } from "../src/cli/tsconfig.ts";
import { runLucent } from "./run-to-exit.ts";

function lucent(root: string, ...args: string[]) {
  const r = runLucent(["init", ...args, "--root", root], {
    env: { ...process.env, NO_COLOR: "1" },
  });
  return { status: r.status, out: r.stdout + r.stderr };
}

function write(root: string, files: Record<string, string>): string {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  return root;
}

/** Every file of the project, for comparing runs. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules") continue;
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else out[path.relative(root, f)] = fs.readFileSync(f, "utf8");
    }
  };
  walk(root);
  return out;
}

/** What `npx @react-native-community/cli init` makes, as far as Lucent is concerned. */
function bareApp(): string {
  return write(fs.mkdtempSync(path.join(os.tmpdir(), "lucent-init-bare-")), {
    "package.json": JSON.stringify(
      { name: "Bare", dependencies: { react: "19.3.0", "react-native": "0.88.0" } },
      null,
      2,
    ),
    "package-lock.json": "{}\n",
    "metro.config.js":
      "const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');\n\n/**\n * Metro configuration\n */\nconst config = {};\n\nmodule.exports = mergeConfig(getDefaultConfig(__dirname), config);\n",
    "tsconfig.json": '{\n  "extends": "@react-native/typescript-config"\n}\n',
    "android/app/build.gradle":
      'apply plugin: "com.android.application"\napply plugin: "org.jetbrains.kotlin.android"\napply plugin: "com.facebook.react"\n\nreact {\n  autolinkLibrariesWithApp()\n}\n',
    "ios/Podfile": "platform :ios, min_ios_version_supported\n",
    ".gitignore": "node_modules/\n",
  });
}

/** What `npx create-expo-app` makes, as far as Lucent is concerned. */
function expoApp(): string {
  return write(fs.mkdtempSync(path.join(os.tmpdir(), "lucent-init-expo-")), {
    "package.json": JSON.stringify(
      {
        name: "expo-app",
        main: "expo-router/entry",
        dependencies: { expo: "~58.0.0", react: "19.3.0", "react-native": "0.88.0" },
      },
      null,
      2,
    ),
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "app.json":
      '{\n  "expo": {\n    "name": "expo-app",\n    "plugins": [\n      "expo-router"\n    ]\n  }\n}\n',
    "tsconfig.json":
      '{\n  "extends": "expo/tsconfig.base",\n  "compilerOptions": {\n    "strict": true\n  }\n}\n',
    ".gitignore": "node_modules/\n.expo/\n",
  });
}

describe("init patches", () => {
  it("wraps the bare template's Metro config, once", () => {
    const text =
      "const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');\nconst config = {};\nmodule.exports = mergeConfig(getDefaultConfig(__dirname), config);\n";
    const wrapped = wrapMetro(text);
    expect(wrapped).toBe(
      "const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');\nconst { withLucent } = require(\"@lucent-lang/lucent/metro\");\nconst config = {};\nmodule.exports = withLucent(mergeConfig(getDefaultConfig(__dirname), config));\n",
    );
    expect(wrapMetro(wrapped as string)).toBeUndefined();
  });

  it("asks for a hand edit when the Metro config has no module.exports to wrap", () => {
    expect(wrapMetro("export default { resolver: {} };\n")).toBe("manual");
  });

  it("adds the Expo plugin to app.json, keeping the others and the layout", () => {
    const text =
      '{\n  "expo": {\n    "name": "a",\n    "plugins": [\n      "expo-router"\n    ]\n  }\n}\n';
    expect(addExpoPlugin(text)).toBe(
      '{\n  "expo": {\n    "name": "a",\n    "plugins": [\n      "expo-router",\n      "@lucent-lang/lucent"\n    ]\n  }\n}\n',
    );
    expect(addExpoPlugin(addExpoPlugin(text)!)).toBeUndefined();
    expect(addExpoPlugin('{ "expo": { "name": "a" } }')).toBe(
      '{\n  "expo": {\n    "name": "a",\n    "plugins": [\n      "@lucent-lang/lucent"\n    ]\n  }\n}\n',
    );
  });

  it("applies the Gradle task after React Native's plugin, once", () => {
    const text =
      'apply plugin: "com.android.application"\napply plugin: "com.facebook.react"\n\nreact {}\n';
    const applied = applyGradleTask(text, "groovy");
    expect(applied).toBe(
      `apply plugin: "com.android.application"\napply plugin: "com.facebook.react"\n${GRADLE_LINES.groovy}\n\nreact {}\n`,
    );
    expect(applyGradleTask(applied as string, "groovy")).toBeUndefined();
  });

  it("applies the Gradle task at the end of a Kotlin build script, once", () => {
    // Kotlin DSL allows no statement before plugins {}.
    const text = 'plugins {\n  id("com.android.application")\n}\n';
    const applied = applyGradleTask(text, "kt");
    expect(applied?.startsWith(text), applied).toBe(true);
    expect(applied).toBe(`${text}${GRADLE_LINES.kt}\n`);
    expect(applyGradleTask(applied as string, "kt")).toBeUndefined();
  });

  it("refuses a build script in a language it has no line for", () => {
    expect(() => applyGradleTask("", "java")).toThrow(/build\.gradle/);
  });

  it("maps lucent:* and turns on noUncheckedIndexedAccess in tsconfig.json", () => {
    const next = withLucentTsconfig(
      '{\n  "extends": "expo/tsconfig.base",\n  "compilerOptions": {\n    "strict": true\n  }\n}\n',
    );
    expect(JSON.parse(next!)).toEqual({
      extends: "expo/tsconfig.base",
      compilerOptions: {
        strict: true,
        noUncheckedIndexedAccess: true,
        paths: { "lucent:*": ["./.lucent/native/types/*"] },
        plugins: [{ name: "@lucent-lang/lucent/ts-plugin" }],
      },
    });
    expect(withLucentTsconfig(next!)).toBeUndefined();
  });

  it("adds the editor plugin after the app's own plugins", () => {
    const next = withLucentTsconfig(
      '{ "compilerOptions": { "noUncheckedIndexedAccess": true, "paths": { "lucent:*": ["./.lucent/native/types/*"] }, "plugins": [{ "name": "other" }] } }\n',
    );
    expect(JSON.parse(next!).compilerOptions.plugins).toEqual([
      { name: "other" },
      { name: "@lucent-lang/lucent/ts-plugin" },
    ]);
  });

  it("has VS Code use the workspace's TypeScript, keeping a tsdk the app set", () => {
    expect(JSON.parse(withVscodeSettings(undefined)!)).toEqual({
      "typescript.tsdk": "node_modules/typescript/lib",
      "typescript.enablePromptUseWorkspaceTsdk": true,
    });
    const own = '{\n  // mine\n  "typescript.tsdk": "tools/ts/lib"\n}\n';
    const next = withVscodeSettings(own)!;
    expect(next).toContain("// mine");
    expect(next).toContain('"typescript.tsdk": "tools/ts/lib"');
    expect(next).toContain('"typescript.enablePromptUseWorkspaceTsdk": true');
    expect(withVscodeSettings(next)).toBeUndefined();
  });
});

describe("init's plan", () => {
  it("scaffolds a first module when the only Lucent files are a nested package's", () => {
    const root = write(bareApp(), {
      "packages/lucent-near/package.json": JSON.stringify({
        name: "lucent-near",
        version: "1.0.0",
        lucent: { sources: "src" },
      }),
      "packages/lucent-near/src/near.lucent.ts": "export function near(): number { return 1; }\n",
    });

    expect(planInit(root).changes.map((c) => c.file)).toContain("src/hello.lucent.ts");
  });
});

describe("init and the app's React Native", () => {
  const installing = (version: string) =>
    write(bareApp(), {
      "node_modules/react-native/package.json": JSON.stringify({ name: "react-native", version }),
    });

  it("says when the app's React Native is older than Lucent supports, and what to do", () => {
    const r = lucent(installing("0.85.3"), "--yes");

    expect(r.status).toBe(0);
    expect(r.out).toContain(
      "React Native 0.85.3; Lucent supports 0.86 to 0.89, and 0.90 on its prerelease lane",
    );
    expect(r.out).toMatch(/\n +upgrade react-native to 0\.89\n/);
  });

  it("says nothing of a release Lucent supports", () => {
    expect(planInit(installing("0.86.3")).releases).toEqual([]);
    expect(planInit(installing("0.88.0")).releases).toEqual([]);
    expect(planInit(installing("0.89.1")).releases).toEqual([]);
    expect(planInit(installing("0.90.0-rc.1")).releases).toEqual([]);
  });
});

describe("lucent init --yes", () => {
  it("sets up a bare app, scaffolds a module and says what to run next", () => {
    const root = bareApp();
    const r = lucent(root, "--yes");
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/bare React Native app.*npm/);
    expect(fs.readFileSync(path.join(root, "metro.config.js"), "utf8")).toContain(
      "module.exports = withLucent(mergeConfig(getDefaultConfig(__dirname), config));",
    );
    expect(fs.readFileSync(path.join(root, "android/app/build.gradle"), "utf8")).toMatch(
      /^apply from: .*"gradle\/lucent\.gradle"\)$/m,
    );
    expect(fs.readFileSync(path.join(root, "react-native.config.js"), "utf8")).toContain(
      '"lucent": require("@lucent-lang/lucent/autolink")(__dirname)',
    );
    expect(fs.readFileSync(path.join(root, ".gitignore"), "utf8")).toContain(".lucent/");
    expect(
      JSON.parse(fs.readFileSync(path.join(root, "tsconfig.json"), "utf8")).compilerOptions.paths,
    ).toEqual({ "lucent:*": ["./.lucent/native/types/*"] });
    expect(
      JSON.parse(fs.readFileSync(path.join(root, "tsconfig.json"), "utf8")).compilerOptions.plugins,
    ).toEqual([{ name: "@lucent-lang/lucent/ts-plugin" }]);
    expect(
      JSON.parse(fs.readFileSync(path.join(root, ".vscode/settings.json"), "utf8")),
    ).toMatchObject({ "typescript.tsdk": "node_modules/typescript/lib" });
    expect(fs.readFileSync(path.join(root, "src/hello.lucent.ts"), "utf8")).toContain(
      "export function hello(",
    );
    expect(r.out.trimEnd().split("\n").at(-1)).toMatch(
      /^next +npx lucent build && npx react-native run-ios$/,
    );
  });

  it("patches a bare app's Kotlin build script", () => {
    const root = bareApp();
    const script = 'plugins {\n  id("com.android.application")\n  id("com.facebook.react")\n}\n';
    fs.rmSync(path.join(root, "android/app/build.gradle"));
    write(root, { "android/app/build.gradle.kts": script });
    const r = lucent(root, "--yes");
    expect(r.status, r.out).toBe(0);
    const patched = fs.readFileSync(path.join(root, "android/app/build.gradle.kts"), "utf8");
    expect(patched).not.toBe(script);
    expect(patched).toBe(`${script}${GRADLE_LINES.kt}\n`);
    expect(r.out).not.toMatch(/add by hand/);
  });

  it("sets up an Expo app: the config plugin instead of Gradle", () => {
    const root = expoApp();
    const r = lucent(root, "--yes");
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/Expo app.*pnpm/);
    expect(JSON.parse(fs.readFileSync(path.join(root, "app.json"), "utf8")).expo.plugins).toEqual([
      "expo-router",
      "@lucent-lang/lucent",
    ]);
    expect(fs.readFileSync(path.join(root, "metro.config.js"), "utf8")).toBe(
      'const { getDefaultConfig } = require("expo/metro-config");\nconst { withLucent } = require("@lucent-lang/lucent/metro");\n\nmodule.exports = withLucent(getDefaultConfig(__dirname));\n',
    );
    expect(fs.existsSync(path.join(root, "android"))).toBe(false);
    expect(r.out.trimEnd().split("\n").at(-1)).toMatch(/^next +pnpm exec expo run:ios$/);
  });

  for (const [kind, make] of [
    ["bare", bareApp],
    ["Expo", expoApp],
  ] as const) {
    it(`changes nothing when run again (${kind})`, () => {
      const root = make();
      lucent(root, "--yes");
      const before = snapshot(root);
      const again = lucent(root, "--yes");
      expect(again.status).toBe(0);
      expect(again.out).toMatch(/already set up/);
      expect(snapshot(root)).toEqual(before);
    });
  }

  it("leaves an app.config.js alone and says what to add", () => {
    const root = expoApp();
    fs.rmSync(path.join(root, "app.json"));
    write(root, { "app.config.js": "export default { name: 'a' };\n" });
    const r = lucent(root, "--yes");
    expect(fs.readFileSync(path.join(root, "app.config.js"), "utf8")).toBe(
      "export default { name: 'a' };\n",
    );
    expect(r.out).toMatch(/app\.config\.js.*"@lucent-lang\/lucent"/s);
  });
});

describe("lucent init without a terminal", () => {
  it("shows the changes as diffs and applies nothing without --yes", () => {
    const root = bareApp();
    const before = snapshot(root);
    const r = lucent(root);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(
      /metro\.config\.js[\s\S]*- module\.exports = mergeConfig\(getDefaultConfig\(__dirname\), config\);\n[\s\S]*\+ module\.exports = withLucent\(/,
    );
    expect(r.out).toMatch(/lucent init --yes/);
    expect(snapshot(root)).toEqual(before);
  });
});

describe("lucent init in a terminal", () => {
  it("shows each change as a diff and applies the ones confirmed", async () => {
    const { render } = await import("ink-testing-library");
    const { createElement } = await import("react");
    const { Confirm } = await import("../src/cli/init/confirm.tsx");
    const { createTheme } = await import("../src/cli/ui/theme.ts");
    const theme = createTheme({
      color: false,
      interactive: true,
      unicode: true,
      links: false,
      width: 80,
    });
    const changes = [
      {
        file: "metro.config.js",
        why: "bundle *.lucent.ts as native proxies",
        before: "module.exports = config;\n",
        after: "module.exports = withLucent(config);\n",
      },
      {
        file: ".gitignore",
        why: "ignore the generated native package",
        before: "node_modules/\n",
        after: "node_modules/\n.lucent/\n",
      },
    ];
    let answers: boolean[] | undefined;
    const ui = render(
      createElement(Confirm, { changes, theme, onDone: (a: boolean[]) => (answers = a) }),
    );
    const tick = () => new Promise((r) => setTimeout(r, 30));
    await tick();
    expect(ui.lastFrame()).toMatch(
      /metro\.config\.js[\s\S]*- module\.exports = config;[\s\S]*\+ module\.exports = withLucent\(config\);[\s\S]*Apply\?/,
    );
    ui.stdin.write("y");
    await tick();
    expect(ui.lastFrame()).toMatch(/\.gitignore[\s\S]*\+ \.lucent\//);
    ui.stdin.write("n");
    await tick();
    expect(answers).toEqual([true, false]);
  });
});

describe("init in a bare app with app extensions (decision 0124)", () => {
  const template = path.resolve(__dirname, "../templates/bare/ios");
  const manifest = {
    format: 1,
    nativePackage: ".lucent/native",
    extensions: [
      {
        name: "RichPush",
        kind: "notificationService",
        pod: "LucentExtensions/RichPush",
        infoPlist: {
          NSExtension: { NSExtensionPointIdentifier: "com.apple.usernotifications.service" },
        },
        entitlements: {},
        sources: { "LucentExtension.m": "// links\n" },
      },
    ],
  };
  /** A bare app with the template's Xcode project, built with an extension. */
  function built(): string {
    const root = bareApp();
    fs.mkdirSync(path.join(root, "ios/HelloWorld.xcodeproj"), { recursive: true });
    fs.copyFileSync(
      path.join(template, "HelloWorld.xcodeproj/project.pbxproj"),
      path.join(root, "ios/HelloWorld.xcodeproj/project.pbxproj"),
    );
    write(root, { ".lucent/native/ios-extensions.json": JSON.stringify(manifest) });
    return root;
  }

  it("adds each target the project lacks, its files, and its target in the Podfile", async () => {
    const root = built();
    const { missingExtensionTargets } = await import("../src/cli/project.ts");
    expect(
      missingExtensionTargets(root, path.join(root, ".lucent/native")).map((n) => n.text),
    ).toEqual([
      "the app extension RichPush has no target in ios/HelloWorld.xcodeproj: run lucent init to add it (the Expo config plugin adds it)",
    ]);

    const plan = planInit(root);
    const files = plan.changes.map((c) => c.file);
    expect(files).toEqual(
      expect.arrayContaining([
        "ios/HelloWorld.xcodeproj/project.pbxproj",
        "ios/RichPush/Info.plist",
        "ios/RichPush/RichPush.entitlements",
        "ios/RichPush/LucentExtension.m",
      ]),
    );
    const project = plan.changes.find((c) => c.file.endsWith("project.pbxproj"))!.after;
    // Under the app's bundle identifier, its product name's variable expanded.
    expect(project).toContain(
      "PRODUCT_BUNDLE_IDENTIFIER = org.reactjs.native.example.HelloWorld.RichPush;",
    );
    const podfile = plan.changes.filter((c) => c.file === "ios/Podfile").at(-1)!.after;
    expect(podfile).toContain(
      "target 'RichPush' do\n  pod 'LucentExtensions/RichPush', :path => '../.lucent/native'\nend\n",
    );

    for (const c of plan.changes) write(root, { [c.file]: c.after });
    expect(missingExtensionTargets(root, path.join(root, ".lucent/native"))).toEqual([]);
    // Once added, nothing more.
    const again = planInit(root).changes.map((c) => c.file);
    expect(again.filter((f) => f.includes("RichPush") || f.endsWith("project.pbxproj"))).toEqual(
      [],
    );
  });

  it("adds none without a build that recorded them", () => {
    const root = bareApp();
    expect(
      planInit(root)
        .changes.map((c) => c.file)
        .filter((f) => f.includes("xcodeproj")),
    ).toEqual([]);
  });
});
