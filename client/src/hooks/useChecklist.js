import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "../services/api";
import { fetchChecklist, resetChecklistRequest, saveChecklistRequest } from "../services/checklistApi";

export const CHECKLIST_GROUPS = ["Documents and money", "Health", "Clothing", "Gear", "Phone and electronics"];
export const MAX_ITEMS = 80;

/**
 * A trip's checklist, with changes saved as they are made.
 *
 *   const { items, status, error, saving, reload, toggle, add, remove, reset } = useChecklist(tripId);
 *
 *  status  "loading" | "ready" | "error"
 *  toggle(id), remove(id)
 *  add(label, group)   resolves to { ok: true } or { ok: false, error }
 *  reset()             makes the suggested list again
 *
 * A tick shows at once. The whole list is then sent to the server, one request
 * at a time, always with the newest state. If the server refuses, the list is
 * loaded again so the page never shows something that was not saved.
 */
export default function useChecklist(tripId) {
  const [state, setState] = useState({ status: "loading", items: [], error: null });
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef([]);
  const sending = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let current = true;

    fetchChecklist(tripId)
      .then((items) => {
        if (!current) return;
        latest.current = items;
        setState({ status: "ready", items, error: null });
      })
      .catch((failure) => {
        if (current) setState({ status: "error", items: [], error: toApiError(failure) });
      });

    return () => {
      current = false;
    };
  }, [tripId, attempt]);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, status: "loading", error: null }));
    setAttempt((value) => value + 1);
  }, []);

  // Sends the newest list; if it changed while sending, sends again.
  const flush = useCallback(async () => {
    if (sending.current) return { ok: true };
    sending.current = true;
    setSaving(true);

    try {
      let sent;
      do {
        sent = latest.current;
        await saveChecklistRequest(tripId, sent);
      } while (sent !== latest.current);
      return { ok: true };
    } catch (failure) {
      if (alive.current) reload();
      return { ok: false, error: toApiError(failure).message };
    } finally {
      sending.current = false;
      if (alive.current) setSaving(false);
    }
  }, [tripId, reload]);

  const change = useCallback(
    (update) => {
      const next = update(latest.current);
      latest.current = next;
      setState((previous) => ({ ...previous, items: next }));
      return flush();
    },
    [flush]
  );

  const toggle = useCallback(
    (id) => change((list) => list.map((entry) => (entry.id === id ? { ...entry, done: !entry.done } : entry))),
    [change]
  );

  const remove = useCallback((id) => change((list) => list.filter((entry) => entry.id !== id)), [change]);

  const add = useCallback(
    async (label, group) => {
      const text = label.trim();
      if (!text) return { ok: false, error: "Write something for the item." };
      if (text.length > 80) return { ok: false, error: "Keep an item to 80 characters." };
      if (latest.current.length >= MAX_ITEMS) return { ok: false, error: `A checklist can have up to ${MAX_ITEMS} items.` };

      const id = `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      return change((list) => [...list, { id, group, label: text, done: false, custom: true }]);
    },
    [change]
  );

  const reset = useCallback(async () => {
    try {
      const items = await resetChecklistRequest(tripId);
      latest.current = items;
      setState({ status: "ready", items, error: null });
      return { ok: true };
    } catch (failure) {
      return { ok: false, error: toApiError(failure).message };
    }
  }, [tripId]);

  return { ...state, saving, reload, toggle, add, remove, reset };
}
