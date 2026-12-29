# Native ratings and likes

This example exports three React components. Both run their interaction logic
on the native UI thread. The view API is experimental.

- [Rating](src/rating.lucent.tsx) shares state, events and commands in one
  setup. iOS renders a label and slider in a Flex container. Android uses
  RatingBar. The platform branch only chooses the controls.
- [Like](src/like.lucent.tsx) uses SwiftUI and Compose. A tap changes a
  local signal and animates the heart.

- [StarPicker](src/picker.lucent.tsx) cycles through zero to five stars on
  tap in SwiftUI and Compose. Pass `value` and handle `onChange` to control it,
  or give it a `defaultValue` for local state. Supply a stable `itemId` for
  each list row. When a cell receives a different item the local score resets.
  Set `reduceMotion` to keep its scale constant. This experimental control has
  generated Android sources. Its device behavior still needs verification.

## Try it in an app

Add `"lucent-rating": "workspace:*"` to an example app's dependencies,
install the workspace, run `npx lucent build` in the app and rebuild it.

```tsx
import { useRef, useState } from "react";
import { Button, View } from "react-native";
import { Like, Rating } from "lucent-rating";

export function Review() {
  const rating = useRef<{ clear(): void; value(): Promise<number> }>(null);
  const [score, setScore] = useState(3);

  return (
    <View style={{ padding: 24, gap: 16 }}>
      <Like count={41} />
      <Rating ref={rating} value={score} onChange={setScore} style={{ height: 80 }} />
      <Button title="Clear" onPress={() => rating.current?.clear()} />
    </View>
  );
}
```

## Interaction contract

A change to `value` or `max` updates the signal without dispatching
`onChange`. The [shared helper](src/stars.lucent.ts) rounds the value and
limits it to the star range. The default maximum is five. A user edit
updates the display immediately and publishes a change only if the
score changed. Android ignores callbacks for programmatic changes.

`clear()` follows the same path as a user choosing zero. To read the
current native value, await `rating.current?.value()`. A request can
reject if the view unmounts while waiting.

## Check the example

From the repository root, run `pnpm install` and `pnpm build`. From this
directory run `node ../../packages/lucent/bin/lucent.cjs build --platforms android`
or choose `ios` on a Mac with Xcode. The shared star helper can also
compile on a host without a mobile SDK.

<!-- evidence: from evidence.json, written by scripts/example-evidence.ts -->

**Evidence:**

- `Like`: run on the iOS simulator and the Android emulator in the views spike (`apps/bare-example/.views-spike`), before it moved here. Not yet run on a physical device.
- `Rating`: generated native sources with Android API 37 on Linux (2026-12-29). No app build or runtime behavior verified.
- `src/stars.lucent.ts`: compiled for the host, without either SDK, in CI's unit tests (`packages/lucent/test/examples.test.ts`). Not yet typed against the SDKs, or run on a simulator, an emulator or a device.

<!-- /evidence -->
