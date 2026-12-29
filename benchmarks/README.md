# Benchmarks

Two kinds of measurement live here.

## Host runs, published on the website

`results/<name>.json` holds runs of `scripts/bench.ts`: the kernels in
`packages/compiler/test/e2e/cases/kernels.lucent.ts`, compiled by Lucent and
run as JavaScript in one Hermes runtime, and the boundary's cost against a
bare C++ host function. The website's
[comparison page](https://lucent-lang.dev/docs/guides/comparison/#performance)
shows each file as a dated table. These run on a computer, not a phone: they
compare Lucent with JavaScript on the same machine, not with other tools.

To publish a run, on a quiet machine (no other builds running):

```sh
HERMES_DIR=~/hermes node scripts/bench.ts --json /tmp/bench.json
node scripts/bench-publish.ts /tmp/bench.json        # writes results/<platform>-<arch>.json
node scripts/website.ts                              # regenerates the page's tables
```

Commit the results file with the regenerated website files. Run from a clean
tree, so the recorded commit is the code that was measured.

## Framework comparisons, not yet published

`bench-expo`, `bench-nitro`, `bench-turbo` and `bench-turbo-cxx` are
[NitroBenchmarks](https://github.com/mrousavy/NitroBenchmarks)' modules, as
workspace packages the example apps link. Their Compare tab times 100,000
calls of `addNumbers` and `addStrings` through each, beside Lucent. Run it
in a Release build ([docs/testing.md](../docs/testing.md)). Report the device, engine and build settings.
Do not compare these results with host-only timings.

## Paired incremental compilation

Use two checkouts with dependencies installed from their lockfiles. From
the candidate run these commands against the baseline directory.

```sh
node scripts/bench-session.ts ../before 20 /tmp/build-pair.json
node scripts/bench-session.ts ../before 20 /tmp/editor-pair.json editor
```

Each variant has its own persistent worker. Both read one copy of the
baseline corpus with the same unsaved function edits in the same order.
Execution alternates AB/BA. Import time, file copying and comparison are
outside the timer. The first call is separate. Compile mode compares the
entire generated result except machine-specific disk lookup records.
Editor mode compares the diagnostics returned by checkSources. It excludes
tsserver and the UI. A mismatch fails the run. The report retains raw
samples and reports p95 from 20 samples and p99 from 100. This supplements
the CLI and plugin measurements in scripts/bench-build.ts.

## View requests and reactive subscriptions

Run from the candidate on the same idle host. Both scripts load or compile
the baseline and candidate from source and alternate their execution.

```sh
node scripts/bench-view-requests.ts ../before /tmp/requests.json
node scripts/bench-observers.ts ../before /tmp/observers.json
```

The request benchmark drives the JavaScript proxy with a mock host. Each
batch checks 1,000 sequential replies or aborts, including promise settlement.
It excludes Fabric, layout and native work.

The observer benchmark needs a C++20 compiler. It runs the same driver
against each checkout's reactive graph. It verifies subscriber order and
that shuffled unlinking releases every source reference. Read subscribe,
unlink and total together. These measurements exclude scheduling, drawing
and frame times.

## Rating example

```sh
node scripts/bench-rating.ts ../before /tmp/rating.json android
```

With a target SDK installed, compare the split and shared Rating sources
using one compiler. Use `ios` on macOS to check UIKit. Both versions
must generate the same public component description, including the native
registration. This measures warm source compilation with a new program
each time. It does not measure renderer behavior.
