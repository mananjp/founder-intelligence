import { z } from "zod";
import { ClaimStatus } from "@fi/contracts";

export const ClaimModuleParam = z.enum([
  "market",
  "customer",
  "competitive",
  "demand",
  "pricing",
  "gtm",
]);

export const listClaimsQuery = z.object({
  module: ClaimModuleParam.optional(),
  status: ClaimStatus.optional(),
});
export type ListClaimsQuery = z.infer<typeof listClaimsQuery>;
