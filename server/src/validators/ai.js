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
});
