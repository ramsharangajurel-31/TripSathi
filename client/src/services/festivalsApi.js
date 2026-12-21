import api from "./api";
import { toCalendarFestival } from "../utils/festivalCalendar";

/** The festivals with their dated occurrences (public). Returned in the calendar's shape. */
export async function fetchFestivals(signal) {
  const response = await api.get("/festivals", { signal });
  return response.data.data.map(toCalendarFestival);
}
