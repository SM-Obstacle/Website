"use client";

import { skipToken, useQuery } from "@apollo/client/react";
import { GitCompareArrows, Plus, X } from "lucide-react";

import { gql } from "@/app/__generated__";
import type { GetRecordQuery } from "@/app/__generated__/graphql";
import FormattedDate from "@/components/FormattedDate";
import { useOpenedPanel } from "@/components/layout/DetailAside";
import { SubPanel } from "@/components/layout/Panel";
import { MPFormatLink } from "@/components/MPFormat";
import Stat from "@/components/Stat";
import Time from "@/components/Time";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MAX_COMPARED, useRecordComparison } from "@/hooks/useRecordComparison";
import { formatDate } from "@/lib/date";
import { parse, toPlainText } from "@/lib/mpformat/mpformat";
import CheckpointsChart, {
  type ComparedSeries,
  formatGap,
} from "./CheckpointsChart";
import RecordFlags from "./RecordFlags";
import RecordHistory from "./RecordHistory";

const GET_RECORD = gql(/* GraphQL */ `
  query GetRecord($recordId: Int!) {
    record(recordId: $recordId) {
      id
      rank
      time
      respawnCount
      recordDate
      flags
      player {
        login
        name
      }
      map {
        # Normalises the map, so holding its average here doesn't clobber the
        # leaner copy the leaderboards cached under the same record.
        id
        gameId
        name
        averageCpsTimes {
          cpNum
          time
        }
      }
      cpsTimes {
        cpNum
        time
      }
    }
  }
`);

export type SelectedRecord = GetRecordQuery["record"];

/**
 * The record a leaderboard row selected, shown either in a dialog or in the
 * side panel. The id comes from the query string, so anything a user could
 * type there has to be tolerated: only an actual record id selects one.
 */
export function useSelectedRecord(recordId: string | null) {
  const id = Number(recordId);
  const selected = recordId !== null && Number.isInteger(id) && id > 0;

  const { data, loading, error } = useQuery(GET_RECORD, {
    variables: { recordId: id },
    skip: !selected,
  });

  return {
    selected,
    error,
    // While a new record loads, `data` still holds the previous one.
    record: loading ? undefined : data?.record,
  };
}

/**
 * One compared record. Each slot is a hook of its own, called a fixed number of
 * times: the API reads records one id at a time, and hooks can't be looped
 * over a list whose length changes.
 */
function useComparedSlot(recordId: string | undefined) {
  const { data, loading } = useQuery(
    GET_RECORD,
    recordId ? { variables: { recordId: Number(recordId) } } : skipToken,
  );

  // A skipped query keeps handing back the last data it had, and one whose id
  // just changed hands back the previous record until the new one lands: only
  // the record this slot asks for right now counts, or a record taken out of
  // the comparison would never leave it.
  const record =
    recordId !== undefined && String(data?.record.id) === recordId
      ? data?.record
      : undefined;

  return { pending: recordId !== undefined && loading, record };
}

/** What a compared record is drawn in, in the order they were picked. */
const COMPARED_COLORS = [
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
] as const satisfies { length: typeof MAX_COMPARED };

export type ComparedRecord = {
  record: SelectedRecord;
  color: string;
};

/**
 * The records the query string compares with `record`. Only those set on the
 * same map are kept — a comparison across maps means nothing — and never the
 * record itself, which picking a compared row turns it into.
 */
export function useComparedRecords(record?: SelectedRecord) {
  const { compared, toggle, clear } = useRecordComparison();

  const slots = [
    useComparedSlot(compared[0]),
    useComparedSlot(compared[1]),
    useComparedSlot(compared[2]),
    useComparedSlot(compared[3]),
  ];

  const records = record
    ? slots
        .map((slot) => slot.record)
        .filter(
          (other): other is SelectedRecord =>
            other !== undefined &&
            other.id !== record.id &&
            other.map.id === record.map.id,
        )
        .map((other, index) => ({
          record: other,
          color: COMPARED_COLORS[index],
        }))
    : [];

  return {
    records,
    pending: slots.filter((slot) => slot.pending).length,
    remove: toggle,
    clear,
  };
}

export function RecordPlayerName({ record }: { record?: SelectedRecord }) {
  return record ? (
    <MPFormatLink path={`/player/${record.player.login}`}>
      {record.player.name}
    </MPFormatLink>
  ) : (
    <Skeleton className="inline-block h-6 w-48" />
  );
}

export function RecordMapName({ record }: { record?: SelectedRecord }) {
  return record ? (
    <>
      on{" "}
      <MPFormatLink path={`/map/${record.map.gameId}`}>
        {record.map.name}
      </MPFormatLink>
    </>
  ) : (
    <Skeleton className="inline-block h-4 w-32" />
  );
}

/**
 * What names a compared record. One of the player's own runs, picked from the
 * run history, goes by its date: the name would be the same as the record's.
 */
function comparedLabel(record: SelectedRecord, other: SelectedRecord) {
  const name = toPlainText(parse(other.player.name));
  return other.player.login === record.player.login
    ? `${name} (${formatDate(other.recordDate)})`
    : name;
}

function StatSkeleton() {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <Skeleton className="h-3 w-14" />
      <Skeleton className="h-5 w-20" />
    </div>
  );
}

/** Everything below the record's own name: what both presentations share. */
export default function RecordDetails({
  record,
  error,
  onPickComparison,
}: {
  record?: SelectedRecord;
  error?: { message: string };
  /**
   * Steps aside to let the records to compare be picked from the list under
   * the dialog. Only offered where the list can't be reached otherwise.
   */
  onPickComparison?: () => void;
}) {
  const opened = useOpenedPanel();
  const comparison = useComparedRecords(record);

  if (error) {
    return <p className="px-3 pb-2 text-destructive">{error.message}</p>;
  }

  return (
    <>
      {/* Sized against the container, not the window: the same four figures sit
          in a row inside the dialog and two-up inside the side panel, which is
          narrow on the very screens the window query would call wide. */}
      <SubPanel className="@container shrink-0 bg-sunken px-3 py-4">
        <div className="grid grid-cols-2 gap-4 @sm:flex @sm:justify-around">
          {record ? (
            <>
              <Stat label="Rank" value={record.rank} />
              <Stat
                label="Time"
                value={<Time>{record.time}</Time>}
                className="text-time italic"
              />
              <Stat label="Respawns" value={record.respawnCount} />
              <Stat
                label="Date"
                value={
                  <FormattedDate onlyDate>{record.recordDate}</FormattedDate>
                }
              />
            </>
          ) : (
            Array.from({ length: 4 }, (_, index) => <StatSkeleton key={index} />)
          )}
        </div>
      </SubPanel>

      {record &&
        (comparison.records.length > 0 || comparison.pending > 0 ? (
          <RecordComparison
            record={record}
            compared={comparison.records}
            pending={comparison.pending}
            onRemove={comparison.remove}
            onClear={comparison.clear}
            onAdd={onPickComparison}
          />
        ) : (
          onPickComparison && (
            <Button
              variant="outline"
              onClick={onPickComparison}
              className="shrink-0 cursor-pointer"
            >
              <GitCompareArrows />
              Compare with other records
            </Button>
          )
        ))}

      <RecordFlags flags={record?.flags} />

      {record && opened ? (
        record.cpsTimes.length > 0 && (
          <CheckpointsChart
            cpsTimes={record.cpsTimes}
            averageCpsTimes={record.map.averageCpsTimes}
            recordLabel={toPlainText(parse(record.player.name))}
            compared={comparison.records.map(
              ({ record: other, color }): ComparedSeries => ({
                key: `record-${other.id}`,
                label: comparedLabel(record, other),
                color,
                cpsTimes: other.cpsTimes,
              }),
            )}
          />
        )
      ) : (
        <SubPanel className="shrink-0 bg-sunken p-3">
          <Skeleton className="h-64 w-full" />
        </SubPanel>
      )}

      {/* Keyed on the record so the pages fetched for another one are dropped. */}
      {record && <RecordHistory key={record.id} record={record} />}
    </>
  );
}

function ComparisonRow({
  record,
  color,
  gap,
  run = false,
  onRemove,
}: {
  record: SelectedRecord;
  color: string;
  /** One of the selected record's player's own runs: dated to tell them apart. */
  run?: boolean;
  /** Against the selected record; none for that record itself. */
  gap?: number;
  onRemove?: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-inset bg-card px-2.5 py-1.5 text-sm">
      <span
        className="size-2.5 shrink-0 rounded-[2px]"
        style={{ backgroundColor: color }}
      />
      <span className="min-w-0 flex-1 truncate">
        <MPFormatLink path={`/player/${record.player.login}`}>
          {record.player.name}
        </MPFormatLink>
        {run && (
          <span className="ms-1.5 text-xs text-muted-foreground">
            <FormattedDate onlyDate>{record.recordDate}</FormattedDate>
          </span>
        )}
      </span>
      <code className="shrink-0 font-bold text-time italic">
        <Time>{record.time}</Time>
      </code>
      <code className="w-16 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
        {gap === undefined ? "" : formatGap(gap)}
      </code>
      {onRemove ? (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          aria-label="Remove from the comparison"
          title="Remove from the comparison"
          className="-me-1 shrink-0 cursor-pointer rounded-full"
        >
          <X />
        </Button>
      ) : (
        // Keeps the columns lined up with the rows that have a button.
        <span className="-me-1 size-6 shrink-0" />
      )}
    </li>
  );
}

/**
 * The selected record and those it is compared with, side by side: each one's
 * time and how far it finished from the selected record.
 */
function RecordComparison({
  record,
  compared,
  pending,
  onRemove,
  onClear,
  onAdd,
}: {
  record: SelectedRecord;
  compared: readonly ComparedRecord[];
  pending: number;
  onRemove: (recordId: string) => void;
  onClear: () => void;
  onAdd?: () => void;
}) {
  return (
    <SubPanel className="shrink-0 gap-3 bg-sunken px-3 py-4">
      <div className="flex items-center gap-2 px-2">
        <h3 className="m-0 flex-1 text-base font-bold">Comparison</h3>
        {onAdd && (
          <Button
            variant="outline"
            size="xs"
            onClick={onAdd}
            className="cursor-pointer"
          >
            {/* At the limit, adding one more drops the oldest: still "Edit". */}
            {compared.length + pending < MAX_COMPARED ? <Plus /> : null}
            {compared.length + pending < MAX_COMPARED ? "Add" : "Edit"}
          </Button>
        )}
        <Button
          variant="outline"
          size="xs"
          onClick={onClear}
          className="cursor-pointer"
        >
          Clear
        </Button>
      </div>

      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        <ComparisonRow record={record} color="var(--color-chart-1)" />
        {compared.map(({ record: other, color }) => (
          <ComparisonRow
            key={other.id}
            record={other}
            color={color}
            gap={other.time - record.time}
            run={other.player.login === record.player.login}
            onRemove={() => onRemove(String(other.id))}
          />
        ))}
        {Array.from({ length: pending }, (_, index) => (
          <li key={`pending-${index}`}>
            <Skeleton className="h-9 w-full rounded-inset" />
          </li>
        ))}
      </ul>
    </SubPanel>
  );
}
