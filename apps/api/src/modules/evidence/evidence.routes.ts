import { Router } from "express";
import { requireWorkspace } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { evidenceRepo } from "./evidence.repo.js";
import { listClaimsQuery, type ListClaimsQuery } from "./evidence.schema.js";

export const evidenceRouter = Router({ mergeParams: true });
evidenceRouter.use(requireWorkspace);

evidenceRouter.get(
  "/claims",
  validate({ query: listClaimsQuery }),
  async (req, res) => {
    const { ideaId } = req.params as { ideaId: string };
    const query = listClaimsQuery.parse(req.query) as ListClaimsQuery;
    const claims = await evidenceRepo.listClaims(req.workspaceId!, ideaId, query);
    res.json({ data: claims });
  },
);

evidenceRouter.get("/claims/:claimId", async (req, res) => {
  const { ideaId, claimId } = req.params as {
    ideaId: string;
    claimId: string;
  };
  const detail = await evidenceRepo.getClaimDetail(
    req.workspaceId!,
    ideaId,
    claimId,
  );
  res.json({ data: detail });
});

evidenceRouter.get("/sources", async (req, res) => {
  const { ideaId } = req.params as { ideaId: string };
  const sources = await evidenceRepo.listSources(req.workspaceId!, ideaId);
  res.json({ data: sources });
});
