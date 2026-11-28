"""Export the K-Means evaluation from notebooks/05_clustering.ipynb to JSON.

The notebook prints inertia and silhouette for every K it tried and the final
model's silhouette, but does not save them. This reads those printed lines so
the dashboard can draw the elbow and silhouette curves from the real run.

Usage:
    python scripts/export_clustering_evaluation.py
"""
import json
import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
NOTEBOOK = PROJECT_ROOT / "notebooks" / "05_clustering.ipynb"
OUTPUT = PROJECT_ROOT / "results" / "clustering" / "clustering_evaluation.json"

K_LINE = re.compile(r"K = (\d+), Inertia = ([\d.]+), Silhouette = ([\d.]+)")
FINAL_SILHOUETTE = re.compile(r"Final Silhouette Score: ([\d.]+)")
FINAL_K = re.compile(r"Number of Clusters: (\d+)")
SAMPLE = re.compile(r"Sample Shape: \((\d+), \d+\)")


def notebook_text() -> str:
    notebook = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    parts = []
    for cell in notebook["cells"]:
        for output in cell.get("outputs", []):
            parts.append("".join(output.get("text", "")))
    return "\n".join(parts)


def main() -> None:
    text = notebook_text()

    scores = {}
    for k, inertia, silhouette in K_LINE.findall(text):
        scores[int(k)] = {"k": int(k), "inertia": float(inertia), "silhouette": float(silhouette)}

    final_k = FINAL_K.search(text)
    final_silhouette = FINAL_SILHOUETTE.search(text)
    sample = SAMPLE.search(text)
    if not scores or not final_k or not final_silhouette:
        raise ValueError("Could not find the evaluation output in the clustering notebook. Re-run it first.")

    evaluation = {
        "source": "notebooks/05_clustering.ipynb",
        "algorithm": "KMeans (random_state=42, n_init=10) on 16 standardised daily features",
        "selected_k": int(final_k.group(1)),
        "final_silhouette": float(final_silhouette.group(1)),
        "silhouette_sample_size": int(sample.group(1)) if sample else None,
        "scores": [scores[k] for k in sorted(scores)],
    }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(evaluation, indent=2), encoding="utf-8")
    print(f"Saved {len(scores)} K values to {OUTPUT}")


if __name__ == "__main__":
    main()
