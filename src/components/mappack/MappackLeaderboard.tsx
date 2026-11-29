"use client";

import { memo } from "react";

import type { MappackLbFragment } from "@/app/__generated__/graphql";
import { SubPanel } from "@/components/layout/Panel";
import { MPFormatLink } from "@/components/MPFormat";
import NoPropagationLink from "@/components/NoPropagationLink";
import {
  Leaderboard,
  LeaderboardBody,
  LeaderboardCell,
  LeaderboardHead,
  LeaderboardHeader,
  LeaderboardRow,
  NameCell,
  RankCell,
  WideOnlyCell,
  WideOnlyHead,
} from "@/components/tables/Leaderboard";
import PaginationControls from "@/components/tables/PaginationControls";
import {
  TableError,
  TableMessage,
  TableSkeleton,
} from "@/components/tables/TableStates";
import { ScrollArea } from "@/components/ui/scroll-area";
import { selectableRowProps, useRowSelection } from "@/hooks/useRowSelection";

const COLUMNS = 5;

type MappackEntry = MappackLbFragment["leaderboardConnection"]["nodes"][number];

/**
 * One player's standing.
 *
 * An event edition puts hundreds of these on screen at once, and picking a row
 * only ever changes two of them. Memoised on an entry the cache hands back
 * unchanged, the rest cost nothing when the selection moves — which is what
 * keeps the panel's arrival from stuttering on a long leaderboard.
 */
const MappackRow = memo(function MappackRow({
  entry,
  nbMaps,
  selectable,
  selected,
  select,
}: {
  entry: MappackEntry;
  nbMaps: number | null | undefined;
  selectable: boolean;
  selected: boolean;
  select: (value: string) => void;
}) {
  return (
    <LeaderboardRow
      {...(selectable &&
        selectableRowProps(entry.player.login, selected, select))}
    >
      <RankCell>{entry.rank}</RankCell>
      <NameCell>
        <MPFormatLink
          component={NoPropagationLink}
          path={`/player/${entry.player.login}`}
        >
          {entry.player.name}
        </MPFormatLink>
      </NameCell>
      <LeaderboardCell className="text-right">
        <code>{entry.rankAvg}</code>
      </LeaderboardCell>
      <LeaderboardCell className="text-right">
        <code>
          {entry.mapFinished}
          <small>/{nbMaps}</small>
        </code>
      </LeaderboardCell>
      <WideOnlyCell className="text-right">
        <code>{entry.worstRank}</code>
      </WideOnlyCell>
    </LeaderboardRow>
  );
});

/**
 * Standings of a mappack — used both by event editions and by bare
 * ManiaExchange mappacks.
 *
 * Shows one page of the leaderboard: the caller queries it with the cursor
 * window read off the URL (`readPagination`), and the controls below move that
 * window. While the next page loads, `mappack` is the page still on screen.
 *
 * When `selectable` is set, rows become selectable: the chosen player goes in
 * the query string (so the view is shareable) and whoever shows their details —
 * a dialog, a side panel — reads them back from there.
 */
export default function MappackLeaderboard({
  mappack,
  loading = false,
  error,
  selectable = false,
}: {
  mappack: MappackLbFragment | null | undefined;
  loading?: boolean;
  error?: { message: string } | null;
  selectable?: boolean;
}) {
  const selection = useRowSelection("player");

  const connection = mappack?.leaderboardConnection;
  // `undefined` is still loading; `null` is a mappack that isn't there, which
  // has nobody to rank.
  const leaderboard = mappack === null ? [] : connection?.nodes;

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
                <LeaderboardHead className="w-20 text-right md:w-[15%]">
                  <span className="hidden xl:inline">Rank </span>Average
                </LeaderboardHead>
                <LeaderboardHead className="w-20 text-right md:w-[15%]">
                  <span className="hidden xl:inline">Maps </span>Finished
                </LeaderboardHead>
                <WideOnlyHead className="w-[15%] text-right">
                  Worst<span className="hidden xl:inline"> Rank</span>
                </WideOnlyHead>
              </LeaderboardRow>
            </LeaderboardHeader>

            {error ? (
              <TableError
                columns={COLUMNS}
                wideOnly={1}
                message={error.message}
              />
            ) : !leaderboard ? (
              <TableSkeleton columns={COLUMNS} wideOnly={1} />
            ) : leaderboard.length === 0 ? (
              <TableMessage columns={COLUMNS} wideOnly={1}>
                Nobody has played this mappack yet.
              </TableMessage>
            ) : (
              <LeaderboardBody className={loading ? "opacity-60" : undefined}>
                {leaderboard.map((entry) => (
                  <MappackRow
                    key={entry.player.login}
                    entry={entry}
                    nbMaps={mappack?.nbMaps}
                    selectable={selectable}
                    selected={entry.player.login === selection.selected}
                    select={selection.select}
                  />
                ))}
              </LeaderboardBody>
            )}
          </Leaderboard>
        </ScrollArea>
      </SubPanel>

      <SubPanel className="shrink-0">
        <PaginationControls pageInfo={connection?.pageInfo} disabled={loading} />
      </SubPanel>
    </>
  );
}
