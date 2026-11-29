import { gql } from "@/app/__generated__";

/**
 * One page of a mappack's standings. The query spreading it declares the
 * cursor variables (`$first`, `$last`, `$before`, `$after`), read off the URL
 * with `readPagination`.
 */
export const MAPPACK_LB_FRAGMENT = gql(/* GraphQL */ `
  fragment MappackLb on Mappack {
    nbMaps
    leaderboardConnection(
      first: $first
      last: $last
      before: $before
      after: $after
    ) {
      pageInfo {
        hasPreviousPage
        hasNextPage
        startCursor
        endCursor
      }
      nodes {
        rank
        player {
          login
          name
        }
        rankAvg
        mapFinished
        worstRank
      }
    }
  }
`);

export const MAPPACK_PLAYER_INFO_FRAGMENT = gql(/* GraphQL */ `
  fragment MappackPlayerInfo on Mappack {
    player(login: $login) {
      player {
        login
        name
      }
      ranks {
        rank
        map {
          gameId
          name
        }
        lastRank
      }
    }
  }
`);
