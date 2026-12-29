import { PLATFORM } from "lucent:platform";
import { effect, signal, expose } from "lucent:ui";
import { Animation, Color, Text } from "lucent:swiftui";
import { Modifier, Spring, Text as CText, animateFloatAsState, spring, sp } from "lucent:compose";
import { clamp, stars } from "./stars.lucent";

/** A controlled score follows value. An uncontrolled one resets when its list item changes. */
export function StarPicker(props: {
  itemId: string;
  value?: number;
  defaultValue?: number;
  reduceMotion?: boolean;
  onChange?: (value: number) => void;
}) {
  const local = signal(0);
  let item: string | null = null;
  effect(() => {
    if (item !== props.itemId) {
      item = props.itemId;
      local.set(clamp(props.defaultValue ?? 0, 5));
    }
  });
  const score = () => clamp(props.value ?? local.get(), 5);
  const pick = (next: number) => {
    if (next === score()) return;
    if (props.value === undefined) local.set(next);
    props.onChange?.(next);
  };
  const advance = () => pick((score() + 1) % 6);
  expose({ clear: () => pick(0), value: (): number => score() });
  const scale = () => (props.reduceMotion || score() === 0 ? 1 : 1.12);
  if (PLATFORM === "ios") {
    return (
      <Text
        foregroundStyle={Color.orange}
        onTapGesture={advance}
        scaleEffect={scale()}
        animation={[Animation.spring({ response: 0.25, dampingFraction: 0.7 }), { value: scale() }]}
      >
        {stars(score(), 5)}
      </Text>
    );
  }
  const pop = animateFloatAsState(scale(), spring({ dampingRatio: Spring.DampingRatioHighBouncy }));
  return (
    <CText
      text={stars(score(), 5)}
      fontSize={sp(26)}
      modifier={Modifier.clickable(advance).scale(pop.value)}
    />
  );
}
