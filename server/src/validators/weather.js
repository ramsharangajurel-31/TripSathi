import { z } from "zod";

import { diffInDays, parseDate } from "../services/planner/dates.js";
import { MAX_RANGE_DAYS } from "../services/weather/weather.service.js";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
  .refine((value) => parseDate(value) !== null, "This is not a real date.");

export const weatherQuery = z
  .strictObject({ from: date, to: date })
  .superRefine((value, context) => {
    if (parseDate(value.from) === null || parseDate(value.to) === null) return;

    if (value.to < value.from) {
      context.addIssue({ code: "custom", path: ["to"], message: "The end date cannot be before the start date." });
    } else if (diffInDays(value.from, value.to) + 1 > MAX_RANGE_DAYS) {
      context.addIssue({ code: "custom", path: ["to"], message: `Ask for at most ${MAX_RANGE_DAYS} days at a time.` });
    }
  });

// "Right now" takes no options.
export const currentQuery = z.strictObject({});
