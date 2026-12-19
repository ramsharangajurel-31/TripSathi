import { z } from "zod";

export const extractBody = z.strictObject({ text: z.string().trim().min(5, "Describe your trip in a sentence or two.").max(1500, "Please keep it under 1500 characters.") });

export const chatBody = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .min(1)
    .max(40),
  // The saved trip to talk about (signed-in only). Only the id is sent: the server reads the trip itself.
  tripId: z.string().min(1).max(100).optional(),
  // The language of the website. Only changes the language of the reply, never the rules.
  language: z.enum(["en", "ne"]).optional(),
});
