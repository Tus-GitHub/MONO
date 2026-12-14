import { z } from "zod";
import { PlaceCategory } from "@prisma/client";

import { idSchema, optionalText, requiredText } from "@/lib/validation/common";

export const customPlaceSchema = z.object({
  name: requiredText("Place name", 160),
  category: z.nativeEnum(PlaceCategory).default(PlaceCategory.OTHER),
  address: optionalText(240),
  city: optionalText(120),
});

/** How a place is being chosen for a Date / activity. */
export const selectPlaceSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("saved"), savedPlaceId: idSchema }),
  z.object({
    mode: z.literal("external"),
    provider: z.string().trim().min(1).max(40),
    providerPlaceId: z.string().trim().min(1).max(200),
  }),
  z.object({
    mode: z.literal("custom"),
    name: requiredText("Place name", 160),
    category: z.nativeEnum(PlaceCategory).default(PlaceCategory.OTHER),
    address: optionalText(240),
    city: optionalText(120),
  }),
]);
export type CustomPlaceInput = z.infer<typeof customPlaceSchema>;
export type SelectPlaceInput = z.infer<typeof selectPlaceSchema>;
