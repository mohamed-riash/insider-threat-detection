"""Copy the result files the API reads into backend/bundled_results, gzipping the CSVs.

Run from backend/ after rerunning the pipeline, then commit backend/bundled_results:

    python scripts/bundle_results.py
"""

import gzip
import os
import shutil
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
os.environ["ITD_RESULTS_DIR"] = str(BACKEND.parent / "results")
sys.path.insert(0, str(BACKEND))

from app.core import config  # noqa: E402


def main() -> None:
    sources = sorted({value for name, value in vars(config).items() if name.endswith("_FILE")})
    target_root = config.BUNDLED_RESULTS_DIR
    if target_root.exists():
        shutil.rmtree(target_root)

    total = 0
    for source in sources:
        relative = source.relative_to(config.RESULTS_DIR)
        if source.suffix == ".csv":
            target = target_root / relative.with_name(relative.name + ".gz")
            target.parent.mkdir(parents=True, exist_ok=True)
            # mtime=0 keeps the output identical when the CSV has not changed.
            with source.open("rb") as raw, gzip.GzipFile(target, "wb", compresslevel=9, mtime=0) as packed:
                shutil.copyfileobj(raw, packed)
        else:
            target = target_root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        total += target.stat().st_size
        print(f"{target.relative_to(BACKEND)}  {target.stat().st_size / 1e6:.1f} MB")
    print(f"{len(sources)} files, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
