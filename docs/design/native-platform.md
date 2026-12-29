# Native platform integration

Start with the [architecture](../architecture.md) for the build pipeline.
The [contracts](contracts.md) specify data shared by the compiler, CLI and
runtime. This guide maps a change to the part that owns it.

| Change                      | Implementation                                        | Check                                                                               |
| --------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Discover an SDK member      | `packages/bindgen`                                    | Compare the schema with the SDK declaration and verify the refused case.            |
| Lower a call                | `packages/compiler/src/emit`                          | Inspect the generated call and compare its result with JavaScript where applicable. |
| Transport a value           | `packages/runtime/cpp/lucent/jsi`                     | Exercise both conversion directions, errors and disposal.                           |
| Mount a component           | `packages/compiler/src/ui`, `packages/runtime/cpp/rn` | Test initial props, updates, unmount and reuse with [the view hosts](views.md).     |
| Install a native dependency | `packages/lucent/src`, `packages/runtime/native`      | Build a fresh consuming app using the packed package.                               |

## From a platform import to a call

The installed SDK defines the available API. Bindgen reads declarations.
The compiler resolves the import and overload, checks availability and
emits the native call. C++ calls Objective-C through Objective-C++ and
uses JNI for Java. Some APIs need a [Swift shim](swift-shims.md) or
Kotlin code. Check the [binding rules](../platform-bindings.md) before
adding special handling for a single framework.

Missing SDKs limit what a host can check. A successful Android build on
Linux leaves iOS behavior unverified. A syntax check against React Native
headers does not exercise linking, Java registration or a running renderer.

## Execution modes

A React Native app installs the JSI host for a runtime. Exported functions
use generated entry points. Native callers can also enter through generated
Swift or Kotlin APIs. A launch module may run before JavaScript is
available. Code that calls back into JavaScript needs a live host and the
right scheduler. See [package configuration](../lucent-packages.md).

A mounted view owns its setup and effects on the UI context. Long-lived
work needs a scope that ends with its owner. An asynchronous reply may
arrive after the owner has gone. Check the scope before applying the
reply and release resources even on the cancellation path.

## Compatibility changes

The CLI's [requirements](../../packages/lucent/src/cli/doctor.ts) feed
the compatibility page and the fresh-app matrix. Keep the bare app's
[tooling](../../packages/lucent/src/cli/templates/projects.ts) aligned
with its React Native release. Expo apps follow their SDK's pairing.

Run the [header checks](../testing.md#react-native-releases) first, then
build and launch fresh iOS and Android apps. Report the exact release and
which of these checks ran.
