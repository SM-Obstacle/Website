import type { InMemoryCacheConfig } from "@apollo/client";

/**
 * Cache policies shared by the server and browser clients, so the two can't
 * drift. Each builds its own `InMemoryCache` — the browser needs the subclass
 * from `@apollo/client-integration-nextjs` to hydrate what the server sent.
 *
 * `EventEdition.id` is only unique inside its own event — campaign, benchmark
 * and storm_runners all have an edition 2. Normalising on it merges them into
 * a single `EventEdition:2` entry, so every event renders whichever one was
 * written first. Editions are always read through their parent event, so there
 * is nothing to gain from normalising them: keep them inline.
 *
 * `Event` and `Mappack` have no id either, so they are inline too. An inline
 * object is replaced wholesale by the next query that writes the same field,
 * which drops whatever another query had put in it: a page of the leaderboard
 * would wipe the selected player's details and the details' refetch would wipe
 * the leaderboard back, each query going back to loading in turn. `merge: true`
 * folds what each query brings into the object already there instead.
 */
export const typePolicies: InMemoryCacheConfig["typePolicies"] = {
  Event: { merge: true },
  EventEdition: { keyFields: false, merge: true },
  Mappack: { merge: true },
};
