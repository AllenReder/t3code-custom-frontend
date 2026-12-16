import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { RangeSlider } from "~/components/liquid-glass/controls/RangeSlider";
import { cn } from "~/lib/utils";

type SettingSliderProps = {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  label: string;
  id?: string;
  className?: string;
};

const CHANGE_INTERVAL_MS = 80;

export function SettingSlider({
  value,
  onChange,
  min,
  max,
  step,
  label,
  id,
  className,
}: SettingSliderProps) {
  const latest = useRef(value);
  const lastSent = useRef(value);
  const timer = useRef<number | null>(null);
  const pending = useRef<number | null>(null);
  const lastEmit = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [localValue, setLocalValue] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  const decimals = (String(step).split(".")[1] ?? "").length;

  if (!dragging && value !== prevValue) {
    setPrevValue(value);
    setLocalValue(value);
  }

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the throttled settings timer when the slider unmounts.
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- resyncs the refs that dedupe emitted values with the setting after every commit outside a drag.
  useLayoutEffect(() => {
    if (dragging) return;
    latest.current = value;
    lastSent.current = value;
  });

  const emit = (next: number) => {
    lastEmit.current = performance.now();
    lastSent.current = next;
    onChange(next);
  };

  const flush = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current === null) return;
    const next = pending.current;
    pending.current = null;
    if (next !== lastSent.current) emit(next);
  };

  const handleChange = (next: number) => {
    const rounded = Number(next.toFixed(decimals));
    if (rounded === latest.current) return;
    latest.current = rounded;
    setLocalValue(rounded);
    if (!dragging) {
      if (rounded !== lastSent.current) emit(rounded);
      return;
    }
    pending.current = rounded;
    if (timer.current !== null) return;
    const elapsed = performance.now() - lastEmit.current;
    if (elapsed >= CHANGE_INTERVAL_MS) {
      pending.current = null;
      emit(rounded);
      return;
    }
    timer.current = window.setTimeout(() => {
      timer.current = null;
      flush();
    }, CHANGE_INTERVAL_MS - elapsed);
  };

  return (
    <div
      className={cn("min-w-0 flex-1", className)}
      onPointerDownCapture={() => {
        setDragging(true);
        if (timer.current !== null) {
          window.clearTimeout(timer.current);
          timer.current = null;
        }
      }}
      onPointerUpCapture={() => {
        setDragging(false);
        flush();
      }}
      onPointerCancelCapture={() => {
        setDragging(false);
        flush();
      }}
    >
      <RangeSlider
        aria-label={label}
        {...(id !== undefined ? { id } : {})}
        label=""
        max={max}
        min={min}
        onChange={handleChange}
        showValue={false}
        size="sm"
        step={step}
        value={localValue}
      />
    </div>
  );
}
