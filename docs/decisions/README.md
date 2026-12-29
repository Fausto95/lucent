# Decisions

Decisions that shape Lucent, one file each, newest first below. A file
records what was decided, why (_Why:_) and what it changed (_Changed:_).
A decision changes only by a new one: the new file names the one it
supersedes, and the old file's text stays as it was.

To record one, add `NNNN-<slug>.md` with the next number:

```md
# NNNN. What was decided, as a sentence

- **Date:** YYYY-MM-DD
- **Status:** accepted

What was decided. _Why:_ the reason. _Changed:_ what it supersedes or
changes (decisions by number, tasks by id).
```

and a row at the top of the table below, in the same commit as the work
it shapes. Decisions 0001 to 0047 came from ROADMAP.md's decisions log
(2026-09-23 to 2026-10-07), with their text unchanged.

| Number                                                                                    | Date       | Decision                                                                                                |
| ----------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| [0134](0134-incremental-editor-checks.md)                                                 | 2026-12-29 | Editor checks reuse semantic diagnostics and skip unused output                                         |
| [0133](0133-a-modules-web-twin-is-typescript-checked-against-its-exports.md)              | 2026-10-17 | A module's web twin is TypeScript the web bundle runs, checked against the module's exports             |
| [0132](0132-a-packages-kotlin-and-java-are-compiled-to-be-bound.md)                       | 2026-10-16 | A package's Kotlin and Java are compiled on the build machine, to be bound as the jars they make        |
| [0131](0131-an-extensions-libraries-come-from-prefab-and-pods.md)                         | 2026-10-16 | An extension's library comes from Gradle prefab and CocoaPods, headers included                         |
| [0130](0130-an-extensions-bytes-parameter-takes-a-buffers-bytes-in-place.md)              | 2026-10-16 | An extension's bytes parameter takes a Uint8Array, an ArrayBuffer or a NativeBuffer, its bytes in place |
| [0129](0129-an-extension-calls-abortsignal-is-a-flag-set-as-soon-as-it-aborts.md)         | 2026-10-16 | An extension call's AbortSignal is a flag C reads, set as soon as the signal aborts                     |
| [0128](0128-an-extensions-callback-runs-at-once-on-its-contexts-thread.md)                | 2026-10-16 | An extension's callback runs at once on its context's thread, and is posted from any other              |
| [0127](0127-react-native-0-88-and-expo-sdk-58-join-the-window.md)                         | 2026-10-16 | React Native 0.88 and Expo SDK 58 join the window, and 0.85 and SDK 56 leave it                         |
| [0126](0126-an-extensions-callback-runs-where-its-call-ran.md)                            | 2026-10-16 | An extension's callback runs where its call ran, for as long as its declaration says                    |
| [0125](0125-a-cpp-headers-classes-are-handles-the-generated-cpp-calls.md)                 | 2026-10-16 | A C++ header's classes are handles, which the generated C++ calls                                       |
| [0124](0124-an-app-extension-is-a-target-built-from-the-code-it-reaches.md)               | 2026-10-16 | An iOS app extension is a target lucent.json declares, built from the code it reaches                   |
| [0123](0123-a-runtime-that-calls-lucent-gets-a-host-there.md)                             | 2026-10-16 | A runtime that calls Lucent gets a host there, and its creator may give it a scheduler                  |
| [0122](0122-a-toolkit-bodys-list-may-show-instances.md)                                   | 2026-10-16 | A SwiftUI or Compose body's list may show instances                                                     |
| [0121](0121-an-instance-prop-stays-in-cpp-in-a-toolkit-body.md)                           | 2026-10-15 | An instance prop stays in C++ in a SwiftUI or Compose body                                              |
| [0120](0120-a-components-ref-crosses-to-module-code-as-a-component-view.md)               | 2026-10-15 | A component's ref crosses to module code as a ComponentView                                             |
| [0119](0119-what-a-components-code-presents-belongs-to-its-mount.md)                      | 2026-10-15 | What a component's code presents belongs to its mount                                                   |
| [0118](0118-a-components-ios-root-may-be-a-view-controller.md)                            | 2026-10-15 | A component's iOS root may be a view controller, which its host contains                                |
| [0117](0117-a-platform-file-exports-what-takes-platform-objects-for-native-code-alone.md) | 2026-10-15 | A platform file exports what takes or gives platform objects for native code alone                      |
| [0116](0116-native-code-calls-a-modules-exports-through-generated-swift-and-kotlin.md)    | 2026-10-15 | Native code calls a module's exports through generated Swift and Kotlin                                 |
| [0115](0115-a-swift-extension-of-another-modules-class-is-bound-as-its-categories-are.md) | 2026-10-15 | A Swift extension of another module's class is bound as its categories are                              |
| [0114](0114-a-protocols-member-is-called-on-its-value-opened.md)                          | 2026-10-15 | A protocol's member is called on its value opened as the type conforming                                |
| [0113](0113-a-swift-subscript-is-the-methods-subscript-and-setsubscript.md)               | 2026-10-15 | A Swift subscript is the methods `subscript` and `setSubscript`                                         |
| [0112](0112-an-ios-classs-properties-are-accessors-a-subclass-overrides.md)               | 2026-10-15 | An iOS class's properties are accessors, which a Lucent subclass's accessors override                   |
| [0111](0111-a-category-on-any-modules-class-is-bound-as-nsobjects-are.md)                 | 2026-10-15 | A category on any module's class is bound as NSObject's are, its class methods merged into the class    |
| [0110](0110-a-platform-object-is-held-weakly-through-the-platforms-weak-reference.md)     | 2026-10-15 | A platform object is held weakly through the platform's weak reference                                  |
| [0109](0109-a-packages-options-are-names-in-its-lucent-json-the-app-sets.md)              | 2026-10-15 | A package's options are names in its lucent.json, which the app sets                                    |
| [0108](0108-a-generator-with-values-is-a-gen-and-yield-star-hands-it-requests.md)         | 2026-10-15 | A generator with values is a Gen, and yield\* hands it requests                                         |
| [0107](0107-url-is-ada-carried-only-by-programs-that-make-one.md)                         | 2026-10-14 | URL is Ada, carried only by programs that make one                                                      |
| [0106](0106-members-a-module-adds-to-nsobject-are-every-objects.md)                       | 2026-10-14 | Members a module adds to NSObject are every object's                                                    |
| [0105](0105-a-components-ref-is-its-host-views-own.md)                                    | 2026-10-14 | A component's ref is its host view's own, with its commands on it                                       |
| [0104](0104-a-components-android-root-may-be-a-fragment.md)                               | 2026-10-14 | A component's Android root may be a Fragment, which its host contains                                   |
| [0103](0103-android-overrides-run-while-the-caller-waits.md)                              | 2026-10-14 | An Android override runs while its caller waits, and super calls the base's                             |
| [0102](0102-pod-install-binds-the-pods-prebuild-could-not.md)                             | 2026-10-14 | pod install binds the pods prebuild could not                                                           |
| [0101](0101-async-functions-adopt-returned-promises.md)                                   | 2026-10-13 | An async function adopts a returned promise after it finishes                                           |
| [0100](0100-a-recursive-alias-is-a-struct-its-containers-hold.md)                         | 2026-10-13 | A recursive alias is a struct that its containers hold                                                  |
| [0099](0099-a-buffer-is-borrowed-as-typed-elements-through-spans.md)                      | 2026-10-13 | A buffer is borrowed as typed elements through spans, not typed arrays                                  |
| [0098](0098-an-instance-prop-is-held-from-its-commit-and-checked-by-member.md)            | 2026-10-13 | An instance prop is held from its commit, and checked member by member                                  |
| [0097](0097-exported-classes-extending-android-classes-are-os-made.md)                    | 2026-10-13 | An exported class extending an Android class is one the OS can make                                     |
| [0096](0096-ios-background-tasks-are-package-code-a-launch-module-registers.md)           | 2026-10-13 | iOS background tasks are package code a launch module registers                                         |
| [0095](0095-android-loads-appmodules-itself-for-launch.md)                                | 2026-10-13 | Android loads the app's appmodules itself, not a library of Lucent's own                                |
| [0094](0094-exports-that-would-share-an-entry-point-get-none.md)                          | 2026-10-13 | Exports that would share an entry point get none, with a warning                                        |
| [0093](0093-a-callback-with-no-runtime-fails-as-after-a-reload.md)                        | 2026-10-13 | A JavaScript callback with no runtime fails as it does after a reload                                   |
| [0092](0092-launch-runs-in-the-apps-launch-and-android-loads-lucent-by-itself.md)         | 2026-10-13 | Launch modules run in the app's launch; Android loads Lucent by itself                                  |
| [0091](0091-entry-points-are-c-functions-named-for-their-export.md)                       | 2026-10-13 | Entry points are C functions named for their export                                                     |
| [0090](0090-module-state-resets-only-when-nothing-native-holds-it.md)                     | 2026-10-13 | Module state starts at first use, resets only when nothing native holds it                              |
| [0089](0089-main-activity-attributes-are-named-or-written-as-plist-entries-are.md)        | 2026-10-13 | Main Activity attributes are named or written as Info.plist entries are                                 |
| [0088](0088-android-key-presses-come-from-a-wrapped-window-callback.md)                   | 2026-10-13 | Android key presses come from a wrapped window callback, not MainActivity                               |
| [0087](0087-lucent-stands-in-front-of-the-apps-notification-delegate.md)                  | 2026-10-13 | Lucent stands in front of the app's notification delegate                                               |
| [0086](0086-platform-memory-is-adopted-read-only-unless-asked.md)                         | 2026-10-13 | Platform memory is adopted read-only unless asked; NSData stays a copy                                  |
| [0085](0085-a-const-keeps-one-platform-object-of-an-executor-callback.md)                 | 2026-10-13 | A const keeps one platform object of an executor's callback                                             |
| [0084](0084-a-class-states-its-native-size-by-implementing-nativesized.md)                | 2026-10-13 | A class states its native size by implementing NativeSized                                              |
| [0083](0083-code-on-an-executor-emits-through-emitters-it-holds.md)                       | 2026-10-13 | Code on an executor emits through emitters it holds                                                     |
| [0082](0082-objects-go-on-an-executor-where-they-are-made.md)                             | 2026-10-13 | Objects go on an executor where they are made and keep `this` in                                        |
| [0081](0081-functions-on-an-executor-share-only-constants-and-channels.md)                | 2026-10-12 | Functions on an executor share only constants, channels and executors                                   |
| [0080](0080-the-plan-is-rewritten-for-parity-with-nitro-and-expo-modules.md)              | 2026-10-12 | The plan is rewritten for parity with Nitro and Expo Modules                                            |
| [0079](0079-react-native-0-85-is-in-the-window-and-no-release-needs-a-fallback.md)        | 2026-10-12 | React Native 0.85 is in the window; no release in it needs a fallback                                   |
| [0078](0078-executors-are-wrapped-where-code-is-handed-to-the-platform.md)                | 2026-10-12 | Executors: code goes on one where it is handed to the platform                                          |
| [0077](0077-the-web-is-a-target-for-shared-modules.md)                                    | 2026-10-12 | The web is a target for shared modules                                                                  |
| [0076](0076-an-app-delegate-and-activity-subscriber.md)                                   | 2026-10-12 | Lucent ships an app-delegate and Activity subscriber, not a delegate                                    |
| [0075](0075-instances-of-exported-classes-as-view-props.md)                               | 2026-10-12 | A view prop may be an instance of an exported class                                                     |
| [0074](0074-a-window-of-stable-react-native-and-expo-releases.md)                         | 2026-10-12 | The current and previous stable React Native and Expo releases                                          |
| [0073](0073-every-call-checks-the-stack-in-release-too.md)                                | 2026-10-11 | Every call checks the stack, in Release builds too                                                      |
| [0072](0072-weakmap-and-weakset-drop-entries-with-their-keys.md)                          | 2026-10-11 | WeakMap and WeakSet drop entries with their keys                                                        |
| [0071](0071-module-hooks-not-app-delegate-hooks.md)                                       | 2026-10-08 | Module hooks, not app-delegate hooks                                                                    |
| [0070](0070-64-bit-parameters-take-safe-integer-numbers.md)                               | 2026-10-08 | 64-bit parameters take safe-integer numbers                                                             |
| [0069](0069-native-errors-stay-errors-with-their-source-kept.md)                          | 2026-10-08 | Native errors stay Errors, with their source kept                                                       |
| [0068](0068-weakref-not-a-weak-modifier.md)                                               | 2026-10-08 | WeakRef, not a `weak` modifier                                                                          |
| [0067](0067-platform-files-may-stand-alone.md)                                            | 2026-10-08 | Platform files may stand alone                                                                          |
| [0066](0066-eventemitter-typed-like-expos.md)                                             | 2026-10-08 | EventEmitter, typed like Expo's                                                                         |
| [0065](0065-platform-members-not-platform-classes.md)                                     | 2026-10-08 | Platform members, not platform classes                                                                  |
| [0064](0064-an-actor-per-package-and-the-main-thread-never-queues.md)                     | 2026-10-08 | An actor per package; the main thread never queues                                                      |
| [0063](0063-a-value-only-its-own-local-sees-may-change-representation.md)                 | 2026-10-08 | A value only its own local sees may change representation                                               |
| [0062](0062-device-runs-are-nightly-only-until-they-are-reliable.md)                      | 2026-10-08 | Device runs are nightly only, until they are reliable                                                   |
| [0061](0061-a-build-with-only-deferred-platforms-succeeds.md)                             | 2026-10-08 | A build with only deferred platforms succeeds                                                           |
| [0060](0060-js-dev-mode-runs-modules-as-javascript.md)                                    | 2026-10-08 | JS dev mode runs modules as JavaScript                                                                  |
| [0059](0059-releases-ship-the-runtimes-core-prebuilt.md)                                  | 2026-10-08 | Releases ship the runtime's core prebuilt                                                               |
| [0058](0058-projects-start-from-templates-shipped-in-the-package.md)                      | 2026-10-08 | Projects start from templates shipped in the package                                                    |
| [0057](0057-exported-schemas-type-a-platform-without-its-sdk.md)                          | 2026-10-08 | Exported schemas type a platform without its SDK                                                        |
| [0056](0056-androids-oldest-api-is-the-apps-minsdk.md)                                    | 2026-10-08 | Android's oldest API is the app's minSdk                                                                |
| [0055](0055-swift-asyncsequences-are-collected-as-flows-are.md)                           | 2026-10-08 | Swift AsyncSequences are collected as Flows are                                                         |
| [0054](0054-lucent-makes-swift-modules-that-a-build-would.md)                             | 2026-10-08 | Lucent makes Swift modules that a build would                                                           |
| [0053](0053-benchmarks-run-javascript-as-release-builds-do.md)                            | 2026-10-08 | Benchmarks run JavaScript as release builds do                                                          |
| [0052](0052-a-compiler-fault-is-a-diagnostic-at-its-function.md)                          | 2026-10-08 | A compiler fault is a diagnostic at its function                                                        |
| [0051](0051-ci-runs-what-a-change-needs-and-mains-runs-finish.md)                         | 2026-10-08 | CI runs what a change needs, and main's runs finish                                                     |
| [0050](0050-docs-and-specs-have-one-owner-each.md)                                        | 2026-10-08 | The website and the contributor specs each own a reader                                                 |
| [0049](0049-old-docs-urls-redirect.md)                                                    | 2026-10-08 | Old docs URLs redirect                                                                                  |
| [0048](0048-the-plan-is-split-into-files.md)                                              | 2026-10-08 | The plan is split into files                                                                            |
| [0047](0047-views-without-a-switch.md)                                                    | 2026-10-07 | Views without a switch                                                                                  |
| [0046](0046-ports-keep-their-apis-views-share-state-the-main.md)                          | 2026-10-07 | Ports keep their APIs; views share state the main thread owns                                           |
| [0045](0045-a-built-in-is-exact-or-refused.md)                                            | 2026-10-06 | A built-in is exact or refused                                                                          |
| [0044](0044-a-read-before-assignment-throws-never-crashes.md)                             | 2026-10-06 | A read before assignment throws, never crashes                                                          |
| [0043](0043-decorators-and-default-exports-are-refused.md)                                | 2026-10-06 | Decorators and default exports are refused                                                              |
| [0042](0042-optional-fields-presence-is-refused-not-guessed.md)                           | 2026-10-06 | Optional fields' presence is refused, not guessed                                                       |
| [0041](0041-an-exported-let-is-a-live-binding.md)                                         | 2026-10-06 | An exported `let` is a live binding                                                                     |
| [0040](0040-kotlin-build-scripts-get-a-kotlin-line.md)                                    | 2026-10-06 | Kotlin build scripts get a Kotlin line                                                                  |
| [0039](0039-the-android-classpath-falls-back-by-variant-name.md)                          | 2026-10-06 | The Android classpath falls back by variant name                                                        |
| [0038](0038-metro-bundles-each-proxy-as-a-module-of-its-own.md)                           | 2026-10-06 | Metro bundles each proxy as a module of its own                                                         |
| [0037](0037-the-app-imports-a-component-as-lucent-views.md)                               | 2026-10-06 | The app imports a component as `lucent:views/<module>`                                                  |
| [0036](0036-native-jsx-returns-from-any-of-setup-s-own-code.md)                           | 2026-10-06 | Native JSX returns from any of setup's own code                                                         |
| [0035](0035-sdk-declarations-say-what-the-compiler-checks.md)                             | 2026-10-06 | SDK declarations say what the compiler checks                                                           |
| [0034](0034-ios-binds-a-package-s-pods-after-their-install.md)                            | 2026-10-06 | iOS binds a package's pods after their install                                                          |
| [0033](0033-ci-jobs-time-out-past-their-slowest-runs.md)                                  | 2026-10-06 | CI jobs time out past their slowest runs                                                                |
| [0032](0032-strings-keep-an-atomic-reference-count-integer.md)                            | 2026-10-05 | Strings keep an atomic reference count; integer ranges are flow-insensitive                             |
| [0031](0031-native-views-are-laid-out-by-a-flex-tag.md)                                   | 2026-10-05 | Native views are laid out by a `Flex` tag                                                               |
| [0030](0030-same-typed-swift-initializers-are-static.md)                                  | 2026-10-04 | Same-typed Swift initializers are static factories                                                      |
| [0029](0029-the-website-runs-on-docusaurus.md)                                            | 2026-10-04 | The website runs on Docusaurus                                                                          |
| [0028](0028-the-docs-are-four-sections-and-guides-replace.md)                             | 2026-10-04 | The docs are four sections, and guides replace the tutorial                                             |
| [0027](0027-native-views-jsx-derives-children-no-adapters.md)                             | 2026-10-04 | Native views' JSX derives children; no adapters                                                         |
| [0026](0026-android-glue-runs-on-a-desktop-jvm-in-tests.md)                               | 2026-10-03 | Android glue runs on a desktop JVM in tests                                                             |
| [0025](0025-ci-reports-the-boundary-and-floor-ratios-a.md)                                | 2026-10-03 | CI reports the boundary and floor ratios, a stable machine enforces them                                |
| [0024](0024-ci-aims-at-ten-minutes.md)                                                    | 2026-10-03 | CI aims at ten minutes                                                                                  |
| [0023](0023-a-build-that-leaves-android-out-defers-its.md)                                | 2026-10-03 | A build that leaves Android out defers its dependencies                                                 |
| [0022](0022-pnpm-test-leaves-out-the-slow-tests-on-a.md)                                  | 2026-10-03 | `pnpm test` leaves out the slow tests on a workstation                                                  |
| [0021](0021-ci-runs-its-long-work-side-by-side.md)                                        | 2026-10-03 | CI runs its long work side by side                                                                      |
| [0020](0020-separate-the-marketing-homepage-from-the-docs.md)                             | 2026-10-03 | Separate the marketing homepage from the docs shell                                                     |
| [0019](0019-the-structsin1000-budget-is-1-75x.md)                                         | 2026-10-03 | The `structsIn1000` budget is 1.75x                                                                     |
| [0018](0018-component-setups-lower-through-the-ir.md)                                     | 2026-10-02 | Component setups lower through the IR                                                                   |
| [0017](0017-the-legacy-emitter-s-function-paths-are-retired.md)                           | 2026-10-01 | The legacy emitter's function paths are retired                                                         |
| [0016](0016-the-ir-is-the-default-lowering.md)                                            | 2026-10-01 | The IR is the default lowering                                                                          |
| [0015](0015-the-ir-plans-leaves-with-the-emitter-s-code.md)                               | 2026-10-01 | The IR plans leaves with the emitter's code                                                             |
| [0014](0014-publish-the-plan.md)                                                          | 2026-10-01 | Publish the plan                                                                                        |
| [0013](0013-one-file-components.md)                                                       | 2026-09-30 | One-file components                                                                                     |
| [0012](0012-jsx-for-swiftui-and-compose-with-no-wrappers.md)                              | 2026-09-29 | JSX for SwiftUI and Compose, with no wrappers                                                           |
| [0011](0011-releases-are-squashed-onto-main.md)                                           | 2026-09-28 | Releases are squashed onto main                                                                         |
| [0010](0010-swiftui-and-compose-are-written-in-lucent.md)                                 | 2026-09-26 | SwiftUI and Compose are written in Lucent                                                               |
| [0009](0009-views-are-done-when-swiftui-and-compose-are-done.md)                          | 2026-09-26 | Views are done when SwiftUI and Compose are done                                                        |
| [0008](0008-every-native-64-bit-integer-is-a-bigint.md)                                   | 2026-09-25 | Every native 64-bit integer is a `bigint`                                                               |
| [0007](0007-physical-device-checks-are-deferred.md)                                       | 2026-09-25 | Physical-device checks are deferred                                                                     |
| [0006](0006-the-kotlin-metadata-reader-is-typescript.md)                                  | 2026-09-25 | The Kotlin metadata reader is TypeScript                                                                |
| [0005](0005-the-native-platform-plan-and-the-no-catalog-rule.md)                          | 2026-09-24 | The native platform plan and the no-catalog rule                                                        |
| [0004](0004-full-sdk-plan.md)                                                             | 2026-09-24 | Full SDK plan                                                                                           |
| [0003](0003-cli-and-package.md)                                                           | 2026-09-24 | CLI and package                                                                                         |
| [0002](0002-docs.md)                                                                      | 2026-09-24 | Docs                                                                                                    |
| [0001](0001-improvement-plan.md)                                                          | 2026-09-23 | Improvement plan                                                                                        |
