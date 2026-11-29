"use client";

import { useQuery, useSubscription } from "@apollo/client/react";
import { memo } from "react";

import { gql } from "@/app/__generated__";
import {
  MapRecordSortableField,
  type RecordsTableConnectionFragment,
  SortOrder,
} from "@/app/__generated__/graphql";
import FormattedDate from "@/components/FormattedDate";
import { SubPanel } from "@/components/layout/Panel";
import { MPFormatLink } from "@/components/MPFormat";
import NoPropagationLink from "@/components/NoPropagationLink";
import {
  Leaderboard,
  LeaderboardBody,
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
import PaginationControls from "@/components/tables/PaginationControls";
import DateSortButton from "@/components/tables/DateSortButton";
import {
  TableError,
  TableMessage,
  TableSkeleton,
} from "@/components/tables/TableStates";
import Time from "@/components/Time";
import { ScrollArea } from "@/components/ui/scroll-area";
import { selectableRowProps, useRowSelection } from "@/hooks/useRowSelection";
import { useUrlParams } from "@/hooks/useUrlParams";
import { buildRecordsFilter, readRankFilterScope } from "@/lib/filters";
import { withNewRecord } from "@/lib/live-records";
import { readPagination } from "@/lib/pagination";
import { readSort } from "@/lib/sort";

gql(/* GraphQL */ `
  fragment RecordsTableConnection on RankedRecordConnection {
    pageInfo {
      hasPreviousPage
      hasNextPage
      startCursor
      endCursor
    }
    nodes {
      player {
        login
        name
      }
      map {
        id
        gameId
        name
      }
      ...RecordBase
    }
  }
`);

// Rank filters only work on the records of one player or one map, so when the
// filters name one exactly, its own connection is read instead of the
// site-wide one.
const GET_RECORDS = gql(/* GraphQL */ `
  query GetRecordsConnection(
    $first: Int
    $last: Int
    $before: String
    $after: String
    $filter: RecordsFilter
    $sort: UnorderedRecordSort
    $siteWide: Boolean!
    $byPlayer: Boolean!
    $login: String! = ""
    $byMap: Boolean!
    $gameId: String! = ""
    $mapSort: MapRecordSort
  ) {
    recordsConnection(
      first: $first
      last: $last
      before: $before
      after: $after
      filter: $filter
      sort: $sort
    ) @include(if: $siteWide) {
      ...RecordsTableConnection
    }
    player(login: $login) @include(if: $byPlayer) {
      id
      recordsConnection(
        first: $first
        last: $last
        before: $before
        after: $after
        filter: $filter
        sort: $sort
      ) {
        ...RecordsTableConnection
      }
    }
    map(gameId: $gameId) @include(if: $byMap) {
      id
      recordsConnection(
        first: $first
        last: $last
        before: $before
        after: $after
        filter: $filter
        sort: $mapSort
      ) {
        ...RecordsTableConnection
      }
    }
  }
`);

const RECORDS_SUBSCRIPTION = gql(/* GraphQL */ `
  subscription RecordsTableLatest {
    latestRecords {
      player {
        login
        name
      }
      map {
        id
        gameId
        name
      }
      ...RecordBase
    }
  }
`);

const COLUMNS = 5;

type RecordRowData = RecordsTableConnectionFragment["nodes"][number];

/**
 * One row of the list.
 *
 * Picking a row rewrites the query string, which re-renders everything reading
 * it — this table included. Memoised on a record the cache hands back
 * unchanged, the fifty rows that didn't change then cost nothing, and only the
 * two whose highlight moved are rendered again.
 */
const RecordRow = memo(function RecordRow({
  record,
  selected,
  select,
}: {
  record: RecordRowData;
  selected: boolean;
  select: (value: string) => void;
}) {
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
      <NameCell>
        <MPFormatLink
          component={NoPropagationLink}
          path={`/map/${record.map.gameId}`}
        >
          {record.map.name}
        </MPFormatLink>
      </NameCell>
      <TimeCell>
        <Time>{record.time}</Time>
      </TimeCell>
      <WideOnlyCell className="text-right">
        <FormattedDate onlyDate>{record.recordDate}</FormattedDate>
      </WideOnlyCell>
    </LeaderboardRow>
  );
});

export default function RecordsTable() {
  const { searchParams } = useUrlParams();
  const selection = useRowSelection("record");

  const sort = readSort(searchParams, "unorderedRecords");

  const filter = buildRecordsFilter(searchParams);
  const pagination = readPagination(searchParams);
  // Only worth leaving the site-wide list for when there's a rank to filter by.
  const scope =
    filter?.rankGt !== undefined || filter?.rankLt !== undefined
      ? readRankFilterScope(searchParams)
      : undefined;
  const variables = {
    filter,
    ...pagination,
    ...sort,
    siteWide: scope === undefined,
    byPlayer: scope?.kind === "player",
    login: scope?.kind === "player" ? scope.login : undefined,
    byMap: scope?.kind === "map",
    gameId: scope?.kind === "map" ? scope.gameId : undefined,
    // A map's records take the API's order as it reads, where the site-wide
    // list shows the newest first unless asked otherwise.
    mapSort:
      scope?.kind === "map"
        ? {
            field: MapRecordSortableField.Date,
            order:
              sort.sort?.order === SortOrder.Descending
                ? SortOrder.Ascending
                : SortOrder.Descending,
          }
        : undefined,
  };
  const { data, previousData, loading, error } = useQuery(GET_RECORDS, {
    variables,
  });

  // New records only belong at the top of the first page, newest first, with
  // nothing filtered out. Elsewhere they'd need the API to say where they go.
  const live =
    !filter &&
    !pagination.after &&
    !pagination.before &&
    sort.sort?.order !== SortOrder.Descending;

  // Each new record goes on top of the cached page, replacing the player's
  // previous record on that map. Otherwise the bottom row stays: the
  // next-page cursor points past it, so trimming it would hide it from page 2.
  useSubscription(RECORDS_SUBSCRIPTION, {
    skip: !live,
    ignoreResults: true,
    onData: ({ client, data: { data } }) => {
      const record = data?.latestRecords;
      if (!record) return;

      client.cache.updateQuery({ query: GET_RECORDS, variables }, (prev) => {
        // Not loaded yet: the query's own answer will include it.
        if (!prev?.recordsConnection) return prev;
        return {
          ...prev,
          recordsConnection: {
            ...prev.recordsConnection,
            nodes: withNewRecord(prev.recordsConnection.nodes, record),
          },
        };
      });
    },
  });

  const result = data ?? previousData;
  const connection =
    result?.recordsConnection ??
    result?.player?.recordsConnection ??
    result?.map?.recordsConnection;
  const records = connection?.nodes;

  return (
    <>
      <SubPanel className="min-h-0 flex-1">
        <ScrollArea className="min-h-0 flex-1">
          <Leaderboard>
            <LeaderboardHeader>
              <LeaderboardRow>
                <LeaderboardHead className="w-[10%] text-center">
                  #
                </LeaderboardHead>
                <LeaderboardHead>Player</LeaderboardHead>
                <LeaderboardHead>Map</LeaderboardHead>
                <LeaderboardHead className={TIME_COLUMN}>Time</LeaderboardHead>
                <WideOnlyHead className={DATE_COLUMN}>
                  <span className="flex items-center justify-end gap-1">
                    <DateSortButton
                      oldestFirst={sort.sort?.order === SortOrder.Descending}
                    />
                    Date
                  </span>
                </WideOnlyHead>
              </LeaderboardRow>
            </LeaderboardHeader>

            {error ? (
              <TableError columns={COLUMNS} wideOnly={1} message={error.message} />
            ) : !records ? (
              <TableSkeleton columns={COLUMNS} wideOnly={1} />
            ) : records.length === 0 ? (
              <TableMessage columns={COLUMNS} wideOnly={1}>
                No record matches these filters.
              </TableMessage>
            ) : (
              <LeaderboardBody className={loading ? "opacity-60" : undefined}>
                {records.map((record) => (
                  <RecordRow
                    key={record.id}
                    record={record}
                    selected={String(record.id) === selection.selected}
                    select={selection.select}
                  />
                ))}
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
