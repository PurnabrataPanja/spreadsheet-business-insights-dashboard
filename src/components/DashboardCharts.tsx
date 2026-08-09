import {
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart as RLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReactNode } from "react";
import type { CorrelationPair, TrendPoint } from "../types";

type ChartDatum = {
  name: string;
  value: number;
  count?: number;
};

type DashboardChartsProps = {
  trendData: TrendPoint[];
  rankedData: ChartDatum[];
  missingData: ChartDatum[];
  histogramData: ChartDatum[];
  categoricalData: ChartDatum[];
  correlations: CorrelationPair[];
  trendSubtitle: string;
  rankedSubtitle: string;
  distributionSubtitle: string;
  categorySubtitle: string;
};

const chartColors = ["#196b69", "#d66f39", "#c89b21", "#6f7d3c", "#9b4d45", "#4976a8", "#7c6a42", "#2f8f5b"];

export default function DashboardCharts({
  trendData,
  rankedData,
  missingData,
  histogramData,
  categoricalData,
  correlations,
  trendSubtitle,
  rankedSubtitle,
  distributionSubtitle,
  categorySubtitle,
}: DashboardChartsProps) {
  return (
    <section className="dashboard-grid">
      {trendData.length >= 2 && (
        <ChartPanel title="Trend" subtitle={trendSubtitle}>
          <ResponsiveContainer width="100%" height="100%">
            <RLineChart data={trendData} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#dde2d8" />
              <XAxis dataKey="period" tickLine={false} axisLine={false} minTickGap={14} />
              <YAxis tickLine={false} axisLine={false} tickFormatter={compactNumber} width={58} />
              <Tooltip formatter={(value) => formatNumber(Number(value))} />
              <Line type="monotone" dataKey="value" stroke="#196b69" strokeWidth={3} dot={{ r: 3 }} />
            </RLineChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      {rankedData.length > 0 && (
        <ChartPanel title="Top Performers" subtitle={rankedSubtitle}>
          <ResponsiveContainer width="100%" height="100%">
            <RBarChart data={rankedData} layout="vertical" margin={{ top: 8, right: 12, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#dde2d8" />
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={112} />
              <Tooltip formatter={(value) => formatNumber(Number(value))} />
              <Bar dataKey="value" radius={[0, 8, 8, 0]} fill="#d66f39" />
            </RBarChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      {missingData.length > 0 && (
        <ChartPanel title="Missing Data" subtitle="Columns with blanks">
          <ResponsiveContainer width="100%" height="100%">
            <RBarChart data={missingData} margin={{ top: 10, right: 12, left: 0, bottom: 34 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval="preserveStartEnd" angle={-20} textAnchor="end" height={64} minTickGap={8} />
              <YAxis tickLine={false} axisLine={false} unit="%" width={44} />
              <Tooltip formatter={(value, _name, item) => [`${value}% (${item.payload.count} rows)`, "Missing"]} />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#9b4d45" />
            </RBarChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      {histogramData.length > 0 && (
        <ChartPanel title="Distribution" subtitle={distributionSubtitle}>
          <ResponsiveContainer width="100%" height="100%">
            <RBarChart data={histogramData} margin={{ top: 10, right: 12, left: 0, bottom: 34 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval="preserveStartEnd" angle={-16} textAnchor="end" height={64} minTickGap={8} />
              <YAxis tickLine={false} axisLine={false} width={42} />
              <Tooltip />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#c89b21" />
            </RBarChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      {categoricalData.length > 0 && (
        <ChartPanel title="Top Values" subtitle={categorySubtitle}>
          <ResponsiveContainer width="100%" height="100%">
            <RBarChart data={categoricalData} margin={{ top: 10, right: 12, left: 0, bottom: 34 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval="preserveStartEnd" angle={-16} textAnchor="end" height={64} minTickGap={8} />
              <YAxis tickLine={false} axisLine={false} width={42} />
              <Tooltip />
              <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                {categoricalData.map((_entry, index) => (
                  <Cell key={`category-${index}`} fill={chartColors[index % chartColors.length]} />
                ))}
              </Bar>
            </RBarChart>
          </ResponsiveContainer>
        </ChartPanel>
      )}

      {correlations.length > 0 && (
        <ChartPanel title="Correlation" subtitle="Strongest numeric relationships">
          <div className="correlation-list">
            {correlations.slice(0, 5).map((pair) => (
              <div className="correlation-row" key={`${pair.x}-${pair.y}`}>
                <div>
                  <strong>{pair.x}</strong>
                  <span>{pair.y}</span>
                </div>
                <div className="correlation-meter" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, Math.abs(pair.coefficient) * 100)}%` }} />
                </div>
                <b>{pair.coefficient.toFixed(2)}</b>
              </div>
            ))}
          </div>
        </ChartPanel>
      )}
    </section>
  );
}

function ChartPanel({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <article className="chart-panel">
      <div className="chart-heading">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="chart-body">{children}</div>
    </article>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en", {
    maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2,
  }).format(value);
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en", {
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2,
  }).format(value);
}
