from datetime import date

from pydantic import BaseModel

from app.schemas.common import Pagination, Period, RiskLevel


class Rule(BaseModel):
    rule_id: str
    antecedent: str
    consequent: str
    itemset: str
    itemset_size: int
    antecedent_support: float
    consequent_support: float
    support: float
    confidence: float
    lift: float
    leverage: float
    conviction: float | None
    is_structural: bool
    is_near_structural: bool
    is_risk_rule: bool
    theme: str
    strength: str
    is_filtered: bool
    is_distinct: bool
    is_top: bool
    is_scoring_pattern: bool


class RuleCounts(BaseModel):
    all_rules: int
    filtered_rules: int
    distinct_rules: int
    top_rules: int
    scoring_patterns: int
    frequent_itemsets: int


class EvidenceStats(BaseModel):
    user_days: int
    pattern_days: int
    pattern_rate_percent: float
    users_with_pattern: int


class FunnelStep(BaseModel):
    step: str
    rules: int
    removed: int


class ThemeCount(BaseModel):
    theme: str
    rules: int


class StrengthCount(BaseModel):
    strength: str
    rules: int


class ItemSupport(BaseModel):
    itemset: str
    support: float
    n_user_days: int


class PatternDays(BaseModel):
    rule_id: str
    itemset: str | None
    lift: float | None
    days: int
    users: int


class AssociationSummaryResponse(BaseModel):
    period: Period
    counts: RuleCounts
    evidence: EvidenceStats
    funnel: list[FunnelStep]
    top_rules: list[Rule]
    themes: list[ThemeCount]
    strengths: list[StrengthCount]
    item_support: list[ItemSupport]
    pattern_days: list[PatternDays]


class RuleListResponse(BaseModel):
    items: list[Rule]
    pagination: Pagination


class RuleEvidenceDay(BaseModel):
    user_id: str
    date: date
    risk_score: float
    risk_level: RiskLevel
    is_anomaly: bool
    pattern_count: int
    active_risk_items: int
    evidence_score: float
    user_flag_rate: float


class RuleDetailResponse(BaseModel):
    rule: Rule
    period: Period
    evidence_available: bool
    matching_days: int
    matching_users: int
    average_risk: float | None
    evidence: list[RuleEvidenceDay]
    pagination: Pagination


class Itemset(BaseModel):
    itemset: str
    size: int
    support: float
    n_user_days: int


class ItemsetListResponse(BaseModel):
    items: list[Itemset]
    pagination: Pagination
