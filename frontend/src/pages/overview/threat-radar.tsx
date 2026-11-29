import { memo, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { withSharedParams } from "@/components/layout/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInteger, formatScore } from "@/lib/format";
import { RISK_LEVELS, riskStyles } from "@/lib/risk";
import type { RadarUser, RiskLevel } from "@/types/api";

const SIZE = 440;
const CENTER = SIZE / 2;
const RADIUS = 196;
const RINGS = [
  { score: 75, label: "Critical" },
  { score: 50, label: "High" },
  { score: 25, label: "Moderate" },
];

// Stable pseudo-random offset per user so dots never jump between renders.
function hash(id: string) {
  let value = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    value ^= id.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967295;
}

const radiusFor = (score: number) => RADIUS * (1 - Math.min(Math.max(score, 0), 100) / 100);

interface Placed extends RadarUser {
  x: number;
  y: number;
  r: number;
}

/**
 * Every user on one dial. Distance from the centre is safety: the closer a dot sits,
 * the higher the user's score. Each slice is a behavioural cluster.
 */
export function ThreatRadar({ users }: { users: RadarUser[] | undefined }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const [active, setActive] = useState<Placed | null>(null);

  const { dots, clusters } = useMemo(() => {
    const ids = [...new Set((users ?? []).map((user) => user.cluster_id))].toSorted((a, b) => a - b);
    const slice = (Math.PI * 2) / Math.max(ids.length, 1);
    const placed: Placed[] = (users ?? []).map((user) => {
      const sector = ids.indexOf(user.cluster_id);
      const angle = -Math.PI / 2 + sector * slice + slice * (0.08 + hash(user.user_id) * 0.84);
      const distance = radiusFor(user.risk_score);
      return {
        ...user,
        x: CENTER + Math.cos(angle) * distance,
        y: CENTER + Math.sin(angle) * distance,
        r: 1.6 + Math.sqrt(user.anomaly_days) / 4,
      };
    });
    // Calm users first so the hot ones are drawn on top.
    placed.sort((a, b) => a.risk_score - b.risk_score);
    return { dots: placed, clusters: ids.map((id, index) => ({ id, angle: -Math.PI / 2 + (index + 0.5) * slice, start: -Math.PI / 2 + index * slice })) };
  }, [users]);

  const counts = useMemo(() => {
    const result = Object.fromEntries(RISK_LEVELS.map((level) => [level, 0])) as Record<RiskLevel, number>;
    users?.forEach((user) => (result[user.risk_level] += 1));
    return result;
  }, [users]);

  if (!users) return <Skeleton className="aspect-square w-full max-w-110 rounded-full" />;

  return (
    <figure className="relative mx-auto w-full max-w-115">
      <div className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-[3%] overflow-hidden rounded-full motion-reduce:hidden">
          <div
            className="absolute inset-0 animate-[spin_9s_linear_infinite] will-change-transform"
            style={{ background: "conic-gradient(from 0deg, rgb(183 226 44 / 0.12), transparent 14%, transparent)" }}
          />
        </div>
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="relative w-full"
          role="img"
          aria-label={`Radar of ${users.length} users: ${counts.Critical} critical, ${counts.High} high, ${counts.Moderate} moderate, ${counts.Low} low. Closer to the centre means a higher risk score.`}
          onPointerLeave={() => setActive(null)}
        >
          <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="rgb(235 230 219 / 0.14)" />
          {RINGS.map((ring) => (
            <g key={ring.score}>
              <circle
                cx={CENTER}
                cy={CENTER}
                r={radiusFor(ring.score)}
                fill="none"
                stroke={riskStyles[ring.label as RiskLevel].color}
                strokeOpacity={0.35}
                strokeDasharray="2 4"
              />
              <text
                x={CENTER + 4}
                y={CENTER - radiusFor(ring.score) - 4}
                fill="var(--color-ink-500)"
                fontSize="8.5"
                fontFamily="Geist Mono Variable, monospace"
                letterSpacing="0.12em"
              >
                {ring.label.toUpperCase()} · {ring.score}
              </text>
            </g>
          ))}
          {clusters.map((cluster) => (
            <g key={cluster.id}>
              <line
                x1={CENTER}
                y1={CENTER}
                x2={CENTER + Math.cos(cluster.start) * RADIUS}
                y2={CENTER + Math.sin(cluster.start) * RADIUS}
                stroke="rgb(235 230 219 / 0.07)"
              />
              <text
                x={CENTER + Math.cos(cluster.angle) * (RADIUS + 12)}
                y={CENTER + Math.sin(cluster.angle) * (RADIUS + 12)}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="var(--color-ink-500)"
                fontSize="9"
                fontFamily="Geist Mono Variable, monospace"
              >
                C{cluster.id}
              </text>
            </g>
          ))}

          {/* One delegated handler for all dots; the dots themselves never re-render on hover. */}
          <g
            className="cursor-pointer"
            onPointerOver={(event) => {
              const index = (event.target as SVGElement).dataset.index;
              if (index !== undefined) setActive(dots[Number(index)] ?? null);
            }}
            onClick={(event) => {
              const index = (event.target as SVGElement).dataset.index;
              const dot = index === undefined ? undefined : dots[Number(index)];
              if (dot) navigate(withSharedParams(`/users/${dot.user_id}`, search));
            }}
          >
            <RadarDots dots={dots} />
          </g>
          {active && (
            <circle
              cx={active.x}
              cy={active.y}
              r={active.r + 2}
              fill={riskStyles[active.risk_level].color}
              stroke="var(--color-ink-50)"
              className="pointer-events-none"
            />
          )}
          <circle cx={CENTER} cy={CENTER} r={2} fill="var(--color-ink-50)" />
        </svg>

        {/* Critical beacons are HTML, not SVG, so the GPU animates them without repainting the 1,000 dots each frame. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden">
          {dots
            .filter((dot) => dot.risk_level === "Critical")
            .map((dot) => (
              <span
                key={dot.user_id}
                className="absolute animate-beacon rounded-full border will-change-transform"
                style={{
                  left: `${((dot.x - dot.r) / SIZE) * 100}%`,
                  top: `${((dot.y - dot.r) / SIZE) * 100}%`,
                  width: `${((dot.r * 2) / SIZE) * 100}%`,
                  height: `${((dot.r * 2) / SIZE) * 100}%`,
                  borderColor: riskStyles.Critical.color,
                }}
              />
            ))}
        </div>

        {active && (
          <div
            className="panel panel-solid pointer-events-none absolute z-10 w-44 px-3 py-2 text-xs"
            style={{
              left: `${(active.x / SIZE) * 100}%`,
              top: `${(active.y / SIZE) * 100}%`,
              transform: `translate(${active.x > CENTER ? "calc(-100% - 12px)" : "12px"}, -50%)`,
            }}
          >
            <p className="font-mono text-sm text-ink-50">{active.user_id}</p>
            <p className="mt-0.5" style={{ color: riskStyles[active.risk_level].color }}>
              {active.risk_level} · {formatScore(active.risk_score)}
            </p>
            <p className="tabular mt-0.5 text-ink-500">
              Cluster {active.cluster_id} · {formatInteger(active.anomaly_days)} anomaly days
            </p>
          </div>
        )}
      </div>

      <figcaption className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-xs text-ink-400">
        {RISK_LEVELS.toReversed().map((level) => {
          const { icon: Icon, color } = riskStyles[level];
          return (
            <span key={level} className="inline-flex items-center gap-1.5">
              <Icon className="size-3.5" style={{ color }} aria-hidden />
              <span className="tabular text-ink-100">{formatInteger(counts[level])}</span>
              {level}
            </span>
          );
        })}
      </figcaption>
    </figure>
  );
}

const RadarDots = memo(function RadarDots({ dots }: { dots: Placed[] }) {
  return dots.map((dot, index) => (
    <circle
      key={dot.user_id}
      data-index={index}
      cx={dot.x}
      cy={dot.y}
      r={dot.r}
      fill={riskStyles[dot.risk_level].color}
      fillOpacity={dot.risk_level === "Low" ? 0.45 : 0.9}
    />
  ));
});
