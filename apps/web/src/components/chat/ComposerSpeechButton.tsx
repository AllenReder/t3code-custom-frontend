import type { VoiceInputState } from "@t3tools/client-runtime/voice-input";
import { speechModelDownloadPercent } from "@t3tools/shared/speech";
import { msg, useGT, useMessages } from "gt-react";
import { CheckIcon, MicIcon, XIcon } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";

import { VoiceInputErrorPill } from "./VoiceInputErrorPill";
import { VoiceLevelLine } from "./VoiceLevelLine";
import { VoiceInputPill, VoiceWaveform } from "./VoiceInputPill";
import { GLASS_REVEAL, GlassLayer, followGlass } from "~/components/liquid-glass/glass-layer";
import { m, type MessageResolver } from "~/i18n/messages";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { useVoiceTranscriptionDestination } from "~/speech/useEnvironmentSpeechInput";
import {
  SILENT_LEVEL_HISTORY,
  useRetainedVoiceInputSession,
  useVoiceInputSessionActivity,
} from "~/speech/voiceInputSession";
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

/** The recording-stop square, the same shape as the composer's Interrupt glyph. */
export function StopGlyph() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
      className="size-3 text-destructive"
    >
      <rect x="2" y="2" width="8" height="8" rx="1.5" />
    </svg>
  );
}

type SpeechControlsProps = {
  state: VoiceInputState;
  shortcutLabel?: string | null | undefined;
  disabled?: boolean | undefined;
  /** Compact matches the `xs` buttons beside text-field editors. */
  size?: "default" | "compact" | undefined;
  /**
   * Errors, a model download and transcript cleanup report in `ComposerSpeechNotice`, floating
   * beside this control, so the control keeps one size in every state.
   */
  floatingStatus?: boolean | undefined;
  /** A first-use model download in progress: the mic waits as a spinner until it ends. */
  download?: DownloadProgress | undefined;
  onStart(): void;
  onStop(): void;
  /** Called when the pointer or focus reaches the idle mic, so the model loads before a press. */
  onPrewarm?: (() => void) | undefined;
};

/**
 * The one dictation control: a mic that becomes Stop while it records and a spinner while
 * dictation starts or the transcript is on its way. It never moves or grows.
 */
function ComposerSpeechButton(props: SpeechControlsProps) {
  const gt = useGT();
  const m = useMessages();
  const { phase } = props.state;
  if (phase === "error" && !props.floatingStatus) return null;
  const download = props.download ?? null;
  const recording = phase === "recording";
  // With its notice floating, a failed dictation leaves the mic ready to record again.
  const idle = (phase === "idle" || phase === "error") && download === null;
  // A failed transcription keeps its audio, so the next press retries it instead of recording.
  const retries = phase === "error" && props.state.errorCode === "transcription-failed";
  const label = idle
    ? retries
      ? gt`Retry transcription`
      : gt`Start voice input`
    : recording
      ? gt`Stop voice input`
      : (resolveSpeechPresentation(
          download ? { ...props.state, phase: "preparing" } : props.state,
          download,
          m,
        ).status ?? "");
  const showsShortcut = (idle || recording) && props.shortcutLabel;
  const onClick = () => {
    if (recording) props.onStop();
    else if (idle && !props.disabled) props.onStart();
  };

  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          size={props.size === "compact" ? "icon-xs" : "icon-sm"}
          variant="ghost"
          aria-label={label}
          aria-busy={!idle && !recording ? true : undefined}
          aria-disabled={!idle && !recording ? true : undefined}
          disabled={idle && props.disabled}
          onPointerDown={keepFocus}
          onPointerEnter={idle ? props.onPrewarm : undefined}
          onFocus={idle ? props.onPrewarm : undefined}
          onClick={onClick}
          className="shrink-0"
        />
      }
      label={
        <>
          <div>
            {label}
            {showsShortcut ? ` (${props.shortcutLabel})` : ""}
          </div>
          {recording ? <div>{gt`Esc discards the recording`}</div> : null}
        </>
      }
    >
      {idle ? <MicIcon /> : recording ? <StopGlyph /> : <Spinner aria-hidden size="sm" />}
    </SharedTooltipTrigger>
  );
}

/** Every dictation state for one editor: the mic, its error, and Skip while a transcript is cleaned up. */
export function ComposerSpeechControls(
  props: SpeechControlsProps & { onCancel(): void; onSkipPostProcessing(): void },
) {
  const gt = useGT();
  if (props.floatingStatus) return <ComposerSpeechButton {...props} />;
  if (props.state.phase === "error") {
    return (
      <VoiceInputErrorPill
        size={props.size}
        error={props.state.error}
        errorAction={props.state.errorAction}
        errorCode={props.state.errorCode}
        disabled={props.disabled ?? false}
        cancelShortcutLabel="Esc"
        onRetry={props.onStart}
        onDismiss={props.onCancel}
      />
    );
  }
  return (
    <>
      {props.state.phase !== "post-processing" ? null : (
        <Button
          type="button"
          size={props.size === "compact" ? "xs-pill" : "sm-pill"}
          variant="ghost"
          onPointerDown={keepFocus}
          onClick={props.onSkipPostProcessing}
          className="shrink-0"
        >
          {gt({ context: "verb, skips cleaning up the transcript" })`Skip`}
        </Button>
      )}
      <ComposerSpeechButton {...props} />
    </>
  );
}

/** A first-use model download, reported where the mic sits until dictation can start. */
function ComposerSpeechDownload(props: {
  progress: NonNullable<DownloadProgress>;
  onCancel(): void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { status } = resolveSpeechPresentation(
    { phase: "preparing", error: null, errorAction: null },
    props.progress,
    m,
  );
  return (
    <VoiceInputPill>
      <SharedTooltipTrigger
        render={
          <Button
            type="button"
            size="icon-sm-pill"
            variant="ghost"
            aria-label={gt`Cancel download`}
            onPointerDown={keepFocus}
            onClick={props.onCancel}
            className="shrink-0"
          />
        }
        label={gt`Cancel download`}
      >
        <XIcon />
      </SharedTooltipTrigger>
      <div role="status" className="flex min-w-0 items-center gap-2 pe-2.5">
        <Spinner aria-hidden size="sm" tone="muted" className="shrink-0" />
        <span className="min-w-0 truncate text-sm text-muted-foreground">{status}</span>
      </div>
    </VoiceInputPill>
  );
}

/**
 * While a draft records, a full row of level bars stands in for its text. It subscribes to the
 * level itself, so the editor around it does not re-render many times a second.
 */
export function ComposerDictationLevel(props: {
  ownerKey: string;
  live: boolean;
  /** `row` fills an empty draft; `pill` is the short meter that floats above a draft with text. `compact` shares the controls row. */
  size?: "row" | "pill" | "compact";
}) {
  const session = useRetainedVoiceInputSession(useVoiceTranscriptionDestination());
  const { levels } = useVoiceInputSessionActivity(session, props.ownerKey);
  // After Stop the bars hold their last shape, dimmed, until the transcript takes their place.
  return (
    <VoiceLevelLine
      revision={levels}
      history={session?.getLevelHistory() ?? SILENT_LEVEL_HISTORY}
      fadeEdges
      className={cn(
        "text-foreground",
        props.size === "pill"
          ? "h-5 w-40 shrink-0"
          : props.size === "compact"
            ? "h-5 min-w-6 flex-1"
            : "h-8 w-full",
        !props.live && "opacity-50",
      )}
    />
  );
}

/**
 * The level meter for a draft that already had text when dictation began. It floats above the
 * composer, so the text stays readable while its transcript is on the way.
 */
export function ComposerDictationLevelPill(props: { ownerKey: string; live: boolean }) {
  return (
    // The capsule is translucent; this backs it so the conversation under it does not show through.
    <div className="rounded-full bg-popover shadow-lg">
      <VoiceInputPill>
        <span className="flex items-center px-3">
          <ComposerDictationLevel size="pill" ownerKey={props.ownerKey} live={props.live} />
        </span>
      </VoiceInputPill>
    </div>
  );
}

/**
 * Silence is not a failure: its note is quiet and clears itself. True while `state` is that note,
 * which `onDismiss` ends after a moment.
 */
export function useQuietNoSpeech(state: VoiceInputState, onDismiss: () => void): boolean {
  const heardNothing = state.phase === "error" && state.errorCode === "no-speech";
  const dismiss = useEffectEvent(onDismiss);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer clears the "no speech" note
  useEffect(() => {
    if (!heardNothing) return;
    const timer = window.setTimeout(dismiss, 2_500);
    return () => window.clearTimeout(timer);
  }, [heardNothing]);
  return heardNothing;
}

/**
 * What dictation has to say while its control stays put: a failure and how to recover, a model
 * download with its cancel, or transcript cleanup with Skip. Null when there is nothing to say.
 */
export function ComposerSpeechNotice(props: {
  state: VoiceInputState;
  download: DownloadProgress;
  disabled?: boolean;
  onStart(): void;
  onCancel(): void;
  onCancelDownload(): void;
  onSkipPostProcessing(): void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { phase } = props.state;
  const heardNothing = useQuietNoSpeech(props.state, props.onCancel);

  const content =
    phase === "idle" && props.download ? (
      <ComposerSpeechDownload progress={props.download} onCancel={props.onCancelDownload} />
    ) : heardNothing ? (
      <VoiceInputPill>
        <span role="status" className="px-3 text-sm text-muted-foreground">
          {gt`No speech heard`}
        </span>
      </VoiceInputPill>
    ) : phase === "error" ? (
      <VoiceInputErrorPill
        error={props.state.error}
        errorAction={props.state.errorAction}
        errorCode={props.state.errorCode}
        disabled={props.disabled ?? false}
        cancelShortcutLabel="Esc"
        onRetry={props.onStart}
        onDismiss={props.onCancel}
      />
    ) : phase === "post-processing" ? (
      <VoiceInputPill>
        <div role="status" className="flex min-w-0 items-center gap-2 ps-3">
          <Spinner aria-hidden size="sm" tone="muted" className="shrink-0" />
          <span className="min-w-0 truncate text-sm text-muted-foreground">
            {resolveSpeechPresentation(props.state, null, m).status}
          </span>
        </div>
        <Button
          type="button"
          size="sm-pill"
          variant="ghost"
          onPointerDown={keepFocus}
          onClick={props.onSkipPostProcessing}
          className="shrink-0"
        >
          {gt({ context: "verb, skips cleaning up the transcript" })`Skip`}
        </Button>
      </VoiceInputPill>
    ) : null;
  // The capsules are translucent; this backs them so text under the notice does not show through.
  return content ? (
    <div className="absolute end-0 bottom-full z-20 mb-2 w-max max-w-[min(22rem,100%)] rounded-full bg-popover shadow-lg">
      {content}
    </div>
  ) : null;
}

function formatElapsed(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Reads the level itself, so the composer around it does not re-render with every level. */
function LiveWaveform(props: { ownerKey: string }) {
  const session = useRetainedVoiceInputSession(useVoiceTranscriptionDestination());
  return <VoiceWaveform level={useVoiceInputSessionActivity(session, props.ownerKey).level} />;
}

function RecordingStatus(props: {
  ownerKey: string;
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
        {preparing ? <VoiceWaveform level={0} /> : <LiveWaveform ownerKey={props.ownerKey} />}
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
  /** The draft that owns the recording; the waveform reads its level. */
  ownerKey: string;
  recordingStartedAt?: number | null | undefined;
  disabled?: boolean;
  onStart(): void;
  /** Called when the pointer or focus reaches the idle mic, so the model loads before a press. */
  onPrewarm?: (() => void) | undefined;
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
                ownerKey={props.ownerKey}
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
          onPointerEnter={idle ? props.onPrewarm : undefined}
          onFocus={idle ? props.onPrewarm : undefined}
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
