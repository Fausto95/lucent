import { PLATFORM } from "lucent:platform";
import { UIColor, UIFont, UILabel, UISlider } from "lucent:ios/UIKit";
import { RatingBar } from "lucent:android/android.widget";
import { Flex, effect, expose, signal } from "lucent:ui";
import { clamp, stars } from "./stars.lucent";

export type RatingProps = {
  /** The stars shown filled, from 0 to max. */
  value: number;
  /** How many stars: 5 by default. */
  max?: number;
  /** A star was tapped: the new value. */
  onChange?: (value: number) => void;
};

export function Rating(props: RatingProps) {
  // The value shown: React's, until a tap or clear() changes it before React does.
  const shown = signal(0);
  effect(() => shown.set(clamp(props.value, props.max ?? 5)));

  const pick = (n: number) => {
    if (n === shown.peek()) return;
    shown.set(n);
    props.onChange?.(n);
  };

  expose({
    clear: () => pick(0),
    value: (): number => shown.peek(),
  });

  if (PLATFORM === "ios") {
    return (
      <Flex style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
        <UILabel
          text={stars(shown.get(), props.max ?? 5)}
          textColor={UIColor.systemYellow}
          font={UIFont.systemFont(28)}
        />
        <UISlider
          minimumValue={0}
          maximumValue={props.max ?? 5}
          value={shown.get()}
          onValueChanged={(slider) => pick(Math.round(slider.value))}
        />
      </Flex>
    );
  } else {
    return (
      <RatingBar
        numStars={props.max ?? 5}
        stepSize={1}
        rating={shown.get()}
        onRatingBarChange={(_bar, rating, fromUser) => {
          if (fromUser) pick(Math.round(rating));
        }}
      />
    );
  }
}
