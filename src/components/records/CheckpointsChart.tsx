"use client";

import { useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { SubPanel } from "@/components/layout/Panel";
import { formatTime } from "@/components/Time";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type CheckpointTime = {
  cpNum: number;
  time: number;
};

/** Another record laid over this one, under a key and a colour of its own. */
export type ComparedSeries = {
  /** Unique, and stable for one record, so hiding it survives the others. */
  key: string;
  label: string;
  color: string;
  cpsTimes: readonly CheckpointTime[];
};

/**
 * `gap` is what a comparison is for: how far ahead or behind each other record
 * is of this one at every checkpoint, which no amount of squinting at two
 * totals gives you.
 */
type Mode = "delta" | "total" | "gap";

const RECORD = "record";
const AVERAGE = "average";

const BASE_CONFIG = {
  [RECORD]: { label: "This record", color: "var(--color-chart-1)" },
  [AVERAGE]: { label: "Map average", color: "var(--color-chart-2)" },
} satisfies ChartConfig;

type Split = { label: string } & Record<string, number | string | undefined>;

/**
 * Left to itself, recharts lists the series in whichever order their marks
 * reached the chart — which isn't the same in every mode. The record leads,
 * then whatever it is compared with, the map average last.
 */
function inSeriesOrder<T extends { dataKey?: unknown }>(
  payload: readonly T[] | undefined,
  order: readonly string[],
) {
  const rank = (dataKey: unknown) => order.indexOf(String(dataKey));

  return [...(payload ?? [])].sort(
    (a, b) => rank(a.dataKey) - rank(b.dataKey),
  );
}

/** Short enough to fit an axis tick: the full `formatTime` never is. */
export function formatAxisTime(time: number): string {
  const sign = time < 0 ? "-" : "";
  const seconds = Math.abs(time) / 1000;
  if (seconds < 60) {
    // `Number` drops the decimal the whole seconds don't need, so a scale
    // doesn't mix "7.0s" with "11s".
    // Gaps run in tenths, and one decimal would print 0.25 as "0.3s".
    return `${sign}${Number(seconds.toFixed(seconds < 10 ? 2 : 1))}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${sign}${minutes}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}

/** A signed difference, the way a split screen shows one: "+1.234". */
export function formatGap(gap: number): string {
  const sign = gap > 0 ? "+" : gap < 0 ? "-" : "±";
  const abs = Math.abs(gap);
  return `${sign}${
    abs < 60_000 ? (abs / 1000).toFixed(3) : formatTime(abs).replace(/^00:/, "")
  }`;
}

/**
 * The API sends one split per checkpoint, each holding the time spent since the
 * previous one — the last of them is the finish line, so they add up to the
 * record time. `total` mode is what we sum here, and `gap` is the difference
 * between the sums of another series and this record's.
 *
 * Every series keeps the same key in every mode, so the legend and the tooltip
 * can name them whichever one is showing. Another series is read positionally
 * and may run short: a checkpoint it doesn't cover leaves a gap rather than a
 * wrong comparison.
 */
function buildSplits(
  cpsTimes: readonly CheckpointTime[],
  others: readonly { key: string; cpsTimes: readonly CheckpointTime[] }[],
  mode: Mode,
): Split[] {
  let elapsed = 0;
  const othersElapsed = others.map(() => 0);

  return cpsTimes.map((cp, index) => {
    elapsed += cp.time;

    const split: Split = {
      label: index === cpsTimes.length - 1 ? "Finish" : `CP ${cp.cpNum + 1}`,
      [RECORD]: mode === "delta" ? cp.time : mode === "total" ? elapsed : 0,
    };

    others.forEach((other, otherIndex) => {
      const time = other.cpsTimes[index];
      if (!time) return;

      othersElapsed[otherIndex] += time.time;
      split[other.key] =
        mode === "delta"
          ? time.time
          : mode === "total"
            ? othersElapsed[otherIndex]
            : othersElapsed[otherIndex] - elapsed;
    });

    return split;
  });
}

/** Legend that doubles as the switch for a series, the way charts usually do. */
function SeriesToggle({
  label,
  color,
  shown,
  locked,
  onToggle,
}: {
  label: React.ReactNode;
  color: string;
  shown: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={locked}
      aria-pressed={shown}
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded-sm px-1 py-0.5 text-xs transition-opacity",
        "not-disabled:cursor-pointer not-disabled:hover:opacity-80",
        !shown && "opacity-40",
      )}
    >
      <span
        className="size-2 shrink-0 rounded-[2px]"
        style={{ backgroundColor: color }}
      />
      <span className="truncate">{label}</span>
    </button>
  );
}

export default function CheckpointsChart({
  cpsTimes,
  averageCpsTimes,
  compared: allCompared = [],
  recordLabel,
}: {
  cpsTimes: readonly CheckpointTime[];
  averageCpsTimes: readonly CheckpointTime[];
  compared?: readonly ComparedSeries[];
  /**
   * Who set this record. "This record" says enough beside the map average,
   * but not among other players' records, which go by their names.
   */
  recordLabel?: string;
}) {
  // Older records were saved without their checkpoint times: there is nothing
  // of them to draw, which the chart says rather than listing an empty series.
  const compared = allCompared.filter((series) => series.cpsTimes.length > 0);
  const untimed = allCompared.filter((series) => series.cpsTimes.length === 0);

  const [pickedMode, setMode] = useState<Mode>("delta");
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const comparing = compared.length > 0;
  // Taking the last compared record away leaves nothing to measure a gap to.
  const mode = pickedMode === "gap" && !comparing ? "delta" : pickedMode;

  const config: ChartConfig = {
    ...BASE_CONFIG,
    ...(comparing &&
      recordLabel && {
        [RECORD]: { ...BASE_CONFIG[RECORD], label: recordLabel },
      }),
    ...Object.fromEntries(
      compared.map((series) => [
        series.key,
        { label: series.label, color: series.color },
      ]),
    ),
  };
  const order = [RECORD, ...compared.map((series) => series.key), AVERAGE];

  const splits = buildSplits(
    cpsTimes,
    [...compared, { key: AVERAGE, cpsTimes: averageCpsTimes }],
    mode,
  );
  const hasAverage = splits.some((split) => split[AVERAGE] !== undefined);
  // Marking every point turns into a solid band once a map has many of them.
  const sparse = splits.length <= 24;

  const available = order.filter(
    (series) =>
      // In `gap` mode this record is the zero everything is measured from,
      // drawn as the axis rather than as a series that could be hidden.
      (series !== RECORD || mode !== "gap") &&
      // The average trails a record set on purpose by tens of seconds, and
      // set against gaps of tenths it would flatten them all into the axis.
      (series !== AVERAGE || (hasAverage && mode !== "gap")),
  );
  // Dropping a series from the tree rather than hiding it is what lets the
  // vertical scale forget it: recharts reads its domain off what it renders.
  const shown = available.filter((series) => !hidden[series]);
  const showing = (series: string) => shown.includes(series);
  const colorOf = (series: string) => config[series]?.color ?? "currentColor";
  const shownCompared = compared.filter((series) => showing(series.key));

  return (
    // `shrink-0`: in the side panel this sits in a scrolling column, and a
    // squashed chart is worse than one you scroll to.
    <SubPanel className="shrink-0 gap-3 bg-sunken px-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <h3 className="m-0 text-base font-bold">Checkpoints</h3>

        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={mode}
          onValueChange={(value) => value && setMode(value as Mode)}
          aria-label="Checkpoint times display"
        >
          <ToggleGroupItem value="delta">Delta</ToggleGroupItem>
          <ToggleGroupItem value="total">Total</ToggleGroupItem>
          {comparing && <ToggleGroupItem value="gap">Gap</ToggleGroupItem>}
        </ToggleGroup>
      </div>

      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        {/* `barGap` keeps the panel showing between the bars of a checkpoint,
            so a group reads as several marks rather than one block. */}
        <ComposedChart data={splits} margin={{ top: 4, right: 8 }} barGap={2}>
          <defs>
            <linearGradient id="checkpoints-record" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-record)"
                stopOpacity={0.35}
              />
              <stop
                offset="100%"
                stopColor="var(--color-record)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>

          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            interval="preserveStartEnd"
            tickFormatter={(label: string) => label.replace("CP ", "")}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            width={48}
            tickFormatter={formatAxisTime}
          />
          <ChartTooltip
            content={({ active, label, payload }) => (
              <ChartTooltipContent
                active={active}
                label={label}
                payload={inSeriesOrder(payload, order)}
                formatter={(value, name, item) => (
                  <>
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-4">
                      <span className="max-w-40 truncate text-muted-foreground">
                        {config[String(name)]?.label ?? name}
                      </span>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {mode === "gap"
                          ? formatGap(Number(value))
                          : formatTime(Number(value))}
                      </span>
                    </span>
                  </>
                )}
              />
            )}
          />
          {mode === "delta" ? (
            order
              .filter(showing)
              .map((series) => (
                <Bar
                  key={series}
                  dataKey={series}
                  fill={colorOf(series)}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))
          ) : (
            <>
              {mode === "gap" && (
                // This record, as the line every other one is measured from.
                <ReferenceLine
                  y={0}
                  stroke="var(--color-record)"
                  strokeWidth={2}
                  ifOverflow="extendDomain"
                />
              )}
              {mode === "total" && showing(RECORD) && (
                <Area
                  dataKey={RECORD}
                  type="linear"
                  stroke="var(--color-record)"
                  strokeWidth={2}
                  fill="url(#checkpoints-record)"
                  dot={sparse && { r: 3, strokeWidth: 0 }}
                  activeDot={{ r: 5, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              )}
              {shownCompared.map((series) => (
                <Line
                  key={series.key}
                  dataKey={series.key}
                  type="linear"
                  stroke={series.color}
                  strokeWidth={2}
                  dot={sparse && { r: 2.5, strokeWidth: 0, fill: series.color }}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              ))}
              {showing(AVERAGE) && (
                <>
                  {/* In `total` mode the average runs over the area it is
                      compared with, and a thin line loses against a fill.
                      Repeating it underneath in the panel's own colour, same
                      dashes but wider, outlines each dash instead of laying a
                      solid line behind the gaps. */}
                  {mode === "total" && (
                    <Line
                      dataKey={AVERAGE}
                      type="linear"
                      stroke="var(--chart-surface)"
                      strokeWidth={5}
                      strokeDasharray="5 4"
                      dot={false}
                      activeDot={false}
                      legendType="none"
                      tooltipType="none"
                      isAnimationActive={false}
                    />
                  )}
                  <Line
                    dataKey={AVERAGE}
                    type="linear"
                    stroke="var(--color-average)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                    // Recharts draws a line in by animating its dash pattern,
                    // which fights the dashes above: the series lands at
                    // "0px, <length>" and paints nothing. Nothing here needs to
                    // animate anyway — the dialog opens on loaded data.
                    isAnimationActive={false}
                  />
                </>
              )}
            </>
          )}
        </ComposedChart>
      </ChartContainer>

      {available.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {available.map((series) => (
            <SeriesToggle
              key={series}
              label={config[series]?.label}
              color={colorOf(series)}
              shown={showing(series)}
              // The chart has to keep a series: an empty plot reads as broken.
              locked={showing(series) && shown.length === 1}
              onToggle={() =>
                setHidden((current) => ({
                  ...current,
                  [series]: !current[series],
                }))
              }
            />
          ))}
        </div>
      )}

      {untimed.length > 0 && (
        <p className="m-0 px-2 text-center text-xs text-muted-foreground">
          No checkpoint times saved for{" "}
          {untimed.map((series) => series.label).join(", ")}.
        </p>
      )}

      {mode === "gap" && (
        <p className="m-0 px-2 text-center text-xs text-muted-foreground">
          Above the line is behind {recordLabel ?? "this record"}, below it
          is ahead.
        </p>
      )}
    </SubPanel>
  );
}
