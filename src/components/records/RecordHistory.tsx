"use client";

import { useQuery } from "@apollo/client/react";
import { Check, ChevronDown, GitCompareArrows } from "lucide-react";
import { useState } from "react";

import { gql } from "@/app/__generated__";
import type { GetRecordsHistoryQuery } from "@/app/__generated__/graphql";
import FormattedDate from "@/components/FormattedDate";
import { SubPanel } from "@/components/layout/Panel";
import Time, { formatTime } from "@/components/Time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecordComparison } from "@/hooks/useRecordComparison";
import { cn } from "@/lib/utils";
import { formatGap } from "./CheckpointsChart";
import type { SelectedRecord } from "./RecordDetails";

const GET_RECORDS_HISTORY = gql(/* GraphQL */ `
  query GetRecordsHistory(
    $login: String!
    $mapUid: String!
    $first: Int
    $after: String
  ) {
    recordsHistory(
      login: $login
      mapUid: $mapUid
      first: $first
      after: $after
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        isPb
        time
        respawnCount
        recordDate
      }
    }
  }
`);

type HistoryRecord =
  GetRecordsHistoryQuery["recordsHistory"]["nodes"][number];

/**
 * A few runs at a time: most players only have a handful on a map, and the
 * few who have thousands rarely want more than the latest ones.
 */
const PAGE_SIZE = 10;

function useHistoryPage(record: SelectedRecord, after?: string) {
  return useQuery(GET_RECORDS_HISTORY, {
    variables: {
      login: record.player.login,
      mapUid: record.map.gameId,
      first: PAGE_SIZE,
      after,
    },
  });
}

/**
 * Every record the player set on the record's map, newest first: the personal
 * best and the runs that came before and after it. Picking a run lays it over
 * the selected record, like the records compared from a leaderboard.
 *
 * Only shown when there is more than the record itself to see.
 */
export default function RecordHistory({ record }: { record: SelectedRecord }) {
  const { data, error } = useHistoryPage(record);
  // The cursors of the pages fetched past the first, in order.
  const [cursors, setCursors] = useState<string[]>([]);

  const history = data?.recordsHistory;

  if (error) {
    return (
      <SubPanel className="shrink-0 bg-sunken px-5 py-4 text-sm text-destructive">
        {error.message}
      </SubPanel>
    );
  }

  if (history && history.nodes.length <= 1 && !history.pageInfo.hasNextPage) {
    return null;
  }

  const more = (cursor: string) => setCursors((current) => [...current, cursor]);

  return (
    <SubPanel className="shrink-0 gap-3 bg-sunken px-3 py-4">
      <div className="px-2">
        <h3 className="m-0 text-base font-bold">Run history</h3>
        <p className="m-0 text-xs text-muted-foreground">
          The records this player set on the map. Pick one to compare it.
        </p>
      </div>

      <ul className="@container m-0 flex list-none flex-col gap-1.5 p-0">
        {history ? (
          <HistoryRows
            record={record}
            nodes={history.nodes}
            pageInfo={cursors.length === 0 ? history.pageInfo : undefined}
            onMore={more}
          />
        ) : (
          <RowSkeletons count={3} />
        )}
        {cursors.map((cursor, index) => (
          <HistoryPage
            key={cursor}
            record={record}
            after={cursor}
            last={index === cursors.length - 1}
            onMore={more}
          />
        ))}
      </ul>
    </SubPanel>
  );
}

/** A page past the first, fetched once "Show more" asked for it. */
function HistoryPage({
  record,
  after,
  last,
  onMore,
}: {
  record: SelectedRecord;
  after: string;
  /** Only the last page offers to fetch the next one. */
  last: boolean;
  onMore: (cursor: string) => void;
}) {
  const { data, error } = useHistoryPage(record, after);

  if (error) {
    return <li className="px-2 text-sm text-destructive">{error.message}</li>;
  }

  if (!data) return <RowSkeletons count={3} />;

  return (
    <HistoryRows
      record={record}
      nodes={data.recordsHistory.nodes}
      pageInfo={last ? data.recordsHistory.pageInfo : undefined}
      onMore={onMore}
    />
  );
}

function RowSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <li key={`skeleton-${index}`}>
      <Skeleton className="h-9 w-full rounded-inset" />
    </li>
  ));
}

function HistoryRows({
  record,
  nodes,
  pageInfo,
  onMore,
}: {
  record: SelectedRecord;
  nodes: readonly HistoryRecord[];
  pageInfo?: GetRecordsHistoryQuery["recordsHistory"]["pageInfo"];
  onMore: (cursor: string) => void;
}) {
  const { compared, toggle } = useRecordComparison();
  const nextCursor = pageInfo?.hasNextPage ? pageInfo.endCursor : null;

  return (
    <>
      {nodes.map((run) => (
        <HistoryRow
          key={run.id}
          run={run}
          current={run.id === record.id}
          compared={compared.includes(String(run.id))}
          gap={run.time - record.time}
          onToggle={() => toggle(String(run.id))}
        />
      ))}
      {nextCursor && (
        <li className="flex justify-center pt-1">
          <Button
            variant="outline"
            size="xs"
            onClick={() => onMore(nextCursor)}
            className="cursor-pointer"
          >
            <ChevronDown />
            Show more
          </Button>
        </li>
      )}
    </>
  );
}

function HistoryRow({
  run,
  current,
  compared,
  gap,
  onToggle,
}: {
  run: HistoryRecord;
  /** The selected record itself, which the others are compared with. */
  current: boolean;
  compared: boolean;
  /** Against the selected record. */
  gap: number;
  onToggle: () => void;
}) {
  const content = (
    <>
      {/* Too narrow to hold the date, the time, the badge and the gap in a
          row (a phone, the side panel), the date goes under the time. The
          time comes first in the markup for that; reversed back when wide. */}
      <span className="flex shrink-0 flex-col items-start @sm:flex-row-reverse @sm:items-center @sm:gap-2">
        <code className="font-bold text-time italic">
          <Time>{run.time}</Time>
        </code>
        <span className="text-left text-xs text-muted-foreground tabular-nums @sm:w-20">
          <FormattedDate onlyDate>{run.recordDate}</FormattedDate>
        </span>
      </span>
      {/* Pushes what follows to the end of the row. The badge never shrinks:
          squeezed, it would spill back over the time. */}
      <span className="min-w-0 flex-1" />
      {/* The selected record is told apart by its highlight alone: it is the
          PB whenever it was picked from a leaderboard, so a badge of its own
          would only repeat that one. */}
      {run.isPb && <Badge className="h-4 shrink-0 px-1.5">PB</Badge>}
      {/* The selected record has no gap to itself nor anything to compare:
          its badge takes the end of the row instead. */}
      {!current && (
        <>
          <code className="w-16 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {formatGap(gap)}
          </code>
          <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
            {compared ? (
              <Check className="size-4 text-foreground" />
            ) : (
              <GitCompareArrows className="size-4" />
            )}
          </span>
        </>
      )}
    </>
  );

  const rowClass =
    "flex w-full items-center gap-2 rounded-inset px-2.5 py-1.5 text-sm";

  if (current) {
    return <li className={cn(rowClass, "bg-selected")}>{content}</li>;
  }

  const label = compared
    ? "Remove from the comparison"
    : "Compare with the selected record";

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={compared}
        aria-label={`${label}: ${formatTime(run.time)}`}
        title={label}
        className={cn(
          rowClass,
          "cursor-pointer bg-card transition-colors hover:bg-accent",
          compared && "ring-1 ring-foreground/30 ring-inset",
        )}
      >
        {content}
      </button>
    </li>
  );
}
