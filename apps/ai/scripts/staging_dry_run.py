"""Staging real-provider dry run script for the 8-stage research pipeline.

Usage:
    uv run python scripts/staging_dry_run.py --run-id <uuid>
"""

from __future__ import annotations

import argparse
import sys

from fi_ai.research.orchestrator import Orchestrator


def main() -> int:
    parser = argparse.ArgumentParser(description="Execute a real-provider research run on staging.")
    parser.add_argument("--run-id", required=True, help="UUID of an existing research_runs row.")
    args = parser.parse_args()

    orch = Orchestrator(args.run_id)
    final_state = orch.execute()
    print(f"Run {args.run_id} finished in state={final_state.value} spent=${orch.ctx.spent_usd:.2f}/${orch.ctx.budget_usd:.2f}")
    return 0 if final_state.value in {"completed", "partial"} else 1


if __name__ == "__main__":
    sys.exit(main())
