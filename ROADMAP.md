# Lucent roadmap

Lucent is experimental. The published package has a [changelog](packages/lucent/CHANGELOG.md).
This page describes the development branch. Open pull requests hold the
implementation details and test evidence for each change.

## Status at a glance

### Native modules

- ✅ Compile a checked subset of TypeScript into C++ and call exports through JSI.
- ✅ Generate bindings from installed SDKs and report unsupported uses at the source.
- ✅ Package native dependencies and build platform-specific implementations.
- 🚧 Check fresh apps across the supported React Native and Expo versions.

### Views

- ✅ Generate Fabric components from TSX with reactive props, commands and events.
- ✅ Start from one shared setup or separate platform implementations.
- 🚧 Exercise remounts, recycling, cancellation and nested layouts on both platforms.
- ⏳ Validate camera preview, accessibility and frame pacing on physical devices.

### Build and runtime performance

- ✅ Compare compiler output after the same edits in two checkouts.
- 🚧 Reduce repeated compilation work and track latency across the distribution.
- 🚧 Measure subscription, update and teardown costs independently.
- ⏳ Prove safe buffer lifetimes across helper calls before extending borrowing.

### Developer tools and experiments

- ⏳ Inspect native updates, resources and cancelled work from the development tools.
- ⏳ Evaluate native stream aggregation, interactive previews and animation scheduling.
- 🔭 Evaluate another backend only against a measured bottleneck and equivalent output.

## Verification

The [test guide](docs/testing.md) distinguishes host, simulator and device
checks. See the [benchmark protocol](benchmarks/README.md) for reproduction
and [known limitations](docs/limitations.md) for unverified paths.

## Not planned

Lucent targets a checked subset of TypeScript. It does not embed another
JavaScript VM to execute arbitrary code. Native reference cycles still
require an explicit break or a weak reference.
