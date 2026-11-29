interface LiveRecord {
  player: { login: string };
  map: { gameId: string };
}

/**
 * Puts a record the API just announced on top of a list of records.
 *
 * The tables hold one record per player per map, their personal best, so the
 * one it beats is taken out. That also covers the same record arriving twice.
 */
export function withNewRecord<R extends LiveRecord>(
  records: readonly R[],
  record: R,
): R[] {
  return [
    record,
    ...records.filter(
      (other) =>
        other.player.login !== record.player.login ||
        other.map.gameId !== record.map.gameId,
    ),
  ];
}
