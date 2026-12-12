import { z } from "zod";

import { MAX_STOPS } from "../services/maps/routing.service.js";

// ?stops=kathmandu,pokhara,chitwan  (in travel order, 1 to 10 places)
export const routeQuery = z.strictObject({
  stops: z
    .string()
    .max(600)
    .regex(/^[A-Za-z0-9-]+(,[A-Za-z0-9-]+)*$/, "List destination slugs separated by commas.")
    .transform((value) => value.toLowerCase().split(","))
    .refine((list) => list.length <= MAX_STOPS, `Ask for at most ${MAX_STOPS} places.`)
    .refine((list) => new Set(list).size === list.length, "Each place can be listed only once."),
});
