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
in a Release build ([docs/testing.md](../docs/testing.md)). Its results
aren't published yet: [T153](../docs/tasks.md#t153) runs the comparison on
the iOS simulator and the Android emulator in CI and publishes it with its
method.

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
