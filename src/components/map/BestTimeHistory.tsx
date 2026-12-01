"use client";

import { skipToken, useQuery } from "@apollo/client/react";
import { formatDistanceStrict } from "date-fns";
import { memo, useState } from "react";
import { CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { gql } from "@/app/__generated__";
import type { BestTimeHistoryFragment } from "@/app/__generated__/graphql";
import FormattedDate from "@/components/FormattedDate";
import { SubPanel } from "@/components/layout/Panel";
import MPFormat, { MPFormatLink } from "@/components/MPFormat";
import NoPropagationLink from "@/components/NoPropagationLink";
import { formatAxisTime, formatGap } from "@/components/records/CheckpointsChart";
import {
  Leaderboard,
  LeaderboardBody,
  LeaderboardCell,
  LeaderboardHead,
  LeaderboardHeader,
  LeaderboardRow,
  NameCell,
  RankCell,
  TimeCell,
  WideOnlyCell,
  WideOnlyHead,
  DATE_COLUMN,
  TIME_COLUMN,
} from "@/components/tables/Leaderboard";
import {
  TableError,
  TableMessage,
  TableSkeleton,
} from "@/components/tables/TableStates";
import Time, { formatTime } from "@/components/Time";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CLEARS_COMPARISON } from "@/hooks/useRecordComparison";
import { selectableRowProps, useRowSelection } from "@/hooks/useRowSelection";
import { formatDate, formatFull, parseApiDate } from "@/lib/date";

export const BEST_TIME_HISTORY_FRAGMENT = gql(/* GraphQL */ `
  fragment BestTimeHistory on BestTimeHistoryEntry {
    id
    time
    previousTime
    recordDate
    beatenDate
    player {
      login
      name
    }
  }
`);

const GET_MAP_BEST_TIME_HISTORY = gql(/* GraphQL */ `
  query GetMapBestTimeHistory($gameId: String!) {
    map(gameId: $gameId) {
      id
      bestTimeHistory {
        ...BestTimeHistory
      }
    }
  }
`);

const GET_EVENT_MAP_BEST_TIME_HISTORY = gql(/* GraphQL */ `
  query GetEventMapBestTimeHistory(
    $eventHandle: String!
    $editionId: Int!
    $gameId: String!
  ) {
    event(handle: $eventHandle) {
      edition(editionId: $editionId) {
        map(gameId: $gameId) {
          bestTimeHistory {
            ...BestTimeHistory
          }
        }
      }
    }
  }
`);

type Entry = BestTimeHistoryFragment;

const COLUMNS = 6;
const GAIN_COLUMN = "w-20 sm:w-24 xl:w-28";
const HELD_COLUMN = "w-28 xl:w-32";

/**
 * `date` lays the records out on a calendar, the way the R1 actually evolved;
 * `steps` gives each new R1 the same room, which is what a map whose first
 * dozen R1s all date from the day it was imported needs to be read at all.
 */
type Scale = "date" | "steps";

const SERIES = "r1";
const CONFIG = {
  [SERIES]: { label: "R1", color: "var(--color-time)" },
} satisfies ChartConfig;

type Point = {
  x: number;
  [SERIES]: number;
  /** The record that set this R1; missing on the point that carries the
   * current one up to today. */
  entry?: Entry;
};

/**
 * The R1 drawn as a staircase: each record holds its step until the one that
 * beat it. On the calendar, the current R1 is carried on to today so its step
 * shows how long it has stood.
 */
function buildPoints(history: readonly Entry[], scale: Scale): Point[] {
  const points: Point[] = history.map((entry, index) => ({
    x: scale === "date" ? parseApiDate(entry.recordDate).valueOf() : index + 1,
    [SERIES]: entry.time,
    entry,
  }));

  const current = history.at(-1);
  if (scale === "date" && current) {
    points.push({ x: Date.now(), [SERIES]: current.time });
  }

  return points;
}

/** A handful of dates spread evenly from the first R1 to today. */
function dateTicks(points: readonly Point[]): number[] {
  const first = points[0]?.x ?? 0;
  const last = points.at(-1)?.x ?? first;
  if (last === first) return [first];

  const count = 5;
  return Array.from(
    { length: count },
    (_, index) => first + ((last - first) * index) / (count - 1),
  );
}

/** How long a record stayed the R1, or has been so far. */
function heldFor(entry: Entry): string {
  return formatDistanceStrict(
    entry.beatenDate ? parseApiDate(entry.beatenDate) : new Date(),
    parseApiDate(entry.recordDate),
  );
}

function HistoryTooltip({ entry }: { entry: Entry }) {
  return (
    <div className="grid min-w-44 gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <div className="max-w-56 truncate font-medium">
        <MPFormat>{entry.player.name}</MPFormat>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Time</span>
        <span className="font-mono font-medium tabular-nums">
          {formatTime(entry.time)}
        </span>
      </div>
      {entry.previousTime != null && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Gain</span>
          <span className="font-mono font-medium tabular-nums">
            {formatGap(entry.time - entry.previousTime)}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Set on</span>
        <span className="tabular-nums">{formatFull(entry.recordDate)}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">
          {entry.beatenDate ? "Held for" : "Held since"}
        </span>
        <span className="tabular-nums">{heldFor(entry)}</span>
      </div>
    </div>
  );
}

function HistoryChart({ history }: { history: readonly Entry[] }) {
  const [scale, setScale] = useState<Scale>("date");
  const points = buildPoints(history, scale);
  // Marking every R1 turns into a solid band once there are many of them.
  const sparse = history.length <= 40;

  return (
    <SubPanel className="shrink-0 gap-3 bg-sunken px-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <h3 className="m-0 text-base font-bold">R1 over time</h3>

        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={scale}
          onValueChange={(value) => value && setScale(value as Scale)}
          aria-label="Horizontal scale"
        >
          <ToggleGroupItem value="date">By date</ToggleGroupItem>
          <ToggleGroupItem value="steps">By record</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <ChartContainer config={CONFIG} className="aspect-auto h-56 w-full">
        <ComposedChart data={points} margin={{ top: 8, right: 24, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            // Left to recharts, a time scale takes its ticks off the data, and
            // the many R1s set on the same day give it the same tick twice.
            ticks={scale === "date" ? dateTicks(points) : undefined}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={(x: number) =>
              scale === "date"
                ? formatDate(new Date(x).toISOString()).slice(3)
                : `#${x}`
            }
          />
          <YAxis
            dataKey={SERIES}
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            width={48}
            domain={["auto", "auto"]}
            tickFormatter={formatAxisTime}
          />
          <ChartTooltip
            cursor={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined;
              // The point carrying the R1 on to today stands for nothing new:
              // the record behind it is the last step's.
              const entry = point?.entry ?? history.at(-1);
              return active && entry ? <HistoryTooltip entry={entry} /> : null;
            }}
          />
          <Line
            dataKey={SERIES}
            type="stepAfter"
            stroke="var(--color-r1)"
            strokeWidth={2}
            dot={(props) => {
              const { cx, cy, payload, index } = props as {
                cx?: number;
                cy?: number;
                payload: Point;
                index: number;
              };
              if (!sparse || !payload.entry || cx == null || cy == null) {
                return <g key={index} />;
              }
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={3}
                  fill="var(--color-r1)"
                />
              );
            }}
            activeDot={{ r: 5, strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </SubPanel>
  );
}

const HistoryRow = memo(function HistoryRow({
  entry,
  number,
  selected,
  select,
}: {
  entry: Entry;
  /** Its place in the history: the first R1 of the map is #1. */
  number: number;
  selected: boolean;
  select: (value: string) => void;
}) {
  return (
    <LeaderboardRow {...selectableRowProps(String(entry.id), selected, select)}>
      <RankCell>{number}</RankCell>
      <NameCell>
        <MPFormatLink
          component={NoPropagationLink}
          path={`/player/${entry.player.login}`}
        >
          {entry.player.name}
        </MPFormatLink>
      </NameCell>
      <TimeCell>
        <Time>{entry.time}</Time>
      </TimeCell>
      {/* A gap past a minute (+1:02.345) outgrows the narrow column on a
          phone at the size it has from `sm` up. */}
      <LeaderboardCell className="text-right font-mono text-xs tabular-nums text-muted-foreground sm:text-sm">
        {entry.previousTime != null
          ? formatGap(entry.time - entry.previousTime)
          : "—"}
      </LeaderboardCell>
      <WideOnlyCell className="text-right">
        <FormattedDate onlyDate>{entry.recordDate}</FormattedDate>
      </WideOnlyCell>
      <WideOnlyCell className="text-right">
        {/* Reckoned against the clock for the current R1, which the server
            and the browser don't read at the same instant. */}
        <span suppressHydrationWarning>
          {entry.beatenDate ? heldFor(entry) : `${heldFor(entry)}, current`}
        </span>
      </WideOnlyCell>
    </LeaderboardRow>
  );
});

/**
 * Every record that was the R1 of a map when it was set, like the world record
 * history on ManiaExchange: a staircase of the R1 over time, then the records
 * themselves, newest first. Picking one opens its details, like on the
 * leaderboard.
 *
 * An event edition keeps a history of its own, made of its own records only.
 */
export default function BestTimeHistory({
  gameId,
  event,
}: {
  gameId: string;
  event?: { handle: string; editionId: number };
}) {
  // No comparison from here: picking a record only ever opens it.
  const selection = useRowSelection("record", { clears: CLEARS_COMPARISON });

  const mapHistory = useQuery(
    GET_MAP_BEST_TIME_HISTORY,
    event ? skipToken : { variables: { gameId } },
  );
  const eventHistory = useQuery(
    GET_EVENT_MAP_BEST_TIME_HISTORY,
    event
      ? {
          variables: {
            gameId,
            eventHandle: event.handle,
            editionId: event.editionId,
          },
        }
      : skipToken,
  );

  const { error } = event ? eventHistory : mapHistory;
  const history = event
    ? eventHistory.data?.event.edition?.map.bestTimeHistory
    : mapHistory.data?.map.bestTimeHistory;

  return (
    <SubPanel className="min-h-0 flex-1">
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-inset">
          {history && history.length > 0 ? (
            <HistoryChart history={history} />
          ) : (
            !history &&
            !error && (
              <Skeleton className="h-72 shrink-0 rounded-panel bg-sunken" />
            )
          )}

          <Leaderboard>
            <LeaderboardHeader>
              <LeaderboardRow>
                <LeaderboardHead className="w-8 text-right sm:w-12">#</LeaderboardHead>
                <LeaderboardHead>Player</LeaderboardHead>
                <LeaderboardHead className={TIME_COLUMN}>Time</LeaderboardHead>
                <LeaderboardHead className={`${GAIN_COLUMN} text-right`}>
                  Gain
                </LeaderboardHead>
                <WideOnlyHead className={`${DATE_COLUMN} text-right`}>
                  Date
                </WideOnlyHead>
                <WideOnlyHead className={`${HELD_COLUMN} text-right`}>
                  Held for
                </WideOnlyHead>
              </LeaderboardRow>
            </LeaderboardHeader>

            {error ? (
              <TableError columns={COLUMNS} wideOnly={2} message={error.message} />
            ) : !history ? (
              <TableSkeleton columns={COLUMNS} wideOnly={2} rows={6} />
            ) : history.length === 0 ? (
              <TableMessage columns={COLUMNS} wideOnly={2}>
                No record has been set on this map yet.
              </TableMessage>
            ) : (
              <LeaderboardBody>
                {history
                  .map((entry, index) => (
                    <HistoryRow
                      key={entry.id}
                      entry={entry}
                      number={index + 1}
                      selected={String(entry.id) === selection.selected}
                      select={selection.select}
                    />
                  ))
                  .reverse()}
              </LeaderboardBody>
            )}
          </Leaderboard>
        </div>
      </ScrollArea>
    </SubPanel>
  );
}
