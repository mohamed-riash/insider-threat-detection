/* oxlint-disable react/jsx-key -- table cells are passed as arrays; SimpleTable wraps each one in a keyed <td>. */
import type { ReactNode } from "react";
import { Printer } from "lucide-react";
import { useReportSummary } from "@/api/queries";
import { ExportButton } from "@/components/export-button";
import { Page, QueryContent } from "@/components/page-shell";
import { PeriodToolbar } from "@/components/period-toolbar";
import { RiskBadge } from "@/components/risk-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDateRange } from "@/hooks/use-date-range";
import { formatDay, formatInteger, formatPercent, formatScore } from "@/lib/format";
import type { ExportDataset, ReportSummaryResponse } from "@/types/api";

const EXPORTS: { dataset: ExportDataset; title: string; description: string; usesPeriod: boolean }[] = [
  { dataset: "users", title: "User risk report", description: "Every user's score, level and day counts", usesPeriod: false },
  { dataset: "daily", title: "Daily risk assessment", description: "One row per user-day with all score components", usesPeriod: true },
  { dataset: "anomalies", title: "Anomaly report", description: "Every anomaly day with its risk context", usesPeriod: true },
  { dataset: "clusters", title: "Cluster report", description: "Size, risk and anomaly rate per cluster", usesPeriod: false },
  { dataset: "rules", title: "Association rules", description: "Filtered rules with all metrics", usesPeriod: false },
];

const WEIGHT_LABELS: Record<string, string> = {
  anomaly_severity: "Anomaly severity",
  behavioral_deviation: "Behavioural deviation",
  association_evidence: "Association evidence",
  average_daily_risk: "Average daily risk",
  p90_daily_risk: "90th percentile daily risk",
  high_critical_day_frequency: "Share of High/Critical days",
};

export function ReportsPage() {
  const { range } = useDateRange();
  const report = useReportSummary(range);

  return (
    <Page>
      <div className="print:hidden">
        <PeriodToolbar
          period={report.data?.period}
          fetching={report.isFetching}
          onRefresh={() => void report.refetch()}
          actions={
            <Button size="sm" onClick={() => window.print()} disabled={!report.data}>
              <Printer aria-hidden />
              Export PDF
            </Button>
          }
          note="Export PDF opens the print dialog; choose “Save as PDF”. The report reflects the selected date range."
        />
      </div>

      <Card className="print:hidden">
        <CardHeader title="CSV exports" description="Downloads use the selected date range where it applies" />
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {EXPORTS.map((item) => (
            <div key={item.dataset} className="flex flex-col justify-between gap-3 rounded-xl border border-ink-500/15 bg-ink-900/40 p-4">
              <div>
                <p className="text-sm font-medium text-ink-100">{item.title}</p>
                <p className="mt-0.5 text-xs text-ink-500">{item.description}</p>
                {!item.usesPeriod && <p className="mt-1 text-[11px] text-ink-600">Not filtered by date</p>}
              </div>
              <ExportButton dataset={item.dataset} params={item.usesPeriod ? { ...range } : {}} label="Download" />
            </div>
          ))}
        </CardContent>
      </Card>

      <QueryContent {...report}>{(data) => <Report data={data} />}</QueryContent>
    </Page>
  );
}

function Report({ data }: { data: ReportSummaryResponse }) {
  const { risk, anomalies, association } = data;
  const flaggedDays = risk.kpis.high_risk_days + risk.kpis.critical_risk_days;

  return (
    <article className="report flex flex-col gap-6">
      <header className="panel p-6">
        <p className="kicker text-accent">Insider Threat Desk · Brief</p>
        <h2 className="mt-2 font-display text-[44px] leading-none text-ink-50">Risk assessment report</h2>
        <dl className="tabular mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
          <Meta label="Reporting period" value={`${formatDay(data.period.start_date)} – ${formatDay(data.period.end_date)}`} />
          <Meta label="Dataset" value={`${formatDay(data.period.dataset_start_date)} – ${formatDay(data.period.dataset_end_date)}`} />
          <Meta label="Generated" value={new Date(data.generated_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} />
        </dl>
      </header>

      <Section title="Summary">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Figure label="Assessed users" value={formatInteger(risk.kpis.assessed_users)} />
          <Figure label="Critical users" value={formatInteger(risk.kpis.critical_risk_users)} />
          <Figure label="High risk users" value={formatInteger(risk.kpis.high_risk_users)} />
          <Figure label="High/critical user-days" value={formatInteger(flaggedDays)} />
          <Figure label="Anomaly days" value={formatInteger(anomalies.kpis.anomaly_days)} caption={formatPercent(anomalies.kpis.anomaly_rate_percent, 2)} />
          <Figure label="Pattern days" value={formatInteger(association.evidence.pattern_days)} caption={formatPercent(association.evidence.pattern_rate_percent)} />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-ink-300">
          {formatInteger(risk.kpis.critical_risk_users + risk.kpis.high_risk_users)} of {formatInteger(risk.kpis.assessed_users)} users are
          currently assessed as High or Critical. In this period, {formatInteger(risk.kpis.users_with_flagged_days)} users had at least one
          High or Critical day, and {formatInteger(anomalies.kpis.anomalies_not_high_risk)} of the{" "}
          {formatInteger(anomalies.kpis.anomaly_days)} anomaly days stayed below High risk.
        </p>
      </Section>

      <Section title="Risk summary">
        <div className="grid gap-6 md:grid-cols-2">
          <LevelTable title="Users by peak-day level (period)" rows={risk.user_distribution} unit="Users" />
          <LevelTable title="User-days by level (period)" rows={risk.day_distribution} unit="User-days" />
        </div>
      </Section>

      <Section title="User risk report" description="Highest user scores (peak daily score over the whole dataset)">
        <SimpleTable
          headers={["User", "Score", "Level", "Peak day", "Anomaly days", "High days", "Critical days", "Cluster", "Last assessment"]}
          align={["left", "right", "left", "left", "right", "right", "right", "right", "right"]}
          rows={data.top_users.map((user) => [
            <span className="font-mono">{user.user_id}</span>,
            formatScore(user.risk_score),
            <RiskBadge level={user.risk_level} />,
            formatDay(user.peak_date),
            formatInteger(user.anomaly_days),
            formatInteger(user.high_risk_days),
            formatInteger(user.critical_risk_days),
            user.cluster_id,
            formatDay(user.last_assessment),
          ])}
        />
      </Section>

      <Section title="Highest-risk days" description="High and Critical user-days in the period, highest score first">
        {data.top_days.length === 0 ? (
          <p className="text-sm text-ink-400">No High or Critical days in this period.</p>
        ) : (
          <SimpleTable
            headers={["User", "Date", "Score", "Level", "Anomaly", "Cluster", "Strongest pattern"]}
            align={["left", "left", "right", "left", "left", "right", "left"]}
            rows={data.top_days.map((day) => [
              <span className="font-mono">{day.user_id}</span>,
              formatDay(day.date),
              formatScore(day.risk_score),
              <RiskBadge level={day.risk_level} />,
              day.is_anomaly ? "Yes" : "No",
              day.cluster_id,
              <span className="font-mono text-xs whitespace-normal">{day.top_pattern ?? "—"}</span>,
            ])}
          />
        )}
      </Section>

      <Section title="Anomaly report" description="Isolation Forest results in the period">
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Figure label="User-days" value={formatInteger(anomalies.kpis.total_user_days)} />
          <Figure label="Anomaly days" value={formatInteger(anomalies.kpis.anomaly_days)} />
          <Figure label="Anomaly rate" value={formatPercent(anomalies.kpis.anomaly_rate_percent, 2)} />
          <Figure label="Users affected" value={formatInteger(anomalies.kpis.users_with_anomalies)} />
        </div>
        <SimpleTable
          headers={["User", "Anomaly days", "Observed days", "Share", "Lowest score", "User level"]}
          align={["left", "right", "right", "right", "right", "left"]}
          rows={anomalies.top_users.map((user) => [
            <span className="font-mono">{user.user_id}</span>,
            formatInteger(user.anomaly_days),
            formatInteger(user.observed_days),
            formatPercent(user.anomaly_rate_percent),
            user.lowest_score.toFixed(3),
            <RiskBadge level={user.risk_level} />,
          ])}
        />
      </Section>

      <Section
        title="Cluster report"
        description={
          data.clustering_evaluation
            ? `K-Means with K = ${data.clustering_evaluation.selected_k}, silhouette ${data.clustering_evaluation.final_silhouette.toFixed(3)}. Covers the full dataset.`
            : "Covers the full dataset."
        }
      >
        <SimpleTable
          headers={["Cluster", "User-days", "Users", "Share", "Avg risk", "Anomaly rate", "Profile"]}
          align={["left", "right", "right", "right", "right", "right", "left"]}
          rows={data.clusters.map((cluster) => [
            `Cluster ${cluster.cluster_id}`,
            formatInteger(cluster.user_days),
            formatInteger(cluster.users),
            formatPercent(cluster.share_percent),
            formatScore(cluster.average_risk),
            formatPercent(cluster.anomaly_rate_percent),
            <span className="text-xs whitespace-normal text-ink-400">{cluster.description}</span>,
          ])}
        />
      </Section>

      <Section
        title="Association rules report"
        description={`${formatInteger(association.counts.all_rules)} rules mined, ${formatInteger(association.counts.filtered_rules)} filtered, ${formatInteger(association.counts.distinct_rules)} distinct, ${formatInteger(association.counts.scoring_patterns)} used as scoring patterns.`}
      >
        <SimpleTable
          headers={["Rule", "Antecedent → consequent", "Support", "Confidence", "Lift", "Theme", "Strength"]}
          align={["left", "left", "right", "right", "right", "left", "left"]}
          rows={association.top_rules.map((rule) => [
            <span className="font-mono text-xs">{rule.rule_id}</span>,
            <span className="font-mono text-xs whitespace-normal">
              {rule.antecedent} → {rule.consequent}
            </span>,
            formatPercent(rule.support * 100, 2),
            formatPercent(rule.confidence * 100),
            rule.lift.toFixed(2),
            rule.theme,
            rule.strength,
          ])}
        />
      </Section>

      <Section title="Methodology">
        <div className="grid gap-6 text-sm md:grid-cols-3">
          <WeightList title="Daily risk score" weights={data.methodology.daily_score_weights} />
          <div>
            <p className="font-medium text-ink-200">User risk score</p>
            <p className="mt-2 text-ink-300">The user's {data.methodology.user_score}.</p>
          </div>
          <div>
            <p className="font-medium text-ink-200">Risk levels</p>
            <ul className="tabular mt-2 space-y-1 text-ink-300">
              {Object.entries(data.methodology.risk_level_thresholds).map(([level, [low, high]]) => (
                <li key={level} className="flex justify-between gap-4">
                  <span>{level}</span>
                  <span className="text-ink-400">
                    {low} – {high}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-500">
              Recent window: {data.methodology.recent_window_days} days ({formatDay(data.methodology.recent_window_start)} –{" "}
              {formatDay(data.methodology.recent_window_end)})
            </p>
          </div>
        </div>
        <ul className="mt-5 list-disc space-y-1 pl-5 text-xs text-ink-400">
          {data.methodology.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </Section>
    </article>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="report-section">
      <CardHeader title={title} description={description} />
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-ink-200">{value}</dd>
    </div>
  );
}

function Figure({ label, value, caption }: { label: string; value: string; caption?: string }) {
  return (
    <div className="rounded-xl border border-ink-500/15 bg-ink-900/40 px-4 py-3">
      <p className="kicker text-ink-500">{label}</p>
      <p className="tabular mt-2 font-display text-[32px] leading-none text-ink-50">{value}</p>
      {caption && <p className="tabular text-xs text-ink-500">{caption}</p>}
    </div>
  );
}

function LevelTable({ title, rows, unit }: { title: string; rows: ReportSummaryResponse["risk"]["user_distribution"]; unit: string }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-ink-200">{title}</p>
      <SimpleTable
        headers={["Level", unit, "Share"]}
        align={["left", "right", "right"]}
        rows={rows.map((row) => [<RiskBadge level={row.risk_level} />, formatInteger(row.count), formatPercent(row.percentage)])}
      />
    </div>
  );
}

function WeightList({ title, weights }: { title: string; weights: Record<string, number> }) {
  return (
    <div>
      <p className="font-medium text-ink-200">{title}</p>
      <ul className="tabular mt-2 space-y-1 text-ink-300">
        {Object.entries(weights).map(([key, weight]) => (
          <li key={key} className="flex justify-between gap-4">
            <span>{WEIGHT_LABELS[key] ?? key}</span>
            <span className="text-ink-400">{Math.round(weight * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SimpleTable({ headers, rows, align }: { headers: string[]; rows: ReactNode[][]; align: ("left" | "right")[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink-500/15 text-xs text-ink-400">
            {headers.map((header, index) => (
              <th key={header} scope="col" className={`px-2 py-2 font-medium whitespace-nowrap ${align[index] === "right" ? "text-right" : "text-left"}`}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular divide-y divide-ink-500/10">
          {rows.map((cells, rowIndex) => (
            <tr key={rowIndex}>
              {cells.map((cell, index) => (
                <td key={index} className={`px-2 py-1.5 whitespace-nowrap text-ink-300 ${align[index] === "right" ? "text-right" : "text-left"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
