import { z } from "zod";

export const createDecisionBody = z.object({
  recommendationId: z.string().uuid().optional(),
  choice: z.string().min(2).max(500),
  rationale: z.string().max(4000).optional(),
  linkedAssumptionIds: z.array(z.string().uuid()).default([]),
  citedClaimIds: z.array(z.string().uuid()).default([]),
});
