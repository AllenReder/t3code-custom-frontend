import { useGT } from "gt-react";
import type { ComponentProps, ReactNode, Ref } from "react";

import { GlassInput } from "~/components/liquid-glass/glass-input";

type FindFieldProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** The close button: a droplet that pinches off while there is text. */
  onClose: () => void;
  "aria-label": string;
  placeholder: string;
  /** The match count and the step buttons, inside the glass while there is text. */
  end: ReactNode;
  /** Sets the width; without a `w-*` class the field is 18rem wide. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
} & Pick<ComponentProps<"input">, "maxLength" | "onKeyDown">;

/**
 * A find bar's field. Empty, it is the field alone (Escape closes the bar); with text the match
 * count and step buttons sit in the glass and the close button pinches off as its droplet.
 */
export function FindField({ onClose, onValueChange, end, ...props }: FindFieldProps) {
  const gt = useGT();
  return (
    <GlassInput
      type="text"
      role="searchbox"
      spellCheck={false}
      autoComplete="off"
      size="sm"
      droplet={{ label: gt`Close find`, onPress: onClose }}
      endClassName="gap-0.5 opacity-100! [&_button]:rounded-full"
      onValueChange={(next) => onValueChange(next)}
      end={props.value ? end : undefined}
      {...props}
    />
  );
}
