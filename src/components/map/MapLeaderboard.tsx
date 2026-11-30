"use client";

import { skipToken, useQuery } from "@apollo/client/react";
import { Check, GitCompareArrows } from "lucide-react";
import { memo } from "react";

import { gql } from "@/app/__generated__";
import {
  type MapRecordsFragment,
  MapRecordSortableField,
  SortOrder,
} from "@/app/__generated__/graphql";
import FormattedDate from "@/components/FormattedDate";
import { SubPanel } from "@/components/layout/Panel";
import { MedalImg } from "@/components/MedalImg";
import { MPFormatLink } from "@/components/MPFormat";
import NoPropagationLink from "@/components/NoPropagationLink";
import { useSelectedRecord } from "@/components/records/RecordDetails";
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
  RANK_COLUMN,
  TIME_COLUMN,
} from "@/components/tables/Leaderboard";
import PaginationControls from "@/components/tables/PaginationControls";
import SortButton from "@/components/tables/SortButton";
import {
  TableError,
  TableMessage,
  TableSkeleton,
} from "@/components/tables/TableStates";
import Time from "@/components/Time";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  MAX_COMPARED,
  useComparableRecordSelection,
} from "@/hooks/useRecordComparison";
import { selectableRowProps } from "@/hooks/useRowSelection";
import { useUrlParams } from "@/hooks/useUrlParams";
import { readPagination } from "@/lib/pagination";
import { Medal } from "@/lib/ranked-record";

const GET_MAP_RECORDS = gql(/* GraphQL */ `
  query GetMapRecords(
    $gameId: String!
    $first: Int
    $last: Int
    $after: String
    $before: String
    $sort: MapRecordSort
  ) {
    map(gameId: $gameId) {
      recordsConnection(
        first: $first
        last: $last
        after: $after
        before: $before
        sort: $sort
      ) {
        ...MapRecords
      }
    }
  }
`);

const GET_EVENT_MAP_RECORDS = gql(/* GraphQL */ `
  query GetEventMapRecords(
    $eventHandle: String!
    $editionId: Int!
    $gameId: String!
    $first: Int
    $last: Int
    $after: String
    $before: String
    $sort: MapRecordSort
  ) {
    event(handle: $eventHandle) {
      edition(editionId: $editionId) {
        map(gameId: $gameId) {
          medalTimes {
            bronzeTime
            silverTime
            goldTime
            championTime
          }
          recordsConnection(
            first: $first
            last: $last
            after: $after
            before: $before
            sort: $sort
          ) {
            ...MapRecords
          }
        }
      }
    }
  }
`);

const COLUMNS = 5;

/** Wide enough for the one icon button that adds a row to the comparison. */
const COMPARE_COLUMN = "w-9";
const PAGE_SIZE = 25;

type RecordNode = MapRecordsFragment["nodes"][number];

type MedalTimes = {
  bronzeTime: number;
  silverTime: number;
  goldTime: number;
  championTime: number;
};

/** A row of the leaderboard: someone's record, or a medal to beat. */
type Row =
  | { kind: "record"; time: number; record: RecordNode }
  | { kind: "medal"; time: number; medal: Medal };

const MEDAL_LABELS: Record<Medal, string> = {
  [Medal.Bronze]: "Bronze time",
  [Medal.Silver]: "Silver time",
  [Medal.Gold]: "Gold time",
  [Medal.Champion]: "Author time",
};

/**
 * Slots the medal times into the leaderboard so a player can see which medal
 * each record earned. A record that ties a medal time sits on the side of the
 * marker that earned it: before it, or after it when the slowest times come
 * first (`descending`, as the records already are).
 *
 * Only an event edition sets medal times; anywhere else this just walks the
 * records through.
 */
function withMedalRows(
  records: readonly RecordNode[],
  medalTimes: MedalTimes | null | undefined,
  descending = false,
): Row[] {
  const rows: Row[] = records.map((record) => ({
    kind: "record",
    time: record.time,
    record,
  }));

  if (!medalTimes) return rows;

  const medals: Row[] = [
    { kind: "medal", medal: Medal.Bronze, time: medalTimes.bronzeTime },
    { kind: "medal", medal: Medal.Silver, time: medalTimes.silverTime },
    { kind: "medal", medal: Medal.Gold, time: medalTimes.goldTime },
    { kind: "medal", medal: Medal.Champion, time: medalTimes.championTime },
  ];

  const sign = descending ? -1 : 1;
  return [...rows, ...medals].sort(
    (a, b) =>
      sign *
      (a.time - b.time ||
        (a.kind === "medal" ? 1 : 0) - (b.kind === "medal" ? 1 : 0)),
  );
}

/**
 * One row of the leaderboard.
 *
 * Picking a row rewrites the query string, which re-renders everything reading
 * it — this table included. Memoised on a record the cache hands back
 * unchanged, only the rows whose highlight moved are rendered again.
 */
const MapRecordRow = memo(function MapRecordRow({
  record,
  selected,
  compared,
  select,
  toggleCompared,
}: {
  record: RecordNode;
  selected: boolean;
  compared: boolean;
  select: (value: string) => void;
  toggleCompared: (value: string) => void;
}) {
  const id = String(record.id);
  const label = compared
    ? "Remove from the comparison"
    : "Compare with the selected record";

  return (
    <LeaderboardRow
      {...selectableRowProps(String(record.id), selected, select)}
    >
      <RankCell>{record.rank}</RankCell>
      <NameCell>
        <MPFormatLink
          component={NoPropagationLink}
          path={`/player/${record.player.login}`}
        >
          {record.player.name}
        </MPFormatLink>
      </NameCell>
      <TimeCell>
        <Time>{record.time}</Time>
      </TimeCell>
      <WideOnlyCell className="text-right">
        <FormattedDate onlyDate>{record.recordDate}</FormattedDate>
      </WideOnlyCell>
      <LeaderboardCell className="text-center">
        {/* The selected record is what the others are compared with. */}
        {!selected && (
          <Button
            variant={compared ? "secondary" : "ghost"}
            size="icon-xs"
            aria-pressed={compared}
            aria-label={label}
            title={label}
            className="cursor-pointer rounded-full"
            onClick={(event) => {
              // The row would select the record as well.
              event.stopPropagation();
              toggleCompared(id);
            }}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {compared ? <Check /> : <GitCompareArrows />}
          </Button>
        )}
      </LeaderboardCell>
    </LeaderboardRow>
  );
});

/**
 * What stands in for the record's dialog while it steps aside on a narrow
 * screen, so the records to compare with it can be tapped on the list: who
 * they are being compared with, how many are picked, and the way back.
 *
 * Part of the page rather than pinned to the screen: a fixed bar along the
 * bottom edge would tint Safari's toolbar.
 */
function PickingBar({
  recordId,
  count,
  onDone,
}: {
  recordId: string;
  count: number;
  onDone: () => void;
}) {
  const { record } = useSelectedRecord(recordId);

  return (
    <SubPanel className="shrink-0 flex-row items-center gap-3 bg-selected px-4 py-2">
      <p className="m-0 min-w-0 flex-1 text-sm">
        <span className="block truncate">
          Tap the records to compare with{" "}
          {record ? (
            <MPFormatLink
              component={NoPropagationLink}
              path={`/player/${record.player.login}`}
              className="font-bold"
            >
              {record.player.name}
            </MPFormatLink>
          ) : (
            "this record"
          )}
        </span>
        <span className="text-xs text-muted-foreground">
          {count}/{MAX_COMPARED} selected
        </span>
      </p>
      <Button size="sm" onClick={onDone} className="shrink-0 cursor-pointer">
        Done
      </Button>
    </SubPanel>
  );
}

/**
 * The records set on a map, and the details of whichever one is picked.
 *
 * An event edition keeps its own records for its own copy of a map, so where
 * they are read from is all that `event` changes: the rows, the paging and the
 * selection are the same either way.
 */
export default function MapLeaderboard({
  gameId,
  event,
}: {
  gameId: string;
  event?: { handle: string; editionId: number };
}) {
  const { searchParams } = useUrlParams();
  const selection = useComparableRecordSelection();

  // Left alone, the leaderboard comes back best time first, which is what the
  // bare URL shows. Unlike the site-wide records list, a map's records take
  // the API's order as it reads: DESCENDING is the slowest times, or the
  // newest records, first.
  const byDate = searchParams.get("sort") === "date";
  const descending = searchParams.get("order") === "desc";

  const variables = {
    gameId,
    ...readPagination(searchParams, PAGE_SIZE),
    ...((byDate || descending) && {
      sort: {
        field: byDate
          ? MapRecordSortableField.Date
          : MapRecordSortableField.Rank,
        order: descending ? SortOrder.Descending : SortOrder.Ascending,
      },
    }),
  };

  // The two leaderboards hang off different fields of the schema, so the query
  // is the one thing that still changes with the page. Both hooks are declared
  // — hooks always run — and the one this page has no use for is skipped.
  const mapRecords = useQuery(
    GET_MAP_RECORDS,
    event ? skipToken : { variables, notifyOnNetworkStatusChange: true },
  );
  const eventRecords = useQuery(
    GET_EVENT_MAP_RECORDS,
    event
      ? {
          variables: {
            ...variables,
            eventHandle: event.handle,
            editionId: event.editionId,
          },
          notifyOnNetworkStatusChange: true,
        }
      : skipToken,
  );

  const { loading, error } = event ? eventRecords : mapRecords;

  const eventMap = (eventRecords.data ?? eventRecords.previousData)?.event
    .edition?.map;
  const connection = event
    ? eventMap?.recordsConnection
    : (mapRecords.data ?? mapRecords.previousData)?.map.recordsConnection;

  // Sorting by date would scatter the medal markers through the list.
  const rows =
    connection &&
    withMedalRows(
      connection.nodes,
      byDate ? null : eventMap?.medalTimes,
      descending,
    );

  return (
    <>
      {selection.picking && selection.selected && (
        <PickingBar
          recordId={selection.selected}
          count={selection.compared.length}
          onDone={selection.stopPicking}
        />
      )}

      <SubPanel className="min-h-0 flex-1">
        <ScrollArea className="min-h-0 flex-1">
          <Leaderboard>
            <LeaderboardHeader>
              <LeaderboardRow>
                <LeaderboardHead className={RANK_COLUMN}>
                  <span className="flex items-center justify-center gap-1">
                    #
                    {byDate ? (
                      <SortButton
                        label="Sort by rank"
                        params={{ sort: null, order: null }}
                      />
                    ) : descending ? (
                      <SortButton
                        direction="desc"
                        label="Show the best times first"
                        params={{ sort: null, order: null }}
                      />
                    ) : (
                      <SortButton
                        direction="asc"
                        label="Show the slowest times first"
                        params={{ sort: null, order: "desc" }}
                      />
                    )}
                  </span>
                </LeaderboardHead>
                <LeaderboardHead>Player</LeaderboardHead>
                <LeaderboardHead className={TIME_COLUMN}>Time</LeaderboardHead>
                <WideOnlyHead className={DATE_COLUMN}>
                  <span className="flex items-center justify-end gap-1">
                    {byDate ? (
                      <SortButton
                        direction={descending ? "desc" : "asc"}
                        label={
                          descending ? "Show oldest first" : "Show newest first"
                        }
                        params={{ order: descending ? "asc" : "desc" }}
                      />
                    ) : (
                      <SortButton
                        label="Sort by date, newest first"
                        params={{ sort: "date", order: "desc" }}
                      />
                    )}
                    Date
                  </span>
                </WideOnlyHead>
                <LeaderboardHead className={COMPARE_COLUMN}>
                  <span
                    className="flex justify-center"
                    title="Compare records"
                  >
                    <GitCompareArrows className="size-4" />
                    <span className="sr-only">Compare</span>
                  </span>
                </LeaderboardHead>
              </LeaderboardRow>
            </LeaderboardHeader>

            {error ? (
              <TableError columns={COLUMNS} wideOnly={1} message={error.message} />
            ) : !rows ? (
              <TableSkeleton columns={COLUMNS} wideOnly={1} rows={8} />
            ) : rows.length === 0 ? (
              <TableMessage columns={COLUMNS} wideOnly={1}>
                No record has been set on this map yet.
              </TableMessage>
            ) : (
              <LeaderboardBody className={loading ? "opacity-60" : undefined}>
                {rows.map((row) =>
                  row.kind === "record" ? (
                    <MapRecordRow
                      key={`record-${row.record.id}`}
                      record={row.record}
                      selected={String(row.record.id) === selection.selected}
                      compared={selection.compared.includes(
                        String(row.record.id),
                      )}
                      select={selection.select}
                      toggleCompared={selection.toggleCompared}
                    />
                  ) : (
                    <LeaderboardRow
                      key={`medal-${row.medal}`}
                      className="[&>td]:bg-sunken"
                    >
                      <LeaderboardCell className="flex justify-end">
                        <MedalImg mdl={row.medal} />
                      </LeaderboardCell>
                      <NameCell className="italic">
                        {MEDAL_LABELS[row.medal]}
                      </NameCell>
                      <TimeCell>
                        <Time>{row.time}</Time>
                      </TimeCell>
                      <WideOnlyCell />
                      <LeaderboardCell />
                    </LeaderboardRow>
                  ),
                )}
              </LeaderboardBody>
            )}
          </Leaderboard>
        </ScrollArea>
      </SubPanel>

      <SubPanel className="shrink-0">
        <PaginationControls
          pageInfo={connection?.pageInfo}
          disabled={loading}
        />
      </SubPanel>
    </>
  );
}
