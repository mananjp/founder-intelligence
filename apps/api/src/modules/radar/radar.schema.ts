import { z } from "zod";
import { WatchItemKind } from "@fi/contracts";

export const createWatchItemBody = z.object({
  kind: WatchItemKind,
  target: z.string().min(1).max(500),
  frequencyHours: z.number().int().positive().max(720).default(168),
});
