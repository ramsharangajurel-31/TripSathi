import { getCurrentWeather, getDestinationWeather } from "../services/weather/weather.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const destinationWeather = asyncHandler(async (req, res) => {
  sendSuccess(res, await getDestinationWeather(req.valid.params.id, req.valid.query));
});

export const currentWeather = asyncHandler(async (req, res) => {
  sendSuccess(res, await getCurrentWeather());
});
