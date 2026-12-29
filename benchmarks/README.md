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

## Lucent 2.0 measurements

[Raw samples](experiments/lucent-2) compare against `2fac459` on a shared
Linux host. Other builds ran during sampling. The numbers describe these
runs only. Use `compile.json`, `editor.json`, `native.json`, `requests.json`
and `rating.json` for the final paired comparisons. The latter three ran
on CPU 6. Rating used Android API 37.0 revision 2.

The other files retain earlier runs. The two `-pair` files came from a
working tree with uncommitted changes and are exploratory. The
`native-threshold64` run used an earlier threshold. The `-repeat` files
show run-to-run variation. For example, the shared Rating source compiled
more slowly in one run and faster in the other.

The manifests record local commit IDs. GitHub commits with the same
source trees are listed below. The benchmark drivers run from the
candidate checkout.

| Local revision | Pull request revision                                                                         | Measurements                                                      |
| -------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `47838e9`      | [7c587b3](https://github.com/Fausto95/lucent/commit/7c587b39d8702d7e926ea754d9547d2488fe85b5) | Compiler, editor, initial native threshold and first requests run |
| `60b4c50`      | [bd8754a](https://github.com/Fausto95/lucent/commit/bd8754ac16aefc25f9fe9c0408cb6241a851aaa6) | Additional native and Rating runs                                 |
| `eb90ed9`      | [2a5bcac](https://github.com/Fausto95/lucent/commit/2a5bcacc653e88ca3cc037b2692ddf96c20181ef) | Native, requests and Rating                                       |

### Replay, request ownership and native aggregation

Run these commands from the candidate checkout on Linux. The runtime
tests produce the shared object files for the last command. Use the same
compiler and SDK dependencies in the baseline checkout.

```sh
node scripts/bench-session.ts ../before 20 /tmp/scalar.json scalar
node scripts/bench-view-requests.ts ../before /tmp/control.json
TMPDIR=/tmp bash packages/runtime/test/run.sh
node scripts/bench-peaks.ts /tmp/lucent-runtime-test_objs /tmp/peaks.json
```

- [Scalar replay](experiments/lucent-2/scalar.json) pairs 20 edits to
  one module beside 96 unchanged modules of eight arithmetic functions
  each. Both worktrees receive identical source text. The driver checks
  the complete public result of each edit, including all 200 output files.
  The first call is separate. Median edit time fell from 1,462 to 853 ms.
  This synthetic case favors reuse. See the mixed corpus above for a
  different workload.
- [Request control](experiments/lucent-2/control-final.json) supplies both
  proxies with the same mock host. The new proxy reserves and releases a
  request when a signal is supplied. The harness verifies dispatch counts,
  values, abort reasons and an empty reservation set. The earlier
  [control run](experiments/lucent-2/control.json) allocated listener
  closures even for calls without a signal. Results varied on this shared
  machine. In the last run the median improved but the p95 for 1,000
  aborts rose from 15.55 to 19.48 ms. No native scheduling is timed.
- [Peak selection](experiments/lucent-2/peaks.json) compares Clang and
  GCC on the same generated C++ with identical flags, driver and runtime
  objects. Each pass checks all 1,000 selected timestamps against the
  original TypeScript, including the omitted partial window of three.
  Clang produced 53,944 bytes against 71,232 and the lower median
  (3.85 against 6.24 ms), with a higher p95 (10.69 against 8.27 ms).
  Keep the current compiler. Build times are single observations. This
  test measures the reduction only. The raw stream and a peak stream
  expose different information, so their callback counts are not a
  throughput comparison.

These exploratory runs used working trees with pending changes. The
mixed corpus, Rating and observer results above describe earlier revisions
of this PR. No device performance claim follows from these host timings.

### Mixed-project verification after integration

Both runs use the implementation at
[f9251e7](https://github.com/Fausto95/lucent/commit/f9251e747d45f5e4d39095f3d9b9bb25d8153f98)
(local tree at `e584b7c`) against `2fac459`. On each of 20 alternating
edits to the 122-module fixture, the two compilers agreed on all 529
generated files and the other compared outputs. The second run overlapped
a short CLI test and an edit to the CLI output test fixture. It had no
concurrent native builds. CPU affinity does not reserve a CPU.

| Run                                                              | Baseline median | Candidate median | Baseline p95 | Candidate p95 |
| ---------------------------------------------------------------- | --------------: | ---------------: | -----------: | ------------: |
| [Concurrent native builds](experiments/lucent-2/mixed.json)      |        9,512 ms |        10,424 ms |    23,845 ms |     28,462 ms |
| [Both processes on CPU 6](experiments/lucent-2/mixed-quiet.json) |        7,700 ms |         7,626 ms |    10,492 ms |     10,552 ms |

The full compiler showed no consistent improvement on this corpus. Run
`node scripts/bench-session.ts ../before 20 /tmp/mixed.json compile` and
repeat with `taskset -c 6` on a Linux host with CPU 6 available.
