import { useEffect, useRef, useState } from "react";
import type { Config, Data, Layout, PlotlyHTMLElement } from "plotly.js-cartesian-dist-min";
import { Skeleton } from "@/components/ui/skeleton";

type PlotlyModule = typeof import("plotly.js-cartesian-dist-min");

let plotlyPromise: Promise<PlotlyModule> | null = null;

// Plotly is large, so only the cartesian build (scatter, heatmap) is used, and only the pages that draw with it fetch it.
function loadPlotly() {
  plotlyPromise ??= import("plotly.js-cartesian-dist-min").then(
    (module) => ((module as unknown as { default?: PlotlyModule }).default ?? module) as PlotlyModule,
  );
  return plotlyPromise;
}

export const plotlyBaseLayout: Partial<Layout> = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { family: "Geist Variable, ui-sans-serif, system-ui, sans-serif", color: "#958e80", size: 11 },
  margin: { l: 48, r: 12, t: 8, b: 40 },
  hoverlabel: {
    bgcolor: "#0c0b0a",
    bordercolor: "rgba(235,230,219,0.25)",
    font: { family: "Geist Variable, ui-sans-serif, system-ui, sans-serif", color: "#ebe6db", size: 12 },
  },
  xaxis: { gridcolor: "rgba(235,230,219,0.1)", zerolinecolor: "rgba(235,230,219,0.25)", linecolor: "rgba(0,0,0,0)" },
  yaxis: { gridcolor: "rgba(235,230,219,0.1)", zerolinecolor: "rgba(235,230,219,0.25)", linecolor: "rgba(0,0,0,0)" },
};

const baseConfig: Partial<Config> = {
  displaylogo: false,
  responsive: true,
  modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d", "toggleSpikelines"],
};

interface PlotlyChartProps {
  data: Data[];
  layout?: Partial<Layout>;
  config?: Partial<Config>;
  height: number;
  label: string;
  onPointClick?: (customData: unknown) => void;
}

export function PlotlyChart({ data, layout, config, height, label, onPointClick }: PlotlyChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const clickRef = useRef(onPointClick);
  useEffect(() => {
    clickRef.current = onPointClick;
  }, [onPointClick]);

  useEffect(() => {
    let cancelled = false;
    const element = ref.current;
    if (!element) return;

    loadPlotly()
      .then((Plotly) => {
        if (cancelled) return;
        return Plotly.react(
          element,
          data,
          { ...plotlyBaseLayout, ...layout, height, autosize: true },
          { ...baseConfig, ...config },
        ).then((plot: PlotlyHTMLElement) => {
          if (cancelled) return;
          plot.removeAllListeners?.("plotly_click");
          plot.on("plotly_click", (event) => {
            const point = event.points[0];
            if (point && clickRef.current) clickRef.current(point.customdata);
          });
          setReady(true);
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [data, layout, config, height]);

  useEffect(() => {
    const element = ref.current;
    return () => {
      if (element && plotlyPromise) void plotlyPromise.then((Plotly) => Plotly.purge(element));
    };
  }, []);

  return (
    <div className="relative" style={{ height }} role="img" aria-label={label}>
      {!ready && !failed && <Skeleton className="absolute inset-0" />}
      {failed && <p className="absolute inset-0 grid place-items-center text-sm text-ink-400">The chart library failed to load.</p>}
      <div ref={ref} className="h-full w-full" />
    </div>
  );
}
