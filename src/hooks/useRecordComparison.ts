"use client";

import { useCallback } from "react";

import { WIDE_ENOUGH_FOR_A_PANEL } from "@/components/layout/DetailAside";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRowSelection } from "@/hooks/useRowSelection";
import { useUrlParams } from "@/hooks/useUrlParams";

/** The query string param the compared records are held in. */
export const COMPARE_PARAM = "compare";

/**
 * How many records can be laid over the selected one. Past this the chart turns
 * into a thicket of bars, and each compared record costs a query of its own.
 */
export const MAX_COMPARED = 4;

/** Only actual record ids, deduplicated, and no more than fit. */
export function readCompared(value: string | null): string[] {
  if (!value) return [];

  const ids = value
    .split(",")
    .filter((id) => Number.isInteger(Number(id)) && Number(id) > 0);

  return [...new Set(ids)].slice(0, MAX_COMPARED);
}

/**
 * The records compared with the selected one, kept in the query string beside
 * it so a comparison survives a reload and can be linked to.
 *
 * Like `useRowSelection`, the callbacks read the URL rather than closing over
 * it, so a memoised row can hold on to them.
 */
export function useRecordComparison() {
  const { searchParams, setParams } = useUrlParams();
  const compared = readCompared(searchParams.get(COMPARE_PARAM));

  const write = useCallback(
    (ids: readonly string[]) =>
      setParams({ [COMPARE_PARAM]: ids.length > 0 ? ids.join(",") : undefined }),
    [setParams],
  );

  /**
   * Adds a record to the comparison, or takes it back out. The oldest one gives
   * way once the comparison is full, so the button never just does nothing.
   */
  const toggle = useCallback(
    (id: string) => {
      const current = readCompared(
        new URLSearchParams(window.location.search).get(COMPARE_PARAM),
      );

      write(
        current.includes(id)
          ? current.filter((other) => other !== id)
          : [...current, id].slice(-MAX_COMPARED),
      );
    },
    [write],
  );

  const clear = useCallback(() => write([]), [write]);

  return { compared, toggle, clear };
}

/**
 * Set while the records to compare are being picked on a screen too narrow to
 * keep the details beside the list: the dialog holding them steps aside so the
 * list underneath can be reached, and comes back once the picking is done.
 */
export const PICKING_PARAM = "picking";

/** What closing the selected record leaves behind: nothing of a comparison. */
export const CLEARS_COMPARISON = [COMPARE_PARAM, PICKING_PARAM];

/** Whether records are being picked for comparison, on a narrow screen. */
export function usePickingComparison() {
  const { searchParams, setParams } = useUrlParams();
  const wide = useMediaQuery(WIDE_ENOUGH_FOR_A_PANEL);

  const start = useCallback(
    () => setParams({ [PICKING_PARAM]: "1" }),
    [setParams],
  );
  const stop = useCallback(
    () => setParams({ [PICKING_PARAM]: undefined }),
    [setParams],
  );

  return {
    // A wide screen keeps the list beside the details: nothing to step aside
    // for, even if the window was widened halfway through.
    picking: !wide && searchParams.get(PICKING_PARAM) === "1",
    start,
    stop,
  };
}

/**
 * Picking rows on a list whose records can be compared with each other, such
 * as a map's leaderboard.
 *
 * Picking a record that is being compared swaps the two, so the comparison
 * stays the same one seen from the other side. Comparing a record while none
 * is selected selects it instead: there is nothing to compare it with yet.
 * Closing the selection ends the comparison along with it.
 *
 * While records are being picked for comparison (see `usePickingComparison`),
 * tapping a row adds it to the comparison or takes it out — the compare
 * buttons are a small target on a phone — and tapping the selected record
 * brings its details back.
 */
export function useComparableRecordSelection() {
  const { setParams } = useUrlParams();
  const { selected, close } = useRowSelection("record", {
    clears: CLEARS_COMPARISON,
  });
  const { compared, toggle } = useRecordComparison();
  const { picking, stop: stopPicking } = usePickingComparison();
  const plainSelect = useRowSelection("record").select;

  const select = useCallback(
    (value: string) => {
      const params = new URLSearchParams(window.location.search);
      const current = params.get("record");
      const comparedNow = readCompared(params.get(COMPARE_PARAM));

      if (picking && current) {
        if (current === value) {
          stopPicking();
        } else {
          toggle(value);
        }
      } else if (current && current !== value && comparedNow.includes(value)) {
        setParams({
          record: value,
          [COMPARE_PARAM]: comparedNow
            .map((id) => (id === value ? current : id))
            .join(","),
        });
      } else if (current === value) {
        // Unpicking the record leaves nothing for the others to be compared
        // with.
        close();
      } else {
        plainSelect(value);
      }
    },
    [close, picking, plainSelect, setParams, stopPicking, toggle],
  );

  const toggleCompared = useCallback(
    (value: string) => {
      const current = new URLSearchParams(window.location.search).get("record");
      if (current) {
        toggle(value);
      } else {
        plainSelect(value);
      }
    },
    [plainSelect, toggle],
  );

  return {
    selected,
    select,
    close,
    compared,
    toggleCompared,
    picking,
    stopPicking,
  };
}
