import type {
  MapsFilter,
  PlayersFilter,
  RecordsFilter,
  StringFilter,
} from "@/app/__generated__/graphql";

/**
 * Anything that can be read like a `URLSearchParams`: the real thing on the
 * client, or Next's `ReadonlyURLSearchParams`.
 */
export type ReadableParams = Pick<URLSearchParams, "get">;

export const PLAYER_FILTER_KEYS = ["playerLogin", "playerName"] as const;
export const MAP_FILTER_KEYS = ["mapUid", "mapName"] as const;
export const RECORD_FILTER_KEYS = [
  "beforeDate",
  "afterDate",
  "timeGt",
  "timeLt",
  "rankGt",
  "rankLt",
] as const;

export const RECORDS_FILTER_KEYS = [
  ...PLAYER_FILTER_KEYS,
  ...MAP_FILTER_KEYS,
  ...RECORD_FILTER_KEYS,
] as const;
export const PLAYERS_FILTER_KEYS = PLAYER_FILTER_KEYS;
export const MAPS_FILTER_KEYS = [
  ...MAP_FILTER_KEYS,
  ...PLAYER_FILTER_KEYS,
] as const;

function text(params: ReadableParams, key: string): string | undefined {
  return params.get(key)?.trim() || undefined;
}

/** The param a text field's "exact match" checkbox writes to. */
export function exactKey(key: string): string {
  return `${key}Exact`;
}

/**
 * A string comparison, exact when the field's companion `<key>Exact` param is
 * set. Exact means the whole value, case-sensitively; otherwise the value is
 * looked for anywhere in the column.
 */
function string(
  params: ReadableParams,
  key: string,
): StringFilter | undefined {
  const value = text(params, key);
  if (value === undefined) return undefined;
  return { value, exact: params.get(exactKey(key)) === "1" };
}

function number(params: ReadableParams, key: string): number | undefined {
  const raw = text(params, key);
  if (raw === undefined) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** `undefined` when every field is empty, so we don't send a no-op filter. */
function orUndefined<T extends object>(filter: T): T | undefined {
  return Object.values(filter).some((value) => value !== undefined)
    ? filter
    : undefined;
}

export function buildPlayersFilter(
  params: ReadableParams,
): PlayersFilter | undefined {
  return orUndefined({
    playerLogin: string(params, "playerLogin"),
    playerName: string(params, "playerName"),
  });
}

export function buildMapsFilter(
  params: ReadableParams,
): MapsFilter | undefined {
  return orUndefined({
    mapUid: string(params, "mapUid"),
    mapName: string(params, "mapName"),
    author: buildPlayersFilter(params),
  });
}

/**
 * The text fields that, matched exactly, name the one player or map the rank
 * filters need. The API only filters by rank within the records of a player or
 * of a map: across every record it would have to look up the rank of each.
 */
export const RANK_FILTER_SCOPE_KEYS = ["playerLogin", "mapUid"] as const;

export type RankFilterScope =
  | { kind: "player"; login: string }
  | { kind: "map"; gameId: string };

/**
 * The player or map whose records the rank filters can apply to, if the
 * filters name one exactly. A map wins over a player: its ranks are turned
 * into a time condition, where a player's records have to be scanned.
 */
export function readRankFilterScope(
  params: ReadableParams,
): RankFilterScope | undefined {
  const exact = (key: (typeof RANK_FILTER_SCOPE_KEYS)[number]) => {
    const filter = string(params, key);
    return filter?.exact ? filter.value : undefined;
  };
  const gameId = exact("mapUid");
  if (gameId !== undefined) return { kind: "map", gameId };
  const login = exact("playerLogin");
  if (login !== undefined) return { kind: "player", login };
  return undefined;
}

/**
 * Rank bounds are left out without a player or map to apply them to, as the
 * API would reject them; a URL can still carry them from before.
 */
export function buildRecordsFilter(
  params: ReadableParams,
): RecordsFilter | undefined {
  const ranked = readRankFilterScope(params) !== undefined;
  return orUndefined({
    player: buildPlayersFilter(params),
    map: orUndefined({
      mapUid: string(params, "mapUid"),
      mapName: string(params, "mapName"),
      author: orUndefined({
        playerLogin: string(params, "mapAuthorLogin"),
        playerName: string(params, "mapAuthorName"),
      }),
    }),
    beforeDate: text(params, "beforeDate"),
    afterDate: text(params, "afterDate"),
    timeGt: number(params, "timeGt"),
    timeLt: number(params, "timeLt"),
    rankGt: ranked ? number(params, "rankGt") : undefined,
    rankLt: ranked ? number(params, "rankLt") : undefined,
  });
}

export function countActiveFilters(
  params: ReadableParams,
  keys: readonly string[],
): number {
  return keys.filter((key) => text(params, key) !== undefined).length;
}
