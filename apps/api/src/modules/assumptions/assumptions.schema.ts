import { z } from "zod";
import {
  AssumptionImportance,
  AssumptionStatus,
  AssumptionType,
} from "@fi/contracts";

export const createAssumptionBody = z.object({
  type: AssumptionType,
  statement: z.string().min(5).max(1000),
  importance: AssumptionImportance.default("medium"),
  linkedClaimIds: z.array(z.string().uuid()).default([]),
});

export const updateAssumptionBody = z
  .object({
    statement: z.string().min(5).max(1000).optional(),
    importance: AssumptionImportance.optional(),
    status: AssumptionStatus.optional(),
    linkedClaimIds: z.array(z.string().uuid()).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: "At least one field must be provided",
  });
