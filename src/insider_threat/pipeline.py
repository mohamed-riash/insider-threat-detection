"""Run the analysis end to end, or any part of it.

    python -m insider_threat run                 # features -> evaluation
    python -m insider_threat run --from risk     # re-score without re-training
    python -m insider_threat run --stage clean   # clean the raw logs (slow, ~1.6 GB)
    python -m insider_threat stages              # list the stages

Every stage reads its inputs from disk and writes its outputs to disk, so a
stage can be re-run on its own once the earlier ones have produced their files.
"""

from __future__ import annotations

import argparse
import logging
import sys
import time
from collections.abc import Callable

from insider_threat import config

logger = logging.getLogger("insider_threat")


def _clean() -> None:
    from insider_threat.data import cleaning

    if cleaning.main(["--project-root", str(config.PROJECT_ROOT)]) != 0:
        raise RuntimeError("Data cleaning reported validation failures; see reports/cleaning_report.md.")


def _features() -> None:
    from insider_threat.features import engineering

    engineering.run()


def _activity() -> None:
    from insider_threat.features import activity_profile

    activity_profile.run()


def _clustering() -> None:
    from insider_threat.models import clustering

    clustering.run()


def _anomaly() -> None:
    from insider_threat.models import anomaly

    anomaly.run()


def _association() -> None:
    from insider_threat.models import association

    association.run()


def _integrate() -> None:
    from insider_threat.risk import integration

    integration.run()


def _risk() -> None:
    from insider_threat.risk import scoring

    scoring.run()


def _evaluate() -> None:
    from insider_threat.evaluation import metrics

    metrics.evaluate()


STAGES: dict[str, tuple[Callable[[], None], str]] = {
    "clean": (_clean, "Validate and clean the raw CERT logs -> data/cleaned/"),
    "features": (_features, "Aggregate events into user-day features -> data/features/"),
    "activity": (_activity, "Hour x weekday activity profile -> results/analytics/"),
    "clustering": (_clustering, "K-Means clusters and K evaluation -> results/clustering/"),
    "anomaly": (_anomaly, "Isolation Forest scores -> results/anomaly/"),
    "association": (_association, "Apriori rules and day evidence -> results/association/"),
    "integrate": (_integrate, "Join features and model outputs -> results/risk/"),
    "risk": (_risk, "Deviation, daily and user risk scores -> results/risk/"),
    "evaluate": (_evaluate, "Score the results against the known insiders -> results/evaluation/"),
}
DEFAULT_STAGES = [name for name in STAGES if name != "clean"]


def run(stages: list[str]) -> None:
    for name in stages:
        action, description = STAGES[name]
        logger.info("=== %s: %s", name, description)
        started = time.perf_counter()
        action()
        logger.info("=== %s finished in %.1fs", name, time.perf_counter() - started)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m insider_threat", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("stages", help="List the pipeline stages")
    run_parser = commands.add_parser("run", help="Run pipeline stages")
    choice = run_parser.add_mutually_exclusive_group()
    choice.add_argument("--stage", action="append", choices=list(STAGES), help="Run only this stage (repeatable)")
    choice.add_argument("--from", dest="start", choices=DEFAULT_STAGES, help="Run this stage and every later one")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    args = parse_args(argv)
    if args.command == "stages":
        for name, (_, description) in STAGES.items():
            print(f"{name:<12} {description}{'' if name in DEFAULT_STAGES else '  (only when asked)'}")
        return 0
    if args.stage:
        stages = [name for name in STAGES if name in args.stage]
    elif args.start:
        stages = DEFAULT_STAGES[DEFAULT_STAGES.index(args.start) :]
    else:
        stages = DEFAULT_STAGES
    run(stages)
    return 0


if __name__ == "__main__":
    sys.exit(main())
