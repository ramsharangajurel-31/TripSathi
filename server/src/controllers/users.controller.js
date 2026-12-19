import * as favorites from "../services/favorites.service.js";
import * as recommendations from "../services/recommendations.service.js";
import * as accountData from "../services/accountData.service.js";
import * as userService from "../services/user.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { clearAuthCookies, setAuthCookies } from "../utils/cookies.js";

export const getProfile = (req, res) => {
  sendSuccess(res, { user: req.user });
};

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateProfile(req.user._id, req.valid.body);
  sendSuccess(res, { user });
});

// New cookies: every other session was ended, this device stays signed in.
export const changePassword = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await userService.changePassword(
    req.user._id,
    req.valid.body,
    req.get("user-agent")
  );
  setAuthCookies(res, { accessToken, refreshToken });
  sendSuccess(res, { user });
});

export const listFavorites = asyncHandler(async (req, res) => {
  sendSuccess(res, { slugs: await favorites.listFavorites(req.user._id) });
});

export const addFavorite = asyncHandler(async (req, res) => {
  sendSuccess(res, { slugs: await favorites.addFavorite(req.user._id, req.valid.params.slug) });
});

export const removeFavorite = asyncHandler(async (req, res) => {
  sendSuccess(res, { slugs: await favorites.removeFavorite(req.user._id, req.valid.params.slug) });
});

export const getRecommendations = asyncHandler(async (req, res) => {
  sendSuccess(res, await recommendations.getRecommendations(req.user._id));
});

export const hideRecommendation = asyncHandler(async (req, res) => {
  sendSuccess(res, { hidden: await recommendations.hideDestination(req.user._id, req.valid.params.slug) });
});

export const showRecommendation = asyncHandler(async (req, res) => {
  sendSuccess(res, { hidden: await recommendations.showDestination(req.user._id, req.valid.params.slug) });
});

export const showAllRecommendations = asyncHandler(async (req, res) => {
  sendSuccess(res, { hidden: await recommendations.showAllDestinations(req.user._id) });
});

export const exportAccount = asyncHandler(async (req, res) => {
  const data = await accountData.exportAccount(req.user._id);
  res.set("Content-Disposition", 'attachment; filename="tripsathi-my-data.json"');
  sendSuccess(res, data);
});

export const deleteAccount = asyncHandler(async (req, res) => {
  const result = await accountData.deleteOwnAccount(req.user._id, req.valid.body.password);
  clearAuthCookies(res);
  sendSuccess(res, result);
});
