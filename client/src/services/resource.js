import { toApiError } from "./api";

/**
 * A small shared cache for data that is fetched once and used by many
 * components (the destination list, say). Every component that asks gets
 * the same answer, and the server is called once, not once per component.
 *
 * Snapshot: { status: "idle" | "loading" | "ready" | "error", data, error }
 *
 *  load(force)   fetches (once at a time). A forced load keeps showing the
 *                old data while the new data arrives.
 *  update(fn)    changes the cached data after an action (fn gets the old
 *                data and returns the new data).
 *  reset()       forgets everything (used when the signed-in user changes,
 *                so one person's data never shows for the next).
 */
export function createResource(fetcher, emptyValue = []) {
  let snapshot = { status: "idle", data: emptyValue, error: null };
  let inflight = null;
  let generation = 0; // raised by reset(), so late answers are ignored
  const listeners = new Set();

  const publish = (changes) => {
    snapshot = { ...snapshot, ...changes };
    listeners.forEach((listener) => listener());
  };

  let queued = null;

  const start = () => {
    const started = generation;
    publish({ status: snapshot.status === "ready" ? "ready" : "loading", error: null });

    inflight = fetcher()
      .then((data) => {
        if (started === generation) publish({ status: "ready", data, error: null });
      })
      .catch((error) => {
        if (started === generation) publish({ status: "error", error: toApiError(error) });
      })
      .finally(() => {
        if (started === generation) inflight = null;
      });
    return inflight;
  };

  const load = (force = false) => {
    if (inflight) {
      if (!force) return inflight;
      // A forced load asked for while another one is running: the running one
      // may have left before the change, so fetch once more when it ends.
      if (!queued) {
        const asked = generation;
        queued = inflight.then(() => {
          queued = null;
          return asked === generation ? start() : undefined;
        });
      }
      return queued;
    }
    if (!force && snapshot.status === "ready") return Promise.resolve();

    return start();
  };

  return {
    load,
    update(change) {
      publish({ data: change(snapshot.data) });
    },
    reset() {
      generation += 1;
      inflight = null;
      publish({ status: "idle", data: emptyValue, error: null });
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}