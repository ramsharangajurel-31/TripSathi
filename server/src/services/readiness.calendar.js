// Glue between a stored trip and the pure .ics builder.
import { buildIcs, icsFileName } from "./calendarExport.js";

export function buildCalendar(trip, catalog) {
  return {
    fileName: icsFileName(trip.title),
    text: buildIcs({ ...trip, id: String(trip._id) }, { placeName: (slug) => catalog.getPlaceName(slug) }),
  };
}
