import { useMemo } from "react";
import { useNavigate } from "react-router";
import type { Data, Layout } from "plotly.js-dist-min";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisTick, clusterColor, cursorFill, gridStroke } from "@/components/charts/chart-theme";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatCompact, formatInteger, formatPercent } from "@/lib/format";
import type { ClusteringEvaluation, ClustersResponse, ClusterSummary } from "@/types/api";

const LINE_COLOR = "#22d3ee";

export function EvaluationCard({ evaluation }: { evaluation: ClusteringEvaluation }) {
  const selected = evaluation.selected_k;
  const charts = [
    {
      key: "inertia" as const,
      title: "Elbow curve",
      caption: "Within-cluster sum of squares (inertia) by K",
      format: (value: number) => formatCompact(value),
    },
    {
      key: "silhouette" as const,
      title: "Silhouette score",
      caption: `Measured on a ${formatInteger(evaluation.silhouette_sample_size ?? 0)}-day sample`,
      format: (value: number) => value.toFixed(3),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Choosing K"
        description={`${evaluation.algorithm}. K = ${selected} was selected (silhouette ${evaluation.final_silhouette.toFixed(4)}).`}
      />
      <CardContent className="grid gap-6 md:grid-cols-2">
        {charts.map((chart) => (
          <div key={chart.key}>
            <p className="text-sm font-medium text-slate-200">{chart.title}</p>
            <p className="text-xs text-slate-500">{chart.caption}</p>
            <div className="mt-3 h-56" role="img" aria-label={`${chart.title} for K from 2 to 12`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={evaluation.scores} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={gridStroke} />
                  <XAxis dataKey="k" tick={axisTick} tickLine={false} axisLine={false} />
                  <YAxis
                    tick={axisTick}
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    domain={["auto", "auto"]}
                    tickFormatter={chart.format}
                  />
                  <ReferenceLine
                    x={selected}
                    stroke="rgb(226 232 240 / 0.5)"
                    strokeDasharray="4 4"
                    label={{ value: `K = ${selected}`, position: "insideTopRight", fill: "#94a3b8", fontSize: 10 }}
                  />
                  <Tooltip
                    cursor={{ stroke: "rgb(148 163 184 / 0.45)" }}
                    content={({ active, payload }) => {
                      const row = payload?.[0]?.payload as ClusteringEvaluation["scores"][number] | undefined;
                      if (!active || !row) return null;
                      return (
                        <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                          <p className="text-slate-400">K = {row.k}</p>
                          <p className="tabular mt-1 text-sm font-semibold text-slate-50">{chart.format(row[chart.key])}</p>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey={chart.key}
                    stroke={LINE_COLOR}
                    strokeWidth={2}
                    dot={{ r: 3, fill: LINE_COLOR, strokeWidth: 0 }}
                    activeDot={{ r: 5, stroke: "#111827", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

interface PcaCardProps {
  pca: ClustersResponse["pca"];
  selected: number | null;
}

export function PcaCard({ pca, selected }: PcaCardProps) {
  const navigate = useNavigate();
  const clusters = useMemo(() => [...new Set(pca.points.map((point) => point.cluster_id))].sort((a, b) => a - b), [pca]);

  const data = useMemo<Data[]>(
    () =>
      clusters.map((cluster) => {
        const points = pca.points.filter((point) => point.cluster_id === cluster);
        const dimmed = selected !== null && selected !== cluster;
        return {
          type: "scattergl",
          mode: "markers",
          name: `Cluster ${cluster}`,
          x: points.map((point) => point.pc1),
          y: points.map((point) => point.pc2),
          customdata: points.map((point) => point.user_id),
          text: points.map((point) => `${point.user_id} · ${point.date}${point.is_anomaly ? " · anomaly" : ""}`),
          hovertemplate: `<b>Cluster ${cluster}</b><br>%{text}<br>PC1 %{x:.2f}, PC2 %{y:.2f}<extra></extra>`,
          marker: {
            color: clusterColor(cluster),
            size: 6,
            opacity: dimmed ? 0.08 : 0.75,
            line: { width: 0 },
          },
        };
      }),
    [clusters, pca, selected],
  );

  const layout = useMemo<Partial<Layout>>(
    () => ({
      showlegend: true,
      legend: { orientation: "h", y: -0.18, font: { color: "#cbd5e1", size: 11 } },
      margin: { l: 48, r: 12, t: 8, b: 64 },
      xaxis: {
        title: { text: `PC1 (${formatPercent(pca.explained_variance[0] * 100)} of variance)` },
        gridcolor: "rgba(148,163,184,0.1)",
        zerolinecolor: "rgba(148,163,184,0.25)",
      },
      yaxis: {
        title: { text: `PC2 (${formatPercent(pca.explained_variance[1] * 100)})` },
        gridcolor: "rgba(148,163,184,0.1)",
        zerolinecolor: "rgba(148,163,184,0.25)",
      },
    }),
    [pca],
  );

  return (
    <Card>
      <CardHeader
        title="PCA projection"
        description={`Up to ${formatInteger(pca.points_per_cluster)} sampled days per cluster on the first two principal components. Click a point to open the user; click a legend entry to hide a cluster.`}
      />
      <CardContent>
        <PlotlyChart
          data={data}
          layout={layout}
          height={420}
          label="Scatter plot of user-days on the first two principal components, coloured by cluster"
          onPointClick={(userId) => {
            if (typeof userId === "string") navigate(`/users/${userId}`);
          }}
        />
      </CardContent>
    </Card>
  );
}

export function ClusterSizeCard({ clusters, selected, onSelect }: { clusters: ClusterSummary[]; selected: number | null; onSelect: (id: number) => void }) {
  const data = [...clusters].sort((a, b) => b.user_days - a.user_days);
  return (
    <Card>
      <CardHeader title="Cluster distribution" description="Share of all user-days in each cluster" />
      <CardContent>
        <div className="h-105" role="img" aria-label="Bar chart of cluster sizes">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }} barCategoryGap={6}>
              <CartesianGrid horizontal={false} stroke={gridStroke} />
              <XAxis type="number" tick={axisTick} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}%`} />
              <YAxis
                type="category"
                dataKey="cluster_id"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={72}
                tickFormatter={(value: number) => `Cluster ${value}`}
              />
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as ClusterSummary | undefined;
                  if (!active || !row) return null;
                  return (
                    <div className="glass glass-strong rounded-lg px-3 py-2 text-xs">
                      <p className="text-slate-400">Cluster {row.cluster_id}</p>
                      <p className="tabular mt-1 text-sm font-semibold text-slate-50">{formatPercent(row.share_percent)}</p>
                      <p className="tabular text-slate-500">
                        {formatInteger(row.user_days)} user-days · {formatInteger(row.users)} users
                      </p>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="share_percent"
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
                onClick={(entry) => onSelect((entry as unknown as ClusterSummary).cluster_id)}
                className="cursor-pointer"
                label={{
                  position: "right",
                  fill: "#cbd5e1",
                  fontSize: 11,
                  formatter: (value: unknown) => formatPercent(Number(value)),
                }}
              >
                {data.map((row) => (
                  <Cell
                    key={row.cluster_id}
                    fill={clusterColor(row.cluster_id)}
                    fillOpacity={selected === null || selected === row.cluster_id ? 1 : 0.3}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

export function FeatureHeatmapCard({ data, onSelect }: { data: ClustersResponse; onSelect: (id: number) => void }) {
  const traces = useMemo<Data[]>(() => {
    const labels = data.features.map((feature) => feature.label);
    const rows = data.profiles.map((profile) => `Cluster ${profile.cluster_id}`);
    return [
      {
        type: "heatmap",
        x: labels,
        y: rows,
        z: data.profiles.map((profile) => profile.z_scores),
        customdata: data.profiles.map((profile) => profile.means.map(() => profile.cluster_id)),
        text: data.profiles.map((profile) => profile.means.map((mean) => formatCompact(mean))),
        texttemplate: "%{z:.1f}",
        textfont: { size: 10, color: "#e2e8f0" },
        hovertemplate: "<b>%{y}</b><br>%{x}<br>Average %{text} per day<br>z-score %{z:.2f}<extra></extra>",
        zmid: 0,
        colorscale: [
          [0, "#1757ac"],
          [0.5, "#334155"],
          [1, "#e76624"],
        ],
        colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: "#94a3b8" }, title: { text: "z", side: "top" } },
        xgap: 2,
        ygap: 2,
      },
    ];
  }, [data]);

  const layout = useMemo<Partial<Layout>>(
    () => ({
      margin: { l: 72, r: 8, t: 8, b: 120 },
      xaxis: { tickangle: -40, showgrid: false, zeroline: false },
      yaxis: { autorange: "reversed", showgrid: false, zeroline: false },
    }),
    [],
  );

  return (
    <Card>
      <CardHeader
        title="Feature heatmap"
        description="Average feature value per cluster, standardised across clusters (as in the clustering notebook). Orange is above the average of the clusters, blue is below. Click a cell to open that cluster."
      />
      <CardContent>
        <PlotlyChart
          data={traces}
          layout={layout}
          height={440}
          label="Heatmap of standardised feature averages for each cluster"
          onPointClick={(cluster) => {
            if (typeof cluster === "number") onSelect(cluster);
          }}
        />
      </CardContent>
    </Card>
  );
}
