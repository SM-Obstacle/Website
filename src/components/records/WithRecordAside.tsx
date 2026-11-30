import WithDetailAside from "@/components/layout/WithDetailAside";
import RecordAside from "./RecordAside";

/**
 * Wraps a page whose lists select records: the selected one takes a column of
 * its own beside the page. See `WithDetailAside` for `centered`, and
 * `RecordAside` for `comparable`.
 */
export default function WithRecordAside({
  centered,
  comparable,
  children,
}: React.PropsWithChildren<{ centered?: boolean; comparable?: boolean }>) {
  return (
    <WithDetailAside
      centered={centered}
      aside={<RecordAside comparable={comparable} />}
    >
      {children}
    </WithDetailAside>
  );
}
