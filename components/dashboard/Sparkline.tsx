type SparklineProps = {
  values: number[];
  labels: string[];
  unit: string;
  width?: number;
  height?: number;
};

/** Minimal dependency-free bar sparkline for the 14-day rainfall forecast. */
export function Sparkline({ values, labels, unit, width = 280, height = 64 }: SparklineProps) {
  if (values.length === 0) return null;

  const max = Math.max(...values, 1);
  const barGap = 2;
  const barWidth = (width - barGap * (values.length - 1)) / values.length;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      role="img"
      aria-label={`Rainfall forecast: ${values.map((v, i) => `${labels[i]} ${v}${unit}`).join(", ")}`}
      className="text-sky-500"
    >
      {values.map((value, i) => {
        const barHeight = (value / max) * (height - 12);
        const x = i * (barWidth + barGap);
        const y = height - barHeight;
        return (
          <g key={labels[i] ?? i}>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(barHeight, 1)}
              rx={1}
              fill="currentColor"
              opacity={0.85}
            />
            <title>
              {labels[i]}: {value}
              {unit}
            </title>
          </g>
        );
      })}
    </svg>
  );
}
