import type { VoiceInputState } from "@t3tools/client-runtime/voice-input";
import { speechModelDownloadPercent } from "@t3tools/shared/speech";
import { msg, useGT, useMessages } from "gt-react";
import { CheckIcon, MicIcon, XIcon } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";

import { VoiceInputErrorPill } from "./VoiceInputErrorPill";
import { VoiceInputPill, VoiceWaveform } from "./VoiceInputPill";
import { GLASS_REVEAL, GlassLayer, followGlass } from "~/components/liquid-glass/glass-layer";
import { m, type MessageResolver } from "~/i18n/messages";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

type DownloadProgress = { downloaded: number; total: number } | null;

const keepFocus = (event: PointerEvent) => event.preventDefault();

/** One short status line per phase; also mirrored into the preview annotation editor. */
export function resolveSpeechPresentation(
  state: VoiceInputState,
  progress: DownloadProgress,
  resolve: MessageResolver = m,
): { status: string | null; active: boolean } {
  switch (state.phase) {
    case "idle":
      return { status: null, active: false };
    case "error":
      return { status: state.error ?? resolve(msg("Voice input failed")), active: false };
    case "preparing":
      return {
        status: progress
          ? resolve(
              msg`Downloading model ${{
                percent: speechModelDownloadPercent(
                  progress.downloaded,
                  Math.max(1, progress.total),
                ),
              }}%`,
            )
          : resolve(msg("Starting…")),
        active: true,
      };
    case "recording":
      return {
        status: resolve(msg({ context: "voice input status" })`Recording`),
        active: true,
      };
    case "transcribing":
      return { status: resolve(msg("Transcribing…")), active: true };
    case "post-processing":
      return { status: resolve(msg("Cleaning up…")), active: true };
  }
}

function formatElapsed(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function RecordingStatus(props: {
  level: number;
  preparing: boolean;
  recordingStartedAt?: number | null | undefined;
  recordingLimitSeconds?: number | undefined;
  /** Keeps the last time shown, for the closing body after a cancel. */
  frozen?: boolean | undefined;
}) {
  const { preparing, recordingStartedAt, frozen } = props;
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    recordingStartedAt ? Math.max(0, Math.floor((Date.now() - recordingStartedAt) / 1_000)) : 0,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the timer displaying the native recording duration
  useEffect(() => {
    if (preparing || frozen) return;
    const startedAt = recordingStartedAt ?? Date.now();
    const tick = () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1_000));
    // At once: a body kept from the last recording still shows that one's time.
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [preparing, frozen, recordingStartedAt]);

  return (
    <>
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          preparing ? "bg-muted-foreground/40" : "bg-destructive",
        )}
      />
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {formatElapsed(preparing ? 0 : elapsedSeconds)}
        {props.recordingLimitSeconds !== undefined
          ? ` / ${formatElapsed(props.recordingLimitSeconds)}`
          : ""}
      </span>
      <div className="me-1.5 flex w-16 min-w-0 shrink grow">
        <VoiceWaveform level={props.level} />
      </div>
    </>
  );
}

function ShortcutTooltip(props: {
  label: string;
  shortcut?: string | null | undefined;
  children: ReactElement;
}) {
  return (
    <SharedTooltipTrigger
      render={props.children}
      label={
        <>
          {props.label}
          {props.shortcut ? ` (${props.shortcut})` : ""}
        </>
      }
    />
  );
}

export function ComposerSpeechButton(props: {
  state: VoiceInputState;
  shortcutLabel?: string | null;
  disabled?: boolean;
  /** Compact matches the `xs` buttons beside text-field editors. */
  size?: "default" | "compact";
  onStart(): void;
}) {
  const gt = useGT();
  if (props.state.phase !== "idle") return null;
  const label = gt`Start voice input`;

  return (
    <ShortcutTooltip label={label} shortcut={props.shortcutLabel}>
      <Button
        type="button"
        size={props.size === "compact" ? "icon-xs" : "icon-sm"}
        variant="ghost"
        aria-label={label}
        disabled={props.disabled}
        onPointerDown={keepFocus}
        onClick={() => {
          if (!props.disabled) props.onStart();
        }}
        className="shrink-0"
      >
        <MicIcon />
      </Button>
    </ShortcutTooltip>
  );
}

export function ComposerSpeechRecordingPill(props: {
  state: VoiceInputState;
  progress: DownloadProgress;
  finishShortcutLabel?: string | null;
  cancelShortcutLabel?: string | null;
  level: number;
  recordingStartedAt?: number | null | undefined;
  recordingLimitSeconds?: number | undefined;
  /** Compact matches the `xs` buttons beside text-field editors. */
  size?: "default" | "compact";
  onStart(): void;
  disabled?: boolean;
  onStop(): void;
  onCancel(): void;
  onSkipPostProcessing(): void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { phase } = props.state;
  const compact = props.size === "compact";
  if (phase === "error") {
    return (
      <VoiceInputErrorPill
        size={props.size}
        error={props.state.error}
        errorAction={props.state.errorAction}
        errorCode={props.state.errorCode}
        disabled={props.disabled ?? false}
        cancelShortcutLabel={props.cancelShortcutLabel ?? null}
        onRetry={props.onStart}
        onDismiss={props.onCancel}
      />
    );
  }
  const presentation = resolveSpeechPresentation(props.state, props.progress, m);
  if (!presentation.active) return null;
  const recording = phase === "recording";
  const starting = phase === "preparing" && props.progress === null;
  const showRecordingLayout = starting || recording;
  const trailing = showRecordingLayout || phase === "post-processing";

  return (
    <VoiceInputPill size={props.size}>
      <ShortcutTooltip label={gt`Cancel voice input`} shortcut={props.cancelShortcutLabel}>
        <Button
          type="button"
          size={compact ? "icon-xs-pill" : "icon-sm-pill"}
          variant="ghost"
          aria-label={gt`Cancel voice input`}
          onPointerDown={keepFocus}
          onClick={props.onCancel}
          className="shrink-0"
        >
          <XIcon />
        </Button>
      </ShortcutTooltip>
      <div
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 overflow-hidden",
          !trailing && "pe-2.5",
        )}
        role="status"
        aria-live={recording ? "off" : "polite"}
        aria-label={presentation.status ?? undefined}
      >
        {showRecordingLayout ? (
          <>
            {starting && <span className="sr-only">{presentation.status}</span>}
            <RecordingStatus
              preparing={starting}
              level={starting ? 0 : props.level}
              recordingStartedAt={props.recordingStartedAt}
              recordingLimitSeconds={props.recordingLimitSeconds}
            />
          </>
        ) : (
          <>
            <Spinner aria-hidden size="sm" tone="muted" className="shrink-0" />
            <span className="min-w-0 truncate text-sm text-muted-foreground">
              {presentation.status}
            </span>
          </>
        )}
      </div>
      {phase === "post-processing" ? (
        <Button
          type="button"
          size={compact ? "xs-pill" : "sm-pill"}
          variant="ghost"
          onPointerDown={keepFocus}
          onClick={props.onSkipPostProcessing}
          className="shrink-0"
        >
          {gt({ context: "verb, skips cleaning up the transcript" })`Skip`}
        </Button>
      ) : showRecordingLayout ? (
        <ShortcutTooltip label={gt`Finish voice input`} shortcut={props.finishShortcutLabel}>
          <Button
            type="button"
            size={compact ? "icon-xs-pill" : "icon-sm-pill"}
            aria-label={gt`Finish voice input`}
            disabled={starting}
            onPointerDown={keepFocus}
            onClick={props.onStop}
            className="shrink-0"
          >
            {starting ? <Spinner aria-hidden /> : <CheckIcon />}
          </Button>
        </ShortcutTooltip>
      ) : null}
    </VoiceInputPill>
  );
}

/** Grows from nothing to what it holds, and back. */
function GlassGrow({ open, children }: { open: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the content in the DOM so its box can transition to the new width
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => setNatural(parseFloat(getComputedStyle(el).width));
    measure();
    return observeResize(el, measure);
  }, []);
  const width = open ? natural : 0;
  return (
    <div
      aria-hidden={!open || undefined}
      inert={!open}
      className={cn(
        "overflow-hidden [interpolate-size:numeric-only] transition-[width]",
        GLASS_REVEAL,
      )}
      style={{ width }}
    >
      <div ref={inner} className="flex w-max items-center gap-2 ps-0.5 pe-2">
        {children}
      </div>
    </div>
  );
}

// GlassActionButton's droplet room at its small size (px): apart it floats beside the body (its
// size and a gap), merged it keeps its icon's slot, and at rest the droplet is the whole body.
const DROPLET = { apart: 52, merged: 30, rest: 32 };
// While the glass swells on a landed transcript, the content stretches with it.
const BEND: CSSProperties = { scale: "var(--glass-bend, 1)" };
const CHECK_HOLD_MS = 900;

/**
 * The composer's dictation in one body of liquid glass. At rest it is the microphone; recording,
 * the body grows out of it and the finish button buds off as GlassActionButton's droplet; on
 * finish the droplet melts back in and spins, and a landed transcript draws a check before the
 * body is the microphone again.
 */
export function ComposerSpeechDroplet(props: {
  state: VoiceInputState;
  progress: DownloadProgress;
  /** Counts transcripts committed into the composer; each change shows the check once. */
  landed: number;
  shortcutLabel?: string | null;
  finishShortcutLabel?: string | null;
  cancelShortcutLabel?: string | null;
  level: number;
  recordingStartedAt?: number | null | undefined;
  disabled?: boolean;
  onStart(): void;
  onStop(): void;
  onCancel(): void;
  onSkipPostProcessing(): void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { phase } = props.state;
  const [checked, setChecked] = useState(props.landed);
  const checking = phase === "idle" && checked !== props.landed;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the timer that turns the landed check back into the microphone
  useEffect(() => {
    if (checked === props.landed) return;
    const timer = window.setTimeout(() => setChecked(props.landed), CHECK_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [checked, props.landed]);
  // The closing body keeps the face it had, rather than emptying as it shrinks.
  const [face, setFace] = useState(phase);
  if (phase !== "idle" && phase !== face) setFace(phase);

  if (phase === "error") {
    return (
      <VoiceInputErrorPill
        error={props.state.error}
        errorAction={props.state.errorAction}
        errorCode={props.state.errorCode}
        disabled={props.disabled ?? false}
        cancelShortcutLabel={props.cancelShortcutLabel ?? null}
        onRetry={props.onStart}
        onDismiss={props.onCancel}
      />
    );
  }

  const idle = phase === "idle";
  const presentation = resolveSpeechPresentation(
    { ...props.state, phase: face },
    props.progress,
    m,
  );
  const starting = phase === "preparing" && props.progress === null;
  const listening = starting || phase === "recording";
  const faceListening = face === "recording" || (face === "preparing" && props.progress === null);
  const startLabel = gt`Start voice input`;
  const finishLabel = gt`Finish voice input`;

  return (
    <div
      data-glass-host=""
      data-glass-tempo="quick"
      className={cn(
        "relative inline-flex h-8 shrink-0 items-center rounded-full text-foreground transition-[padding]",
        GLASS_REVEAL,
      )}
      style={{ paddingRight: idle ? DROPLET.rest : DROPLET.merged }}
      // Non-live glass is redrawn only when measured; the body growing and the droplet's room
      // changing are CSS transitions (bubbling up to here), so the glass follows each one.
      onTransitionRun={(event) => followGlass(event.currentTarget)}
    >
      <GlassLayer
        material="clear"
        droplet={listening ? "apart" : "merged"}
        pulse={props.landed}
        pulseHold={0.7}
      />
      <GlassGrow open={!idle}>
        <ShortcutTooltip label={gt`Cancel voice input`} shortcut={props.cancelShortcutLabel}>
          <button
            type="button"
            aria-label={gt`Cancel voice input`}
            onPointerDown={keepFocus}
            onClick={props.onCancel}
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-4"
          >
            <XIcon />
          </button>
        </ShortcutTooltip>
        <div
          className="flex items-center gap-2"
          style={BEND}
          role="status"
          aria-live={face === "recording" ? "off" : "polite"}
          aria-label={presentation.status ?? undefined}
        >
          {faceListening ? (
            <>
              {face === "preparing" && <span className="sr-only">{presentation.status}</span>}
              <RecordingStatus
                preparing={face === "preparing"}
                level={face === "preparing" ? 0 : props.level}
                recordingStartedAt={props.recordingStartedAt}
                frozen={idle}
              />
            </>
          ) : (
            <span className="text-sm text-muted-foreground">{presentation.status}</span>
          )}
          {face === "post-processing" ? (
            <button
              type="button"
              onPointerDown={keepFocus}
              onClick={props.onSkipPostProcessing}
              className="-me-1 h-6 shrink-0 cursor-pointer rounded-full px-2 text-sm font-medium outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {gt({ context: "verb, skips cleaning up the transcript" })`Skip`}
            </button>
          ) : null}
        </div>
      </GlassGrow>
      <span
        aria-hidden
        className={cn("shrink-0 transition-[width]", GLASS_REVEAL)}
        style={{ width: listening ? DROPLET.apart - DROPLET.merged : 0 }}
      />
      <ShortcutTooltip
        label={idle ? startLabel : finishLabel}
        shortcut={idle ? props.shortcutLabel : props.finishShortcutLabel}
      >
        <button
          type="button"
          data-glass-drop=""
          aria-label={idle ? startLabel : finishLabel}
          aria-hidden={!idle && !listening ? true : undefined}
          tabIndex={!idle && !listening ? -1 : undefined}
          disabled={idle ? props.disabled : phase !== "recording"}
          onPointerDown={keepFocus}
          onClick={idle ? props.onStart : props.onStop}
          className={cn(
            "absolute top-0 right-0 flex size-8 cursor-pointer items-center justify-center rounded-full outline-none transition-[translate,color] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default [&_svg]:size-4",
            GLASS_REVEAL,
            idle && !checking ? "text-foreground disabled:opacity-50" : "text-message-action",
          )}
          style={{ ...BEND, translate: idle || listening ? undefined : "-3px" }}
        >
          <span
            key={checking ? "checking" : phase}
            className="flex"
            style={{ translate: "var(--glass-drop-x, 0px)" }}
            data-glass-in=""
          >
            {checking ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            ) : idle ? (
              <MicIcon aria-hidden />
            ) : phase === "recording" ? (
              <CheckIcon aria-hidden strokeWidth={2.5} />
            ) : (
              <Spinner aria-hidden size="sm" tone="muted" />
            )}
          </span>
        </button>
      </ShortcutTooltip>
    </div>
  );
}
