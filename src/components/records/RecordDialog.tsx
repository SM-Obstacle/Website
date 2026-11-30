"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import RecordDetails, {
  RecordMapName,
  RecordPlayerName,
  useSelectedRecord,
} from "./RecordDetails";

/** The selected record on the layouts too narrow to keep a panel open. */
export default function RecordDialog({
  recordId,
  hidden = false,
  onClose,
  onPickComparison,
}: {
  recordId: string | null;
  /** Stepped aside while the list under it is used, the record kept selected. */
  hidden?: boolean;
  onClose: () => void;
  /** Offered where the record can be compared with others on the list. */
  onPickComparison?: () => void;
}) {
  const { selected, record, error } = useSelectedRecord(recordId);

  return (
    <Dialog
      open={selected && !hidden}
      // Only an actual dismissal closes the record: stepping aside leaves it.
      onOpenChange={(next) => !next && !hidden && onClose()}
    >
      <DialogContent className="max-h-[85dvh] gap-inset rounded-block bg-popover p-inset sm:max-w-2xl">
        <DialogHeader className="px-3 pe-10 pt-2">
          <DialogTitle className="truncate text-xl">
            <RecordPlayerName record={record} />
          </DialogTitle>

          <DialogDescription asChild>
            <div className="truncate">
              <RecordMapName record={record} />
            </div>
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="min-h-0 rounded-panel">
          <div className="flex flex-col gap-inset">
            <RecordDetails
              record={record}
              error={error}
              onPickComparison={onPickComparison}
            />
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
