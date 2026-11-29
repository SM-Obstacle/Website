"use client";

import { useQuery } from "@apollo/client/react";

import { gql } from "@/app/__generated__";
import MappackLeaderboard from "@/components/mappack/MappackLeaderboard";
import { useUrlParams } from "@/hooks/useUrlParams";
import { readPagination } from "@/lib/pagination";

const GET_MAPPACK_STANDINGS = gql(/* GraphQL */ `
  query GetMappackStandings(
    $mappackId: String!
    $first: Int
    $last: Int
    $before: String
    $after: String
  ) {
    mappack(mappackId: $mappackId) {
      ...MappackLb
    }
  }
`);

/** The standings of a ManiaExchange mappack, one page at a time. */
export default function MappackStandings({ mappackId }: { mappackId: string }) {
  const { searchParams } = useUrlParams();

  const { data, previousData, loading, error } = useQuery(
    GET_MAPPACK_STANDINGS,
    {
      variables: { mappackId, ...readPagination(searchParams) },
      notifyOnNetworkStatusChange: true,
    },
  );

  return (
    <MappackLeaderboard
      mappack={(data ?? previousData)?.mappack}
      loading={loading}
      error={error}
      selectable
    />
  );
}
