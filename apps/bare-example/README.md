# Bare React Native example

Use this app to try a Lucent module inside a native project and compare
its behavior with JavaScript. The [package manifest](package.json) pins
React Native 0.88.0-rc.2. The CLI's bare template and the release matrix
use their own versions.

## Run locally

From the repository root, install the workspace and build the CLI.

```sh
pnpm install
pnpm build
cd apps/bare-example
```

For Android, start an emulator or connect a device and run `pnpm android`.
For iOS, install the project's Ruby dependencies with `bundle install`,
then run `pnpm pods` and `pnpm ios`. Both app commands generate native
sources first. Run `pnpm pods` again after adding or removing modules.

## Pick a screen

The [demo catalog](../../scripts/example-app/src/demos/catalog.ts) defines
the examples. Start with `examples/compute` to see the same image filter
run in native code and JavaScript. Try `examples/tasks` to cancel work.

The [Lab catalog](../../scripts/example-app/src/lab/catalog.ts) defines
the checks available to automation.

| Route           | Question                                                          |
| --------------- | ----------------------------------------------------------------- |
| `lab/tests`     | Does the native output match the same code in JavaScript?         |
| `lab/sdk`       | What do installed SDK calls and package ports return?             |
| `lab/platform`  | Which lifecycle events and callbacks reached the app?             |
| `lab/media`     | Does the Android service keep playing across Activity recreation? |
| `lab/libraries` | Which third-party libraries can the app call?                     |
| `lab/bench`     | How long do the kernels take inside the app?                      |
| `lab/compare`   | How much does crossing the module boundary cost?                  |

Use a Release build for timing. Record the device, engine and app
revision with the results. See the [benchmark guide](../../benchmarks/README.md).

## Automation

Launch an installed app directly into a screen. On iOS, use a launch
argument for unattended runs to avoid the link confirmation dialog.

```sh
adb shell am start -a android.intent.action.VIEW -d lucentbare://lab/tests com.bareexample
xcrun simctl launch booted org.reactjs.native.example.BareExample -lucentTab lab/sdk
```

Find the final verdict using the `lucent-summary` test ID or the logs.

```sh
adb logcat -d -s Lucent:* | grep LUCENT_SUMMARY
xcrun simctl spawn booted log show --last 10m --predicate 'eventMessage CONTAINS "LUCENT_SUMMARY"'
```

## Change a demo

Edit [the shared source](../../scripts/example-app) or
[the bare overrides](../../scripts/example-app-bare). Run
`node scripts/sync-examples.ts` at the repository root. Direct changes
to `App.tsx` or `src/` will be replaced.

If the app cannot find Lucent, check that `react-native.config.js`
points to `.lucent/native`, regenerate with `pnpm lucent` and rebuild.
On iOS, reinstall the pods as well. Generated C++ lives under
`.lucent/native/cpp/generated`. Follow its source locations back to the
Lucent module when fixing a build error.
