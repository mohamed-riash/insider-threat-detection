import { useMemo } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { ArrowRight, CalendarCheck, Filter, GitBranch, Layers, ListTree, Users } from "lucide-react";
import { useAssociationSummary, useItemsets, useRules } from "@/api/queries";
import { DataTable, tableFeatureSet, type SortState } from "@/components/data-table";
import { ExportButton } from "@/components/export-button";
import { FilterBar, NumberField, SearchField, SelectField, SwitchField, ToggleChips } from "@/components/filters";
import { KpiCard, KpiGrid } from "@/components/kpi-card";
import { Page, QueryContent } from "@/components/page-shell";
import { Pagination } from "@/components/pagination";
import { PeriodToolbar } from "@/components/period-toolbar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { useUrlParams } from "@/hooks/use-url-params";
import { formatInteger, formatPercent } from "@/lib/format";
import type { AssociationSummaryResponse, Itemset, Rule, RuleListParams, RuleSet, RuleSort, RuleStrength, RuleTheme } from "@/types/api";
import { LiftComparisonCard, SupportConfidenceCard } from "./rule-charts";
import { RuleDialog } from "./rule-dialog";
import { StrengthBadge, ThemeBadge } from "./rule-badges";

const RULE_SETS: { value: RuleSet; label: string }[] = [
  { value: "all", label: "All rules" },
  { value: "filtered", label: "Filtered (conf ≥ 0.5, lift ≥ 1.2)" },
  { value: "distinct", label: "Distinct" },
  { value: "top", label: "Top 4" },
  { value: "scoring", label: "Scoring patterns" },
];
const THEMES: RuleTheme[] = ["USB / files", "Email", "Login"];
const STRENGTHS: RuleStrength[] = ["Strong", "Moderate", "Weak"];
const RULE_SORTS: RuleSort[] = ["lift", "support", "confidence", "leverage", "itemset_size"];
const PAGE_SIZE = 15;

const ruleColumn = createColumnHelper<typeof tableFeatureSet, Rule>();
const itemsetColumn = createColumnHelper<typeof tableFeatureSet, Itemset>();

export function AssociationPage() {
  const { range } = useDateRange();
  const summary = useAssociationSummary(range);
  const url = useUrlParams();
  const selectedRule = url.getString("rule") ?? null;

  return (
    <Page>
      <PeriodToolbar
        period={summary.data?.period}
        fetching={summary.isFetching}
        onRefresh={() => void summary.refetch()}
        note="Rules were mined once with Apriori over every user-day. The date range only affects how many days matched each pattern."
      />
      <QueryContent {...summary}>
        {(data) => (
          <>
            <KpiGrid label="Association indicators" columns={6}>
              <KpiCard label="Total rules" value={formatInteger(data.counts.all_rules)} icon={GitBranch} hint="Confidence ≥ 0.30" />
              <KpiCard label="Filtered rules" value={formatInteger(data.counts.filtered_rules)} icon={Filter} hint="Confidence ≥ 0.5, lift ≥ 1.2" />
              <KpiCard label="Distinct rules" value={formatInteger(data.counts.distinct_rules)} icon={ListTree} hint="Non-structural, non-redundant" />
              <KpiCard label="Frequent itemsets" value={formatInteger(data.counts.frequent_itemsets)} icon={Layers} hint="Support ≥ 0.5%" />
              <KpiCard
                label="Pattern days"
                value={formatInteger(data.evidence.pattern_days)}
                icon={CalendarCheck}
                hint={`${formatPercent(data.evidence.pattern_rate_percent)} of user-days in period`}
              />
              <KpiCard
                label="Users with patterns"
                value={formatInteger(data.evidence.users_with_pattern)}
                icon={Users}
                hint="At least one matching day"
              />
            </KpiGrid>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="min-w-0 xl:col-span-2">
                <TopRulesCard rules={data.top_rules} onOpen={(id) => url.update({ rule: id }, { resetPage: false })} />
              </div>
              <FunnelCard funnel={data.funnel} />
            </div>

            <PatternDaysCard rows={data.pattern_days} onOpen={(id) => url.update({ rule: id }, { resetPage: false })} />
          </>
        )}
      </QueryContent>

      <RuleExplorer onOpen={(id) => url.update({ rule: id, rule_page: undefined }, { resetPage: false })} />
      <ItemsetsCard />
      <RuleDialog ruleId={selectedRule} onClose={() => url.update({ rule: undefined, rule_page: undefined }, { resetPage: false })} />
    </Page>
  );
}

function TopRulesCard({ rules, onOpen }: { rules: Rule[]; onOpen: (id: string) => void }) {
  return (
    <Card>
      <CardHeader title="Top rules" description="The strongest distinct rules selected by the association notebook" />
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {rules.map((rule) => (
          <button
            key={rule.rule_id}
            type="button"
            onClick={() => onOpen(rule.rule_id)}
            className="flex flex-col gap-3 rounded-xl border border-slate-500/15 bg-slate-900/40 p-4 text-left transition-colors hover:border-slate-400/30"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-500">{rule.rule_id}</span>
              <span className="flex gap-1.5">
                <ThemeBadge theme={rule.theme} />
                <StrengthBadge strength={rule.strength} />
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-1.5 font-mono text-[13px] text-slate-100">
              {rule.antecedent}
              <ArrowRight className="size-3.5 text-accent" aria-label="implies" />
              {rule.consequent}
            </p>
            <dl className="tabular grid grid-cols-3 gap-2 text-xs">
              <Metric label="Support" value={formatPercent(rule.support * 100, 2)} />
              <Metric label="Confidence" value={formatPercent(rule.confidence * 100)} />
              <Metric label="Lift" value={rule.lift.toFixed(1)} />
            </dl>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-100">{value}</dd>
    </div>
  );
}

function FunnelCard({ funnel }: { funnel: AssociationSummaryResponse["funnel"] }) {
  const max = funnel[0]?.rules ?? 1;
  return (
    <Card>
      <CardHeader title="From all rules to the top table" description="How many rules survive each selection step" />
      <CardContent>
        <ol className="space-y-3">
          {funnel.map((step) => (
            <li key={step.step}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-slate-300">{step.step.replace(/^\d+\.\s*/, "")}</span>
                <span className="tabular shrink-0 font-semibold text-slate-100">{formatInteger(step.rules)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700/40">
                <div className="h-full rounded-full bg-accent/80" style={{ width: `${Math.max((step.rules / max) * 100, 0.8)}%` }} />
              </div>
              {step.removed > 0 && <p className="tabular mt-0.5 text-[11px] text-slate-500">−{formatInteger(step.removed)} removed</p>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function PatternDaysCard({ rows, onOpen }: { rows: AssociationSummaryResponse["pattern_days"]; onOpen: (id: string) => void }) {
  const max = Math.max(...rows.map((row) => row.days), 1);
  return (
    <Card>
      <CardHeader
        title="Matching user-day evidence"
        description="Scoring patterns and how many user-days in the period they were the strongest match for. Click one to see the days."
      />
      <CardContent className="px-0 pb-2">
        {rows.length === 0 ? (
          <p className="px-5 text-sm text-slate-400">No pattern matched any day in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-sm">
              <thead>
                <tr className="border-b border-slate-500/10 text-xs text-slate-400">
                  <th scope="col" className="py-2.5 pr-3 pl-5 text-left font-medium">Pattern</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Lift</th>
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">Matching days</th>
                  <th scope="col" className="py-2.5 pr-5 pl-3 text-right font-medium">Users</th>
                </tr>
              </thead>
              <tbody className="tabular divide-y divide-slate-500/10">
                {rows.map((row) => (
                  <tr key={row.rule_id} onClick={() => onOpen(row.rule_id)} className="cursor-pointer hover:bg-slate-700/20">
                    <td className="py-2.5 pr-3 pl-5">
                      <button type="button" className="text-left font-mono text-[13px] text-slate-100 hover:text-cyan-300">
                        {row.itemset ?? row.rule_id}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{row.lift?.toFixed(1) ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-700/40">
                          <span className="block h-full rounded-full bg-accent/80" style={{ width: `${(row.days / max) * 100}%` }} />
                        </span>
                        <span className="text-slate-100">{formatInteger(row.days)}</span>
                      </span>
                    </td>
                    <td className="py-2.5 pr-5 pl-3 text-right text-slate-300">{formatInteger(row.users)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function useRuleFilters() {
  const url = useUrlParams();
  const filters: Omit<RuleListParams, "page" | "page_size" | "sort_by" | "sort_dir"> = {
    rule_set: url.getChoice("rule_set", RULE_SETS.map((option) => option.value), "filtered"),
    min_support: url.getNumber("min_support"),
    min_confidence: url.getNumber("min_confidence"),
    min_lift: url.getNumber("min_lift"),
    theme: url.getList("theme", THEMES),
    strength: url.getList("strength", STRENGTHS),
    search: url.getString("item"),
    // Structural rules only restate how the items were derived, so they are hidden unless asked for.
    exclude_structural: url.params.get("structural") !== "show",
  };
  return { url, filters };
}

function RuleExplorer({ onOpen }: { onOpen: (id: string) => void }) {
  const { url, filters } = useRuleFilters();
  const sort: SortState & { by: RuleSort } = {
    by: url.getChoice("sort_by", RULE_SORTS, "lift"),
    dir: url.getChoice("sort_dir", ["asc", "desc"], "desc"),
  };
  const page = url.getPage();
  const query = useRules({ ...filters, page, page_size: PAGE_SIZE, sort_by: sort.by, sort_dir: sort.dir });
  const chartQuery = useRules({ ...filters, page: 1, page_size: 2000, sort_by: "lift", sort_dir: "desc" });

  const columns = useMemo(
    () => [
      ruleColumn.accessor("rule_id", {
        header: "Rule",
        cell: (info) => <span className="font-mono text-xs text-slate-500">{info.getValue()}</span>,
      }),
      ruleColumn.display({
        id: "rule",
        header: "Antecedent → consequent",
        meta: { className: "whitespace-normal" },
        cell: (info) => (
          <span className="flex flex-wrap items-center gap-1 font-mono text-xs text-slate-100">
            {info.row.original.antecedent}
            <ArrowRight className="size-3 text-accent" aria-label="implies" />
            {info.row.original.consequent}
          </span>
        ),
      }),
      ruleColumn.accessor("support", {
        header: "Support",
        meta: { sortKey: "support", align: "right" },
        cell: (info) => formatPercent(info.getValue() * 100, 2),
      }),
      ruleColumn.accessor("confidence", {
        header: "Confidence",
        meta: { sortKey: "confidence", align: "right" },
        cell: (info) => formatPercent(info.getValue() * 100),
      }),
      ruleColumn.accessor("lift", {
        header: "Lift",
        meta: { sortKey: "lift", align: "right" },
        cell: (info) => <span className="font-semibold text-slate-100">{info.getValue().toFixed(2)}</span>,
      }),
      ruleColumn.accessor("theme", { header: "Theme", cell: (info) => <ThemeBadge theme={info.getValue()} /> }),
      ruleColumn.accessor("strength", { header: "Strength", cell: (info) => <StrengthBadge strength={info.getValue()} /> }),
      ruleColumn.accessor("is_near_structural", {
        header: "Structural",
        cell: (info) =>
          info.getValue() ? (
            <span title="The items describe the same event twice, so the rule restates how the data was built" className="text-xs text-slate-500">
              Yes
            </span>
          ) : (
            <span className="text-xs text-slate-400">No</span>
          ),
      }),
    ],
    [],
  );

  return (
    <section aria-label="Rule explorer" className="flex flex-col gap-6">
      <Card className="pb-0">
        <CardHeader
          title="Rule explorer"
          description="Filters apply to the two charts and the table below"
          action={
            <ExportButton
              dataset="rules"
              params={{
                rule_set: filters.rule_set,
                min_support: filters.min_support,
                min_confidence: filters.min_confidence,
                min_lift: filters.min_lift,
                theme: filters.theme,
                strength: filters.strength,
                search: filters.search,
                exclude_structural: filters.exclude_structural,
              }}
            />
          }
        />
        <FilterBar className="mt-4 border-b-0">
          <SelectField<RuleSet>
            label="Set"
            value={filters.rule_set}
            onChange={(value) => url.update({ rule_set: value || undefined })}
            options={RULE_SETS}
          />
          <NumberField label="Min support" value={filters.min_support} onChange={(value) => url.update({ min_support: value })} min={0} max={1} step={0.001} placeholder="0" />
          <NumberField label="Min confidence" value={filters.min_confidence} onChange={(value) => url.update({ min_confidence: value })} min={0} max={1} step={0.05} placeholder="0" />
          <NumberField label="Min lift" value={filters.min_lift} onChange={(value) => url.update({ min_lift: value })} min={0} step={0.5} placeholder="0" />
          <SearchField
            value={filters.search}
            onChange={(value) => url.update({ item: value })}
            placeholder="Item, e.g. USB"
            label="Filter rules by item"
            className="w-44"
            uppercase
          />
          <ToggleChips<RuleTheme>
            label="Theme"
            options={THEMES.map((theme) => ({ value: theme, label: theme }))}
            selected={filters.theme ?? []}
            onChange={(selected) => url.update({ theme: selected })}
          />
          <ToggleChips<RuleStrength>
            label="Strength"
            options={STRENGTHS.map((strength) => ({ value: strength, label: strength }))}
            selected={filters.strength ?? []}
            onChange={(selected) => url.update({ strength: selected })}
          />
          <SwitchField
            label="Hide structural rules"
            checked={Boolean(filters.exclude_structural)}
            onChange={(checked) => url.update({ structural: checked ? undefined : "show" })}
          />
        </FilterBar>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>*]:min-w-0">
        <SupportConfidenceCard rules={chartQuery.data?.items} loading={chartQuery.isPending} onOpen={onOpen} />
        <LiftComparisonCard rules={chartQuery.data?.items} loading={chartQuery.isPending} onOpen={onOpen} />
      </div>

      <Card>
        <CardHeader
          title="Rules"
          description={query.data ? `${formatInteger(query.data.pagination.total)} rules match. Click a rule for details and evidence.` : "Loading rules…"}
        />
        <div className="mt-4 border-t border-slate-500/10" />
        <DataTable
          caption="Association rules"
          columns={columns}
          data={query.data?.items}
          getRowId={(row) => row.rule_id}
          sort={sort}
          onSortChange={(key) => {
            const by = key as RuleSort;
            url.update({ sort_by: by, sort_dir: sort.by === by && sort.dir === "desc" ? "asc" : "desc" });
          }}
          loading={query.isPending}
          stale={query.isPlaceholderData}
          minWidth={960}
          onRowClick={(row) => onOpen(row.rule_id)}
          emptyTitle="No rules match these thresholds"
          emptyDescription="Lower the minimum support, confidence or lift, or switch to All rules."
        />
        <Pagination pagination={query.data?.pagination} onPageChange={(next) => url.update({ page: next }, { resetPage: false })} label="rules" />
      </Card>
    </section>
  );
}

function ItemsetsCard() {
  const url = useUrlParams();
  const size = url.getChoice<"" | "1" | "2" | "3" | "4">("itemset_size", ["1", "2", "3", "4"], "");
  const search = url.getString("itemset_q");
  const page = url.getPage("itemset_page");
  const query = useItemsets({ page, page_size: 10, size: size ? Number(size) : undefined, search });

  const columns = useMemo(
    () => [
      itemsetColumn.accessor("itemset", {
        header: "Itemset",
        meta: { className: "whitespace-normal" },
        cell: (info) => <span className="font-mono text-xs text-slate-100">{info.getValue()}</span>,
      }),
      itemsetColumn.accessor("size", { header: "Items", meta: { align: "right" }, cell: (info) => info.getValue() }),
      itemsetColumn.accessor("support", {
        header: "Support",
        meta: { align: "right" },
        cell: (info) => (
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-700/40">
              <span className="block h-full rounded-full bg-accent/80" style={{ width: `${info.getValue() * 100}%` }} />
            </span>
            {formatPercent(info.getValue() * 100, 2)}
          </span>
        ),
      }),
      itemsetColumn.accessor("n_user_days", {
        header: "User-days",
        meta: { align: "right" },
        cell: (info) => formatInteger(info.getValue()),
      }),
    ],
    [],
  );

  return (
    <Card>
      <CardHeader title="Frequent itemsets" description="Behaviour combinations present on at least 0.5% of user-days, most common first" />
      <FilterBar className="mt-4">
        <SelectField<"1" | "2" | "3" | "4">
          label="Size"
          value={size}
          onChange={(value) => url.update({ itemset_size: value }, { pageKey: "itemset_page" })}
          placeholder="Any"
          options={["1", "2", "3", "4"].map((value) => ({ value: value as "1" | "2" | "3" | "4", label: `${value} item${value === "1" ? "" : "s"}` }))}
        />
        <SearchField
          value={search}
          onChange={(value) => url.update({ itemset_q: value }, { pageKey: "itemset_page" })}
          placeholder="Item, e.g. EMAIL"
          label="Filter itemsets by item"
          className="w-44"
          uppercase
        />
      </FilterBar>
      <DataTable
        caption="Frequent itemsets"
        columns={columns}
        data={query.data?.items}
        getRowId={(row) => row.itemset}
        loading={query.isPending}
        stale={query.isPlaceholderData}
        minWidth={620}
        skeletonRows={10}
        emptyTitle="No itemsets match"
      />
      <Pagination
        pagination={query.data?.pagination}
        onPageChange={(next) => url.update({ itemset_page: next }, { resetPage: false })}
        label="itemsets"
      />
    </Card>
  );
}

