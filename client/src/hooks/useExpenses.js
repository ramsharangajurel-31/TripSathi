import { useCallback, useEffect, useRef, useState } from "react";

import { toApiError } from "../services/api";
import { fetchExpenses, saveExpensesRequest } from "../services/expensesApi";

export const EXPENSE_CATEGORIES = [
  { key: "transport", label: "Transportation" },
  { key: "accommodation", label: "Accommodation" },
  { key: "food", label: "Food" },
  { key: "activities", label: "Activities" },
  { key: "other", label: "Shopping and other" },
];

export const MAX_EXPENSES = 300;

/**
 * A trip's real spending.
 *
 *   const { items, summary, status, error, saving, reload, add, remove } = useExpenses(tripId);
 *
 *  add({ date, category, amount, note })   resolves to { ok: true } or { ok: false, error }
 *  remove(id)
 *
 * A new entry shows at once. The whole list is then sent to the server, one
 * request at a time, always with the newest state; the totals shown are the
 * server's. If the server refuses, the list is loaded again, so the page
 * never shows something that was not saved.
 */
export default function useExpenses(tripId) {
  const [state, setState] = useState({ status: "loading", items: [], summary: null, error: null });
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

    fetchExpenses(tripId)
      .then(({ items, summary }) => {
        if (!current) return;
        latest.current = items;
        setState({ status: "ready", items, summary, error: null });
      })
      .catch((failure) => {
        if (current) setState({ status: "error", items: [], summary: null, error: toApiError(failure) });
      });

    return () => {
      current = false;
    };
  }, [tripId, attempt]);

  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, status: "loading", error: null }));
    setAttempt((value) => value + 1);
  }, []);

  const flush = useCallback(async () => {
    if (sending.current) return { ok: true };
    sending.current = true;
    setSaving(true);

    try {
      let sent;
      let answer;
      do {
        sent = latest.current;
        answer = await saveExpensesRequest(tripId, sent);
      } while (sent !== latest.current);

      if (alive.current) setState((previous) => ({ ...previous, summary: answer.summary }));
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

  const add = useCallback(
    async ({ date, category, amount, note }) => {
      const value = Number(amount);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, error: "Choose a date." };
      if (!Number.isInteger(value) || value < 1) return { ok: false, error: "Enter the amount as a whole number of rupees." };
      if (value > 10_000_000) return { ok: false, error: "That amount is too large." };
      if ((note || "").length > 80) return { ok: false, error: "Keep a note to 80 characters." };
      if (latest.current.length >= MAX_EXPENSES) return { ok: false, error: `You can record up to ${MAX_EXPENSES} expenses.` };

      const id = `x-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      return change((list) => [...list, { id, date, category, amount: value, note: (note || "").trim() }]);
    },
    [change]
  );

  const remove = useCallback((id) => change((list) => list.filter((entry) => entry.id !== id)), [change]);

  return { ...state, saving, reload, add, remove };
}
