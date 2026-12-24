import { formatKg } from "./plates";

const COLORS = ["#e8c47a", "#8fca9a", "#7eb6e8", "#e08a8a", "#c9a0e8", "#e0a36a", "#7ad4c8", "#d4d07a"];

export interface ChartSeries {
  name: string;
  values: (number | null)[];
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function niceRange(values: number[]): { min: number; max: number } {
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  if (minValue === maxValue) {
    const pad = Math.max(1, minValue * 0.15);
    return { min: Math.max(0, minValue - pad), max: maxValue + pad };
  }
  const pad = (maxValue - minValue) * 0.12;
  return { min: Math.max(0, minValue - pad), max: maxValue + pad };
}

function xLabelIndexes(count: number): number[] {
  if (count <= 4) return Array.from({ length: count }, (_, index) => index);
  return [0, Math.round((count - 1) / 3), Math.round(((count - 1) * 2) / 3), count - 1];
}

export function progressChart(labels: string[], series: ChartSeries[], unit: string): string {
  const points = series.flatMap((item) => item.values.filter((value): value is number => value != null));
  if (!labels.length || !points.length) {
    return `<p class="muted small">No completed sessions yet.</p>`;
  }

  const width = 340;
  const height = 220;
  const pad = { left: 40, right: 12, top: 14, bottom: 32 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const { min, max } = niceRange(points);
  const span = max - min || 1;

  const xAt = (index: number): number => {
    if (labels.length === 1) return pad.left + plotWidth / 2;
    return pad.left + (index / (labels.length - 1)) * plotWidth;
  };
  const yAt = (value: number): number => pad.top + (1 - (value - min) / span) * plotHeight;

  const yTicks = [min, min + span / 2, max];
  const grid = yTicks
    .map((tick) => {
      const y = yAt(tick);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#323b49" />
        <text x="${pad.left - 6}" y="${y + 4}" text-anchor="end" fill="#a8b0bc" font-size="10">${formatKg(tick)}</text>
      `;
    })
    .join("");

  const xLabels = xLabelIndexes(labels.length)
    .map((index) => {
      const label = labels[index].slice(5);
      return `<text x="${xAt(index)}" y="${height - 8}" text-anchor="middle" fill="#a8b0bc" font-size="10">${escapeXml(label)}</text>`;
    })
    .join("");

  const lines = series
    .map((item, seriesIndex) => {
      const color = COLORS[seriesIndex % COLORS.length];
      const coords = item.values
        .map((value, index) => (value == null ? null : `${xAt(index)},${yAt(value)}`))
        .filter((value): value is string => value != null);
      const dots = item.values
        .map((value, index) =>
          value == null
            ? ""
            : `<circle cx="${xAt(index)}" cy="${yAt(value)}" r="3.2" fill="${color}" />`,
        )
        .join("");
      const polyline =
        coords.length > 1
          ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${coords.join(" ")}" />`
          : "";
      return `${polyline}${dots}`;
    })
    .join("");

  const legend = series
    .map((item, index) => {
      const color = COLORS[index % COLORS.length];
      return `<span><i class="swatch" style="background:${color}"></i>${escapeXml(item.name)}</span>`;
    })
    .join("");

  return `
    <svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Weight over time">
      ${grid}
      <text x="12" y="${pad.top + plotHeight / 2}" fill="#a8b0bc" font-size="10" transform="rotate(-90 12 ${pad.top + plotHeight / 2})">${escapeXml(unit)}</text>
      ${lines}
      ${xLabels}
    </svg>
    <div class="chart-legend">${legend}</div>
  `;
}
