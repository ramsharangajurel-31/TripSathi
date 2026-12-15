import { Attraction, Destination } from "../../models/index.js";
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

/**
 * Every attraction that has a saved location and belongs to an active
 * destination, for the map. Attractions with no location are left out: a
 * position is never guessed. Only public catalog facts are returned.
 */
export async function getMapAttractions() {
  const destinations = await Destination.find({ status: "active" }).select("slug name province").lean();
  const byId = new Map(destinations.map((destination) => [String(destination._id), destination]));

  const attractions = await Attraction.find({
    destination: { $in: destinations.map((destination) => destination._id) },
    location: { $exists: true },
  })
    .select("name type location destination")
    .sort({ name: 1 })
    .limit(2000)
    .lean();

  return attractions.flatMap((attraction) => {
    const [longitude, latitude] = attraction.location?.coordinates ?? [];
    const destination = byId.get(String(attraction.destination));
    if (!destination || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];

    return [
      {
        id: String(attraction._id),
        name: attraction.name,
        type: attraction.type,
        destination: destination.slug,
        destinationName: destination.name,
        province: destination.province,
        latitude,
        longitude,
      },
    ];
  });
}
