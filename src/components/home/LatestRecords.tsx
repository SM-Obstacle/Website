"use client";

import { useQuery, useSubscription } from "@apollo/client/react";
import { Medal } from "lucide-react";

import { gql } from "@/app/__generated__";
import { FormattedTimeAgo } from "@/components/FormattedDate";
import { MPFormatLink } from "@/components/MPFormat";
import {
  Leaderboard,
  LeaderboardBody,
  LeaderboardCell,
  LeaderboardHead,
  LeaderboardHeader,
  LeaderboardRow,
  NameCell,
  TimeCell,
} from "@/components/tables/Leaderboard";
import { TableError, TableSkeleton } from "@/components/tables/TableStates";
import Time from "@/components/Time";
import { withNewRecord } from "@/lib/live-records";
import { cn } from "@/lib/utils";

const RECORDS_SUBSCRIPTION = gql(/* GraphQL */ `
  subscription Records {
    latestRecords {
      player {
        login
        name
      }
      map {
        gameId
        name
      }
      ...RecordBase
    }
  }
`);

const GET_RECORDS = gql(/* GraphQL */ `
  query GetRecords(
    $first: Int
    $last: Int
    $after: String
    $before: String
    $filter: RecordsFilter
  ) {
    recordsConnection(
      first: $first
      last: $last
      after: $after
      before: $before
      filter: $filter
    ) {
      nodes {
        player {
          login
          name
        }
        map {
          gameId
          name
        }
        ...RecordBase
      }
    }
  }
`);

const COLUMNS = 5;

/** How many records the table shows. */
const LIMIT = 5;

/** Colours the top three ranks like the podium medals. */
const PODIUM: Record<number, string> = {
  1: "text-medal-gold",
  2: "text-medal-silver",
  3: "text-medal-bronze",
};

export default function LatestRecords() {
  const variables = { first: LIMIT };
  const { data, loading, error } = useQuery(GET_RECORDS, { variables });

  // Each new record the API announces goes on top of the cached list, replacing
  // the player's previous record on that map, or else pushing the oldest out.
  // Writing it to the cache re-renders the table through `useQuery`, so the
  // subscription's own result isn't needed here.
  useSubscription(RECORDS_SUBSCRIPTION, {
    ignoreResults: true,
    onData: ({ client, data: { data } }) => {
      const record = data?.latestRecords;
      if (!record) return;

      client.cache.updateQuery({ query: GET_RECORDS, variables }, (prev) => {
        // Not loaded yet: the query's own answer will include it.
        if (!prev) return prev;
        return {
          ...prev,
          recordsConnection: {
            ...prev.recordsConnection,
            nodes: withNewRecord(prev.recordsConnection.nodes, record).slice(
              0,
              LIMIT,
            ),
          },
        };
      });
    },
  });

  const records = data?.recordsConnection.nodes;

  return (
    <Leaderboard>
      <LeaderboardHeader className="text-base">
        <LeaderboardRow>
          <LeaderboardHead>Player</LeaderboardHead>
          <LeaderboardHead>Map</LeaderboardHead>
          <LeaderboardHead className="w-28">Time</LeaderboardHead>
          <LeaderboardHead className="hidden w-20 text-right sm:table-cell">
            Date
          </LeaderboardHead>
          <LeaderboardHead className="w-14 text-right">#</LeaderboardHead>
        </LeaderboardRow>
      </LeaderboardHeader>

      {error ? (
        <TableError
          columns={COLUMNS}
          wideOnly={1}
          wideFrom="sm"
          message={error.message}
        />
      ) : loading || !records ? (
        <TableSkeleton columns={COLUMNS} wideOnly={1} wideFrom="sm" rows={5} />
      ) : (
        <LeaderboardBody>
          {records.map((record) => (
            <LeaderboardRow key={record.id}>
              <NameCell>
                <MPFormatLink
                  className="font-bold"
                  path={`/player/${record.player.login}`}
                >
                  {record.player.name}
                </MPFormatLink>
              </NameCell>
              <NameCell>
                <MPFormatLink
                  className="font-bold"
                  path={`/map/${record.map.gameId}`}
                >
                  {record.map.name}
                </MPFormatLink>
              </NameCell>
              <TimeCell className="not-italic">
                <Time>{record.time}</Time>
              </TimeCell>
              <LeaderboardCell className="hidden text-right sm:table-cell">
                <FormattedTimeAgo>{record.recordDate}</FormattedTimeAgo>
              </LeaderboardCell>
              <LeaderboardCell
                className={cn(
                  "text-right",
                  PODIUM[record.rank] && `font-bold ${PODIUM[record.rank]}`,
                )}
              >
                <span className="inline-flex items-center justify-end gap-1">
                  <Medal className="size-4" />
                  {record.rank}
                </span>
              </LeaderboardCell>
            </LeaderboardRow>
          ))}
        </LeaderboardBody>
      )}
    </Leaderboard>
  );
}
