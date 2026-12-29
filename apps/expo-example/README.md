# Expo example

This development build runs the same demos and Lab screens as the
[bare app](../bare-example/README.md). The [manifest](package.json)
pins the Expo SDK 58 preview with React Native 0.88.0-rc.1. Use the
SDK screen to compare selected Expo APIs and their Lucent ports.

## Build the app

Install the workspace and build the CLI at the repository root.

```sh
pnpm install
pnpm build
cd apps/expo-example
pnpm prebuild
```

The prebuild script runs `expo prebuild --clean`, which recreates the
native projects. Keep native changes in the app configuration or plugin.
Lucent's plugin generates the native package and sets up autolinking.
Start with `pnpm android` or `pnpm ios` on macOS. Expo Go lacks the
compiled module.

After editing a Lucent source, run `pnpm lucent` and rebuild the app.
Edit shared screens in [the source directory](../../scripts/example-app)
and web overrides in [the Expo directory](../../scripts/example-app-expo).
Run `node scripts/sync-examples.ts` at the repository root to regenerate
the example apps.

## Check a screen

Use the [Lab routes](../bare-example/README.md#pick-a-screen) with the
`lucentexpo` scheme. The same `LUCENT_SUMMARY` log filter works here.

```sh
adb shell am start -a android.intent.action.VIEW -d lucentexpo://lab/tests dev.lucent.expoexample
xcrun simctl launch booted dev.lucent.expoexample -lucentTab lab/sdk
```

## Check the web entry

Run `pnpm web` in this directory. The web entry uses React Native Web.
Metro loads platform-independent code as JavaScript and uses
`*.web.lucent.ts` implementations for platform APIs. Web checks do
not exercise JSI or Fabric.

For a static build run `pnpm export:web`, then run
`node scripts/web-check.ts apps/expo-example` at the repository root.
