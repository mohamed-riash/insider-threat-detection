"""Apriori association rules and per-day pattern evidence.

Ported from notebooks/07_association_rules.ipynb with the same items,
thresholds and filtering funnel. See that notebook for the reasoning behind
each step; `config.ASSOCIATION` holds every threshold.
"""

from __future__ import annotations

import itertools
import logging
from dataclasses import dataclass

import numpy as np
import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules

from insider_threat import config
from insider_threat.io import read_features, write_csv

logger = logging.getLogger(__name__)

P = config.ASSOCIATION

# Each "high" item: name -> feature it is derived from.
HIGH_ITEMS = {
    "HIGH_LOGIN_COUNT": "login_count",
    "HIGH_USB_COUNT": "usb_connect_count",
    "HIGH_FILE_COPY": "file_copy_count",
    "HIGH_EXTERNAL_EMAIL": "external_email_count",
    "HIGH_ATTACHMENTS": "total_attachments",
    "HIGH_EMAIL_COUNT": "email_count",
    "HIGH_EMAIL_SIZE": "total_email_size",
}

# Each presence item: name -> feature that must be greater than zero.
PRESENCE_ITEMS = {
    "LOGIN_AFTER_HOURS": "after_hours_login",
    "LOGIN_WEEKEND": "weekend_login",
    "USB_USED": "usb_connect_count",
    "USB_AFTER_HOURS": "usb_after_hours",
    "USB_WEEKEND": "usb_weekend_count",
    "FILE_COPY": "file_copy_count",
    "FILE_AFTER_HOURS": "file_after_hours",
    "FILE_WEEKEND": "file_weekend_count",
    "EMAIL_EXTERNAL": "external_email_count",
    "EMAIL_WITH_ATTACHMENT": "total_attachments",
    "EMAIL_AFTER_HOURS": "email_after_hours",
    "EMAIL_WEEKEND": "email_weekend_count",
}

# Project-defined review signals (not learned). Volume indicators are context only.
RISK_ITEMS = [
    "LOGIN_AFTER_HOURS", "LOGIN_WEEKEND",
    "USB_USED", "HIGH_USB_COUNT", "USB_AFTER_HOURS", "USB_WEEKEND",
    "FILE_COPY", "HIGH_FILE_COPY", "FILE_AFTER_HOURS", "FILE_WEEKEND",
    "EMAIL_EXTERNAL", "HIGH_EXTERNAL_EMAIL", "HIGH_ATTACHMENTS",
    "EMAIL_AFTER_HOURS", "EMAIL_WEEKEND",
]  # fmt: skip

# Column order of the notebook, so Apriori sees the items in the same order.
ITEM_ORDER = [
    "LOGIN_AFTER_HOURS", "LOGIN_WEEKEND", "HIGH_LOGIN_COUNT",
    "USB_USED", "HIGH_USB_COUNT", "USB_AFTER_HOURS", "USB_WEEKEND",
    "FILE_COPY", "HIGH_FILE_COPY", "FILE_AFTER_HOURS", "FILE_WEEKEND",
    "EMAIL_EXTERNAL", "HIGH_EXTERNAL_EMAIL", "EMAIL_WITH_ATTACHMENT", "HIGH_ATTACHMENTS",
    "HIGH_EMAIL_COUNT", "HIGH_EMAIL_SIZE", "EMAIL_AFTER_HOURS", "EMAIL_WEEKEND",
]  # fmt: skip

ITEM_CATEGORY = {item: item.split("_")[0].lower() for item in RISK_ITEMS} | {
    "HIGH_USB_COUNT": "usb",
    "HIGH_FILE_COPY": "file",
    "HIGH_EXTERNAL_EMAIL": "email",
    "HIGH_ATTACHMENTS": "email",
}


@dataclass
class MiningResult:
    items: pd.DataFrame
    high_thresholds: pd.DataFrame
    frequent_itemsets: pd.DataFrame
    rules_all: pd.DataFrame
    rules_filtered: pd.DataFrame
    rules_distinct: pd.DataFrame
    rules_top: pd.DataFrame
    funnel: pd.DataFrame
    patterns: pd.DataFrame
    evidence: pd.DataFrame


def build_items(features: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Yes/no items per user-day, plus the threshold chosen for every 'high' item."""
    items = pd.DataFrame(index=features.index)
    thresholds = []
    for name, column in PRESENCE_ITEMS.items():
        items[name] = features[column] > 0
    for name, column in HIGH_ITEMS.items():
        active = features.loc[features[column] > 0, column]
        for quantile in P["high_candidate_quantiles"]:
            threshold = active.quantile(quantile)
            flag = features[column] >= threshold
            if flag.mean() <= P["max_high_support"]:
                break
        items[name] = flag
        thresholds.append(
            {
                "item": name,
                "rule": f"{column} >= {threshold:g}",
                "percentile_used": quantile,
                "support_%": round(flag.mean() * 100, 2),
            }
        )
    return items[ITEM_ORDER], pd.DataFrame(thresholds)


def structural_pairs(transactions: pd.DataFrame) -> dict[tuple[str, str], float]:
    """(A, B) -> P(B | A) for pairs where B (almost) always accompanies A."""
    counts = transactions.sum()
    pairs = {}
    for a, b in itertools.permutations(transactions.columns, 2):
        confidence = (transactions[a] & transactions[b]).sum() / counts[a]
        if confidence >= P["near_structural_conf"]:
            pairs[(a, b)] = confidence
    return pairs


def generate_rules(transactions: pd.DataFrame, pairs: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    itemsets = apriori(transactions, min_support=P["min_support"], use_colnames=True, max_len=P["max_len"])
    itemsets["size"] = itemsets["itemsets"].apply(len)
    rules = association_rules(
        itemsets[["support", "itemsets"]],
        num_itemsets=len(transactions),
        metric="confidence",
        min_threshold=P["min_conf_generate"],
    )

    exact = {pair for pair, confidence in pairs.items() if confidence >= 1.0}
    full_sets = [a | c for a, c in zip(rules["antecedents"], rules["consequents"], strict=True)]
    rules["antecedent"] = rules["antecedents"].apply(lambda s: " + ".join(sorted(s)))
    rules["consequent"] = rules["consequents"].apply(lambda s: " + ".join(sorted(s)))
    rules["itemset"] = [" + ".join(sorted(s)) for s in full_sets]
    rules["itemset_size"] = [len(s) for s in full_sets]
    rules["is_structural"] = [any((a, b) in exact for a, b in itertools.permutations(s, 2)) for s in full_sets]
    rules["is_near_structural"] = [any((a, b) in pairs for a, b in itertools.permutations(s, 2)) for s in full_sets]
    rules["is_risk_rule"] = [set(s) <= set(RISK_ITEMS) for s in full_sets]
    rules["conviction"] = rules["conviction"].replace([np.inf, -np.inf], np.nan)
    rules = rules.rename(
        columns={"antecedent support": "antecedent_support", "consequent support": "consequent_support"}
    )
    rules = rules[
        ["antecedent", "consequent", "itemset", "itemset_size", "antecedent_support", "consequent_support",
         "support", "confidence", "lift", "leverage", "conviction", "is_structural", "is_near_structural", "is_risk_rule"]
    ]  # fmt: skip
    rules = rules.sort_values(
        ["lift", "support", "antecedent", "consequent"], ascending=[False, False, True, True]
    ).reset_index(drop=True)
    rules.insert(0, "rule_id", [f"R{index + 1:05d}" for index in range(len(rules))])
    return itemsets, rules


def rule_theme(itemset: str) -> str:
    categories = {ITEM_CATEGORY.get(item, "other") for item in itemset.split(" + ")}
    if categories & {"usb", "file"}:
        return "USB / files"
    if "email" in categories:
        return "Email"
    return "Login"


def rule_strength(lift: float) -> str:
    if lift >= P["strong_lift"]:
        return "Strong"
    if lift >= P["moderate_lift"]:
        return "Moderate"
    return "Weak"


def select_rules(rules: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """All rules -> filtered -> distinct -> top, recording how many survive each step."""
    filtered = rules[(rules["lift"] >= P["min_lift_filter"]) & (rules["confidence"] >= P["min_conf_filter"])]
    filtered = filtered.reset_index(drop=True)
    funnel = [
        (f"1. All rules generated (confidence >= {P['min_conf_generate']:.2f})", len(rules)),
        (f"2. Filtered (confidence >= {P['min_conf_filter']:.2f} and lift >= {P['min_lift_filter']})", len(filtered)),
    ]

    step = filtered[~filtered["is_near_structural"]]
    funnel.append(("3. Without structural / near-structural pairs", len(step)))
    step = step[step["is_risk_rule"]]
    funnel.append(("4. Risk-item rules only", len(step)))
    step = step.sort_values(["itemset", "confidence", "lift"], ascending=[True, False, False])
    step = step.drop_duplicates("itemset", keep="first")
    funnel.append(("5. One rule per itemset", len(step)))

    confidence_of = {
        (consequent, frozenset(antecedent.split(" + "))): confidence
        for antecedent, consequent, confidence in zip(
            rules["antecedent"], rules["consequent"], rules["confidence"], strict=True
        )
    }

    def is_redundant(row) -> bool:
        antecedent = row.antecedent.split(" + ")
        for size in range(1, len(antecedent)):
            for subset in itertools.combinations(antecedent, size):
                simpler = confidence_of.get((row.consequent, frozenset(subset)))
                if simpler is not None and row.confidence < simpler * (1 + P["redundancy_margin"]):
                    return True
        return False

    keep = [not is_redundant(row) for row in step.itertuples()]
    distinct = step[keep].sort_values(["lift", "support"], ascending=[False, False]).reset_index(drop=True)
    distinct["theme"] = distinct["itemset"].map(rule_theme)
    distinct["strength"] = distinct["lift"].map(rule_strength)
    funnel.append(("6. Without redundant rules = DISTINCT rules", len(distinct)))

    top = distinct.groupby("theme", sort=False).head(P["max_per_theme"])
    top = top.sort_values(["lift", "support"], ascending=[False, False]).head(P["top_n"]).reset_index(drop=True)
    funnel.append(
        (f"7. TOP {P['top_n']} strongest distinct rules (final table, max {P['max_per_theme']} per theme)", len(top))
    )

    funnel_table = pd.DataFrame(funnel, columns=["step", "n_rules"])
    funnel_table["removed_in_this_step"] = (-funnel_table["n_rules"].diff()).fillna(0).astype(int)
    return filtered, distinct, top, funnel_table


def scoring_patterns(rules: pd.DataFrame) -> pd.DataFrame:
    """Rare, strong, risk-only, non-structural itemsets used for day-level evidence."""
    patterns = rules[
        rules["is_risk_rule"]
        & ~rules["is_near_structural"]
        & (rules["support"] <= P["evidence_max_support"])
        & (rules["lift"] >= P["evidence_min_lift"])
    ]
    patterns = patterns.sort_values(["itemset", "lift", "confidence"], ascending=[True, False, False])
    patterns = patterns.drop_duplicates("itemset", keep="first")
    return patterns.sort_values(["lift", "itemset_size", "support"], ascending=[False, False, False]).reset_index(
        drop=True
    )


def day_evidence(features: pd.DataFrame, items: pd.DataFrame, patterns: pd.DataFrame) -> pd.DataFrame:
    """Match every user-day against every pattern; score = log2(best lift) / log2(max lift)."""
    n = len(features)
    pattern_count = np.zeros(n, dtype=int)
    best_lift = np.zeros(n)
    best_index = np.full(n, -1)
    for index, row in patterns.iterrows():  # strongest first, so the first match is the best
        matched = items[row["itemset"].split(" + ")].all(axis=1).to_numpy()
        pattern_count += matched
        first = matched & (best_index == -1)
        best_index[first] = index
        best_lift[first] = row["lift"]

    if len(patterns):
        score = np.where(best_lift > 0, np.log2(np.maximum(best_lift, 1.0)) / np.log2(patterns["lift"].max()), 0.0)
        top_pattern = np.where(best_index >= 0, patterns["itemset"].to_numpy()[best_index], "")
        top_rule_id = np.where(best_index >= 0, patterns["rule_id"].to_numpy()[best_index], "")
    else:
        logger.warning("No scoring patterns found; every evidence score is 0.")
        score = np.zeros(n)
        top_pattern = top_rule_id = np.full(n, "", dtype=object)

    evidence = features[config.KEYS].copy()
    evidence["assoc_active_risk_items"] = items[RISK_ITEMS].sum(axis=1).to_numpy()
    evidence["assoc_pattern_count"] = pattern_count
    evidence["assoc_max_lift"] = np.round(best_lift, 4)
    evidence["assoc_top_pattern"] = top_pattern
    evidence["assoc_top_rule_id"] = top_rule_id
    evidence["assoc_evidence_score"] = np.round(np.clip(score, 0.0, 1.0), 4)
    evidence["assoc_pattern_flag"] = (pattern_count > 0).astype(int)
    # A high share of flagged days means habit; a low share means the flagged day is unusual for the user.
    evidence["assoc_user_flag_rate"] = evidence.groupby("user")["assoc_pattern_flag"].transform("mean").round(4)
    return evidence


def mine(features: pd.DataFrame) -> MiningResult:
    items, thresholds = build_items(features)
    support = items.mean()
    too_common = support[support > P["max_item_support"]].index.tolist()
    too_rare = support[support < P["min_support"]].index.tolist()
    logger.info("Items removed as too common: %s; too rare: %s", too_common, too_rare)
    transactions = items.drop(columns=too_common + too_rare)

    pairs = structural_pairs(transactions)
    itemsets, rules = generate_rules(transactions, pairs)
    filtered, distinct, top, funnel = select_rules(rules)
    patterns = scoring_patterns(rules)
    evidence = day_evidence(features, items, patterns)

    itemsets_out = itemsets.assign(
        itemset=itemsets["itemsets"].apply(lambda s: " + ".join(sorted(s))),
        n_user_days=(itemsets["support"] * len(features)).round().astype(int),
    ).sort_values(["size", "support"], ascending=[True, False])[["itemset", "size", "support", "n_user_days"]]

    return MiningResult(items, thresholds, itemsets_out, rules, filtered, distinct, top, funnel, patterns, evidence)


def run(features: pd.DataFrame | None = None) -> MiningResult:
    features = read_features() if features is None else features
    result = mine(features)
    out = config.ASSOCIATION_DIR
    write_csv(result.frequent_itemsets.round(6), out / "frequent_itemsets.csv")
    write_csv(result.rules_all.round(6), out / "association_rules_all.csv")
    write_csv(result.rules_filtered.round(6), out / "association_rules_filtered.csv")
    write_csv(result.rules_distinct.round(6), out / "association_rules_distinct.csv")
    write_csv(result.rules_top.round(6), out / "association_rules_top.csv")
    write_csv(result.funnel, out / "association_rules_funnel.csv")
    write_csv(result.patterns.round(6), out / "scoring_patterns.csv")
    write_csv(result.high_thresholds, out / "high_item_thresholds.csv")
    write_csv(result.evidence, config.ASSOCIATION_EVIDENCE_FILE)
    return result
