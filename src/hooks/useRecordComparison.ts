"use client";

import { useCallback } from "react";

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

const CLEARS_COMPARISON = [COMPARE_PARAM];

/**
 * Picking rows on a list whose records can be compared with each other, such
 * as a map's leaderboard.
 *
 * Picking a record that is being compared swaps the two, so the comparison
 * stays the same one seen from the other side. Comparing a record while none
 * is selected selects it instead: there is nothing to compare it with yet.
 * Closing the selection ends the comparison along with it.
 */
export function useComparableRecordSelection() {
  const { setParams } = useUrlParams();
  const { selected, close } = useRowSelection("record", {
    clears: CLEARS_COMPARISON,
  });
  const { compared, toggle } = useRecordComparison();
  const plainSelect = useRowSelection("record").select;

  const select = useCallback(
    (value: string) => {
      const params = new URLSearchParams(window.location.search);
      const current = params.get("record");
      const comparedNow = readCompared(params.get(COMPARE_PARAM));

      if (current && current !== value && comparedNow.includes(value)) {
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
    [close, plainSelect, setParams],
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
  };
}
