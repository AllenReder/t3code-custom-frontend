import { useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import type { ComponentProps, KeyboardEvent, ReactNode, Ref } from "react";

import { GlassInput } from "~/components/liquid-glass/glass-input";

type SearchFieldProps = {
  value: string;
  /** Every change of the text; the droplet and Escape report `""`. */
  onValueChange: (value: string, event: Event) => void;
  "aria-label": string;
  /** `xs` (28px) for a compact spot. */
  size?: "xs" | "sm";
  /** Replaces the search icon, for a spinner while results load. */
  icon?: ReactNode;
  /** Inside the glass after the text, such as a `/` shortcut hint. */
  end?: ReactNode;
  /** Sets the width; without a `w-*` class the field is 18rem wide. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
} & Pick<
  ComponentProps<"input">,
  | "autoComplete"
  | "aria-activedescendant"
  | "aria-autocomplete"
  | "aria-controls"
  | "aria-expanded"
  | "autoFocus"
  | "dir"
  | "disabled"
  | "enterKeyHint"
  | "id"
  | "maxLength"
  | "name"
  | "onBlur"
  | "onFocus"
  | "onKeyDown"
  | "placeholder"
  | "role"
  | "spellCheck"
>;

/**
 * A standalone search box: a glass capsule whose clear button pinches off as a droplet once there
 * is text. Escape clears the text and keeps an enclosing dialog open; with no text it reaches the
 * caller's `onKeyDown` (a handler that calls `preventDefault` keeps Escape for itself).
 */
export function SearchField({
  size = "sm",
  icon,
  onKeyDown,
  onValueChange,
  value,
  ...props
}: SearchFieldProps) {
  const gt = useGT();
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // An Escape that belongs to the IME cancels the composition, not the dialog.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    // A held key repeats after the clear and must not close the dialog the clear spared.
    if (!value && !event.repeat) return;
    event.preventDefault();
    event.stopPropagation();
    if (value) onValueChange("", event.nativeEvent);
  };
  return (
    <GlassInput
      type="text"
      role="searchbox"
      spellCheck={false}
      autoComplete="off"
      size={size}
      start={icon ?? <SearchIcon aria-hidden />}
      clearLabel={gt`Clear search`}
      value={value}
      onValueChange={(next, details) => onValueChange(next, details.event)}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
}
