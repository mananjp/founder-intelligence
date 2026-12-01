import { z } from "zod";
import { ExperimentMethod, ExperimentStatus } from "@fi/contracts";

export const createExperimentBody = z.object({
  assumptionId: z.string().uuid().optional(),
  method: ExperimentMethod,
  hypothesis: z.string().min(5).max(2000),
  expectedLearning: z.number().min(0).max(1).default(0.7),
  decisionImpact: z.number().min(0).max(1).default(0.7),
  costTime: z.number().positive().default(1),
});

export const updateExperimentBody = z
  .object({
    status: ExperimentStatus.optional(),
    result: z.string().max(4000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: "At least one field must be provided",
  });
