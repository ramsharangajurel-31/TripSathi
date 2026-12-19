import * as notifications from "../services/notifications.service.js";
import { sendDueReminders } from "../services/reminders.service.js";
import { sendWeatherAlerts } from "../services/weather/weatherAlerts.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { languageOf, translateMessage } from "../i18n/ne.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const list = asyncHandler(async (req, res) => {
  await sendDueReminders(req.user._id); // creates what is due first, so it is in this answer
  void sendWeatherAlerts(req.user._id); // in the background: a slow weather service must not slow the list; the alert shows on the next check
  const { items, meta } = await notifications.listNotifications(req.user._id, req.valid.query);
  const lang = languageOf(req.get("accept-language"));
  // Texts written by the server are shown in the reader's language; the stored text is unchanged.
  const shown = lang === "ne"
    ? items.map((item) => {
        const plain = typeof item.toJSON === "function" ? item.toJSON() : { ...item };
        return { ...plain, title: translateMessage(plain.title, lang), message: translateMessage(plain.message, lang) };
      })
    : items;
  sendSuccess(res, shown, { meta });
});

export const unreadCount = asyncHandler(async (req, res) => {
  sendSuccess(res, { unreadCount: await notifications.countUnread(req.user._id) });
});

export const markRead = asyncHandler(async (req, res) => {
  sendSuccess(res, await notifications.markRead(req.user._id, req.valid.params.id));
});

export const markAllRead = asyncHandler(async (req, res) => {
  sendSuccess(res, { updated: await notifications.markAllRead(req.user._id) });
});

export const remove = asyncHandler(async (req, res) => {
  await notifications.deleteNotification(req.user._id, req.valid.params.id);
  sendSuccess(res, { deleted: true, id: req.valid.params.id });
});