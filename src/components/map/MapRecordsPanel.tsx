"use client";

import { SectionLink } from "@/components/layout/SectionHeader";
import { Panel } from "@/components/layout/Panel";
import RecordAside from "@/components/records/RecordAside";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CLEARS_COMPARISON } from "@/hooks/useRecordComparison";
import { useUrlParams } from "@/hooks/useUrlParams";
import BestTimeHistory from "./BestTimeHistory";
import MapLeaderboard from "./MapLeaderboard";

/** The query string param holding which view of the records is shown. */
const VIEW_PARAM = "view";
const HISTORY = "history";

/** Whether the map's R1 history is showing rather than its leaderboard. */
function useShowingHistory() {
  const { searchParams } = useUrlParams();
  return searchParams.get(VIEW_PARAM) === HISTORY;
}

/**
 * The selected record of a map page. Only the leaderboard offers to compare
 * it with others: the R1 history is a handful of records that each beat the
 * one before, with nothing to pick the others from on a phone.
 */
export function MapRecordAside() {
  return <RecordAside comparable={!useShowingHistory()} />;
}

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
  const { setParams } = useUrlParams();
  const history = useShowingHistory();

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
              // A comparison started on the leaderboard has no place in the
              // history, which doesn't offer one.
              setParams(
                { [VIEW_PARAM]: value === HISTORY ? HISTORY : null },
                { remove: value === HISTORY ? CLEARS_COMPARISON : [] },
              )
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
