import { getMapAttractions, getMapPlaces } from "../services/maps/places.service.js";
import { getRoute } from "../services/maps/routing.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const route = asyncHandler(async (req, res) => {
  sendSuccess(res, await getRoute(req.valid.query.stops));
});

export const places = asyncHandler(async (req, res) => {
  sendSuccess(res, await getMapPlaces());
});

export const attractions = asyncHandler(async (req, res) => {
  sendSuccess(res, await getMapAttractions());
});
