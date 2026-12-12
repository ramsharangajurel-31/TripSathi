import { Destination } from "../../models/index.js";
import { coordinatesFor } from "../weather/coordinates.js";

/**
 * Every active destination that has a known point, for the map on the home
 * page. Hidden destinations and ones with no location are left out.
 * Only public catalog facts are returned.
 */
export async function getMapPlaces() {
  const destinations = await Destination.find({ status: "active" })
    .select("slug name province tagline location")
    .sort({ name: 1 })
    .lean();

  return destinations.flatMap((destination) => {
    const point = coordinatesFor(destination);
    if (!point) return [];

    return [
      {
        slug: destination.slug,
        name: destination.name,
        province: destination.province,
        tagline: destination.tagline,
        latitude: point.latitude,
        longitude: point.longitude,
      },
    ];
  });
}
