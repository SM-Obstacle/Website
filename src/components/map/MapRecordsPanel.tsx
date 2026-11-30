"use client";

import { SectionLink } from "@/components/layout/SectionHeader";
import { Panel } from "@/components/layout/Panel";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUrlParams } from "@/hooks/useUrlParams";
import BestTimeHistory from "./BestTimeHistory";
import MapLeaderboard from "./MapLeaderboard";

/** The query string param holding which view of the records is shown. */
const VIEW_PARAM = "view";
const HISTORY = "history";

/**
 * The records of a map, as its leaderboard or as the history of its R1.
 *
 * Both share the room under the map's header, so they take turns in it rather
 * than squeezing each other. Which one is showing lives in the query string,
 * so a link to a map's R1 history opens on it. Picking a record works the same
 * on either, and the details it opens stay put when switching.
 */
export default function MapRecordsPanel({
  gameId,
  event,
  allRecordsHref,
}: {
  gameId: string;
  event?: { handle: string; editionId: number };
  /** Where the map's records can be browsed in full, when they can. */
  allRecordsHref?: string;
}) {
  const { searchParams, setParams } = useUrlParams();
  const history = searchParams.get(VIEW_PARAM) === HISTORY;

  return (
    <Panel
      className="flex min-h-0 flex-1 flex-col"
      header={
        <div className="flex items-center justify-between gap-2">
          <ToggleGroup
            type="single"
            spacing={1}
            value={history ? HISTORY : "leaderboard"}
            onValueChange={(value) =>
              value &&
              setParams({ [VIEW_PARAM]: value === HISTORY ? HISTORY : null })
            }
            aria-label="Records view"
            className="-ml-2"
          >
            <ToggleGroupItem
              value="leaderboard"
              className="cursor-pointer text-lg font-extrabold sm:text-xl"
            >
              Leaderboard
            </ToggleGroupItem>
            <ToggleGroupItem
              value={HISTORY}
              className="cursor-pointer text-lg font-extrabold sm:text-xl"
            >
              R1 history
            </ToggleGroupItem>
          </ToggleGroup>

          {allRecordsHref && !history && (
            <SectionLink href={allRecordsHref} compact />
          )}
        </div>
      }
    >
      {history ? (
        <BestTimeHistory gameId={gameId} event={event} />
      ) : (
        <MapLeaderboard gameId={gameId} event={event} />
      )}
    </Panel>
  );
}
