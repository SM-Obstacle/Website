"use client";

import {
  DetailColumn,
  DetailPanel,
  WIDE_ENOUGH_FOR_A_PANEL,
} from "@/components/layout/DetailAside";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  CLEARS_COMPARISON,
  usePickingComparison,
} from "@/hooks/useRecordComparison";
import { useRowSelection } from "@/hooks/useRowSelection";
import RecordDetails, {
  RecordMapName,
  RecordPlayerName,
  useSelectedRecord,
} from "./RecordDetails";
import RecordDialog from "./RecordDialog";

/** The picked record, in whatever column the page hands it. */
export function RecordPanel({
  recordId,
  onClose,
}: {
  recordId: string | null;
  onClose: () => void;
}) {
  const { selected, record, error } = useSelectedRecord(recordId);

  if (!selected) return null;

  return (
    <DetailPanel
      title={<RecordPlayerName record={record} />}
      subtitle={<RecordMapName record={record} />}
      closeLabel="Close record details"
      onClose={onClose}
    >
      <RecordDetails record={record} error={error} />
    </DetailPanel>
  );
}

/**
 * The selected record, beside the page on a screen wide enough to hold it and
 * in a dialog otherwise. Both read the selection from the query string, so
 * neither needs anything passed down from the list that made it.
 */
/**
 * `comparable` is for a list whose records can be compared with each other —
 * a map's leaderboard. On a narrow screen the dialog then offers to step aside
 * so the records to compare can be picked from the list underneath it.
 */
export default function RecordAside({ comparable }: { comparable?: boolean }) {
  // Closing the record ends whatever it was being compared with.
  const selection = useRowSelection("record", { clears: CLEARS_COMPARISON });
  const wide = useMediaQuery(WIDE_ENOUGH_FOR_A_PANEL);
  const picking = usePickingComparison();

  return wide ? (
    <DetailColumn selected={selection.selected}>
      {(recordId) => (
        <RecordPanel recordId={recordId} onClose={selection.close} />
      )}
    </DetailColumn>
  ) : (
    <RecordDialog
      recordId={selection.selected}
      hidden={comparable && picking.picking}
      onClose={selection.close}
      onPickComparison={comparable ? picking.start : undefined}
    />
  );
}
