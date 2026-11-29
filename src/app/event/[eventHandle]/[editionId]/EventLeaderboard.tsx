"use client";

import { useQuery } from "@apollo/client/react";

import { gql } from "@/app/__generated__";
import MappackLeaderboard from "@/components/mappack/MappackLeaderboard";
import { useUrlParams } from "@/hooks/useUrlParams";
import { readPagination } from "@/lib/pagination";

const GET_EVENT_LEADERBOARD = gql(/* GraphQL */ `
  query GetEventLeaderboard(
    $eventHandle: String!
    $editionId: Int!
    $first: Int
    $last: Int
    $before: String
    $after: String
  ) {
    event(handle: $eventHandle) {
      edition(editionId: $editionId) {
        mappack {
          ...MappackLb
        }
      }
    }
  }
`);

/**
 * The standings of an event edition, one page at a time.
 *
 * An edition can hold hundreds of players, so they are fetched from the client
 * like every other list on the site, with the page held in the query string.
 */
export default function EventLeaderboard({
  eventHandle,
  editionId,
}: {
  eventHandle: string;
  editionId: number;
}) {
  const { searchParams } = useUrlParams();

  const { data, previousData, loading, error } = useQuery(
    GET_EVENT_LEADERBOARD,
    {
      variables: { eventHandle, editionId, ...readPagination(searchParams) },
      notifyOnNetworkStatusChange: true,
    },
  );

  const edition = (data ?? previousData)?.event.edition;

  return (
    <MappackLeaderboard
      // `null` once loaded means the edition has no mappack, so nobody to rank.
      mappack={edition ? edition.mappack : undefined}
      loading={loading}
      error={error}
      selectable
    />
  );
}
