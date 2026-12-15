import api from "./api";

// Calls to /api/trips/:id/expenses: what the traveller really spent.
// The server returns { items, summary }; the summary (totals, estimates) is calculated there.

const path = (tripId) => `/trips/${encodeURIComponent(tripId)}/expenses`;

export const fetchExpenses = async (tripId) => (await api.get(path(tripId))).data.data;

export const saveExpensesRequest = async (tripId, items) => (await api.put(path(tripId), { items })).data.data;
