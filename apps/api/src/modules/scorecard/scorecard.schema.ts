import { z } from "zod";
import { DimensionKey } from "@fi/contracts";

export const computeScorecardBody = z
  .object({
    runId: z.string().uuid().optional(),
  })
  .optional()
  .default({});

export const ScoreProposalSummary = z.object({
  dimension: DimensionKey,
  rating: z.number().min(0).max(10),
  rationale: z.string().optional(),
});
