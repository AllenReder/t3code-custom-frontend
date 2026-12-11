import { useAtomValue } from "@effect/atom-react";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  type LimitPool,
  type LimitPoolWindow,
} from "@t3tools/shared/usageLimits";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { T, useGT, useMessages } from "gt-react";
import { Fragment, useState } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { Button } from "../ui/button";
import { RefreshIcon } from "../ui/refresh-icon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { barColor, usePaceMark } from "./UsageLimits";

/** Lays "5 天 23 小时" or "4h 59m" across the number and unit columns so units line up between rows. */
function ResetCells({ text }: { readonly text: string }) {
  const tokens = text.trim().split(/\s*(\d+)\s*/);
  const cell = "text-2xs tabular-nums text-muted-foreground";
  // A locale that puts the unit first, or any other shape, keeps the whole text in one cell.
  if (tokens[0] !== "" || tokens.length < 3 || tokens.length > 5) {
    return <span className={`col-span-4 col-start-2 pl-2 text-right ${cell}`}>{text}</span>;
  }
  const pairs = tokens.length === 5 ? [1, 3] : [3];
  return pairs.map((column, index) => (
    <Fragment key={column}>
      <span
        className={`${column === 1 ? "col-start-2 pl-2" : "col-start-4 pl-1"} text-right ${cell}`}
      >
        {tokens[index * 2 + 1]}
      </span>
      <span className={`pl-0.5 ${cell}`}>{tokens[index * 2 + 2]}</span>
    </Fragment>
  ));
}

function PoolRow({
  pool,
  color,
  now,
}: {
  readonly pool: LimitPoolWindow;
  readonly color: string;
  readonly now: number;
}) {
  const m = useMessages();
  // Sorted by time, so the first reset still ahead is the next one.
  const nextReset = pool.resets.find((reset) => reset.at > now);
  // The tick marks where even spending would be by now, as the usage page draws it.
  const [barRef, paceMark] = usePaceMark(pool.paceRemainingPercent);
  return (
    <div className="col-span-full grid grid-cols-subgrid items-baseline gap-y-1">
      <span className="col-start-1 min-w-0 truncate text-xs text-muted-foreground">
        {pool.label}
      </span>
      {/* The reset sits beside the percentage, so a window takes two lines instead of three. */}
      {nextReset ? <ResetCells text={formatDuration(nextReset.at - now, m)} /> : null}
      {/* The bar reads as remaining usage, so the percentage needs no "left" after it. */}
      <span className="col-start-6 pl-1.5 text-right text-xs font-medium tabular-nums text-foreground">
        {pool.remainingPercent}%
      </span>
      <div ref={barRef} className="relative col-span-full h-1.5 w-full">
        {/* Clip both layers so the pace gap exposes even a translucent surface. */}
        <div className="absolute inset-0" style={paceMark?.gap}>
          <div className="absolute inset-0 rounded-full bg-muted" />
          <div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{ width: `${pool.remainingPercent}%`, backgroundColor: color }}
          />
        </div>
        {paceMark ? (
          <span
            aria-hidden
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
            style={paceMark.tick}
          />
        ) : null}
      </div>
    </div>
  );
}

// This hover card leaves out Antigravity's Claude and GPT quota ("3p-*" windows).
const isAntigravityThirdPartyWindow = (window: LimitPoolWindow) =>
  window.id.startsWith("3p-") || /claude|gpt/i.test(window.label);

// With only Gemini left, its group prefix says nothing: name windows as Codex and Claude do.
const KIND_LABELS: Partial<Record<LimitPoolWindow["kind"], string>> = {
  session: "Session",
  weekly: "Weekly",
};

function previewWindows(pool: LimitPool) {
  const windows = displayLimitWindows(pool);
  if (pool.driver !== "antigravity") return windows;
  return windows
    .filter((window) => !isAntigravityThirdPartyWindow(window))
    .map((window) => ({ ...window, label: KIND_LABELS[window.kind] ?? window.label }));
}

function PoolPreview({ pool, now }: { readonly pool: LimitPool; readonly now: number }) {
  const windows = previewWindows(pool);
  if (windows.length === 0) return null;
  const label = providerClients.get(pool.driver)?.label ?? String(pool.driver);
  const color = barColor(pool.driver);
  return (
    <section className="col-span-full grid grid-cols-subgrid gap-y-2">
      <h3 className="col-span-full flex items-center gap-1.5 text-xs font-medium text-foreground">
        <ProviderInstanceIcon
          driverKind={pool.driver}
          displayName={label}
          indicatorBackground="var(--popover)"
          className="size-4"
          iconClassName="size-3 text-foreground/80"
        />
        {label}
      </h3>
      <div className="col-span-full grid grid-cols-subgrid gap-y-1.5">
        {windows.map((window) => (
          <PoolRow key={`${window.kind}:${window.id}`} pool={window} color={color} now={now} />
        ))}
      </div>
    </section>
  );
}

/** Compact limits for every provider on every environment; the hover card on the sidebar's usage button. */
export function UsageLimitsPreview() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const [refreshing, setRefreshing] = useState(false);
  // A minute is the finest the reset countdowns and pace marks show.
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const pools = collectLimitPools(collectLimitAccounts(presentations), now);
  const gt = useGT();

  // The usage page's Limits refresh at its manual setting: providers read their limits again.
  const refresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    void settlePromise(() =>
      Promise.all(
        [...presentations].flatMap(([environmentId, presentation]) => {
          if (presentation.connection.phase !== "connected" || presentation.serverConfig === null)
            return [];
          return [
            refreshUsageLimits(environmentId, () =>
              refreshProviders({
                environmentId,
                input: { limitsOnly: true, fresh: true },
              }),
            ),
          ];
        }),
      ),
    ).finally(() => setRefreshing(false));
  };

  return (
    // Every row shares these columns (label, number, unit, number, unit, percentage) through subgrids.
    <div className="grid w-72 max-w-[calc(100vw-2rem)] grid-cols-[minmax(0,1fr)_repeat(5,auto)] gap-y-3 p-3">
      <div className="col-span-full flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-foreground">
          <T>Usage</T>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-2xs text-muted-foreground">
            <T>All providers</T>
          </span>
          <SharedTooltipTrigger
            render={
              <Button
                aria-label={gt`Refresh limits`}
                disabled={refreshing}
                onClick={refresh}
                size="icon-micro"
                variant="ghost-muted"
              />
            }
            label={gt`Refresh limits`}
          >
            <RefreshIcon refreshing={refreshing} />
          </SharedTooltipTrigger>
        </span>
      </div>
      {pools.length === 0 ? (
        <p className="col-span-full text-xs text-muted-foreground">
          <T>No provider reports subscription limits.</T>
        </p>
      ) : (
        pools.map((pool) => <PoolPreview key={pool.driver} pool={pool} now={now} />)
      )}
    </div>
  );
}
