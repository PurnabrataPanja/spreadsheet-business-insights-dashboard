import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, ReactNode } from "react";
import {
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  Layers3,
  Lightbulb,
  RefreshCcw,
  Sparkles,
  Table2,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
import { parseFile } from "./lib/parser";
import { computeCorrelations, formatValue, profileSheet, summarizeSheet } from "./lib/profiling";
import {
  buildTrendData,
  detectBusinessRoles,
  findMeasureRole,
  findRole,
  generateBusinessInsights,
  rankByMeasure,
} from "./lib/business";
import { buildHistogramData, buildMissingData, rankedChartData, topCategoricalData } from "./lib/chartData";
import { createSampleFile } from "./lib/sampleData";
import type {
  BusinessInsight,
  ColumnProfile,
  ParsedSheet,
  ParsedWorkbook,
  RawValue,
} from "./types";

const chartColors = ["#196b69", "#d66f39", "#c89b21", "#6f7d3c", "#9b4d45", "#4976a8", "#7c6a42", "#2f8f5b"];

function App() {
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheetName, setActiveSheetName] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeSheet = useMemo(() => {
    if (!workbook) {
      return null;
    }

    return workbook.sheets.find((sheet) => sheet.name === activeSheetName) ?? workbook.sheets[0] ?? null;
  }, [activeSheetName, workbook]);

  const profiles = useMemo(() => (activeSheet ? profileSheet(activeSheet) : []), [activeSheet]);
  const summary = useMemo(() => (activeSheet ? summarizeSheet(activeSheet, profiles) : null), [activeSheet, profiles]);
  const roles = useMemo(() => detectBusinessRoles(profiles), [profiles]);
  const insights = useMemo(
    () => (activeSheet ? generateBusinessInsights(activeSheet, profiles, roles) : []),
    [activeSheet, profiles, roles],
  );
  const correlations = useMemo(() => (activeSheet ? computeCorrelations(activeSheet, profiles) : []), [activeSheet, profiles]);
  const measureRole = useMemo(() => findMeasureRole(roles), [roles]);
  const dateRole = useMemo(() => findRole(roles, "date"), [roles]);
  const dimensionRole = useMemo(
    () => findRole(roles, "product") ?? findRole(roles, "region") ?? findRole(roles, "category") ?? findRole(roles, "customer"),
    [roles],
  );
  const primaryNumericProfile = useMemo(
    () => profiles.find((profile) => profile.name === measureRole?.column) ?? profiles.find((profile) => profile.type === "numeric"),
    [measureRole, profiles],
  );
  const primaryCategoricalProfile = useMemo(
    () => profiles.find((profile) => profile.name === dimensionRole?.column) ?? profiles.find((profile) => profile.type === "categorical"),
    [dimensionRole, profiles],
  );
  const missingData = useMemo(() => buildMissingData(profiles), [profiles]);
  const histogramData = useMemo(
    () => (activeSheet ? buildHistogramData(activeSheet, primaryNumericProfile) : []),
    [activeSheet, primaryNumericProfile],
  );
  const categoricalData = useMemo(() => topCategoricalData(primaryCategoricalProfile), [primaryCategoricalProfile]);
  const trendData = useMemo(
    () => (activeSheet && dateRole && measureRole ? buildTrendData(activeSheet, dateRole.column, measureRole.column) : []),
    [activeSheet, dateRole, measureRole],
  );
  const rankedData = useMemo(
    () =>
      activeSheet && dimensionRole && measureRole
        ? rankedChartData(rankByMeasure(activeSheet, dimensionRole.column, measureRole.column))
        : [],
    [activeSheet, dimensionRole, measureRole],
  );

  async function handleFile(file?: File) {
    if (!file) {
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const parsed = await parseFile(file);
      setWorkbook(parsed);
      setActiveSheetName(parsed.activeSheetName);
    } catch (parseError) {
      setWorkbook(null);
      setActiveSheetName("");
      setError(parseError instanceof Error ? parseError.message : "The file could not be analyzed.");
    } finally {
      setIsLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    void handleFile(event.dataTransfer.files[0]);
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    void handleFile(event.target.files?.[0]);
  }

  function resetDashboard() {
    setWorkbook(null);
    setActiveSheetName("");
    setError("");
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup">
          <span className="brand-mark">
            <BarChart3 size={22} />
          </span>
          <div>
            <h1>InsightFlow</h1>
            <p>Spreadsheet business dashboard</p>
          </div>
        </div>
        {workbook && (
          <button className="icon-button" type="button" onClick={resetDashboard} title="Reset dashboard">
            <RefreshCcw size={18} />
          </button>
        )}
      </header>

      <main>
        <section
          className={`upload-band ${isDragging ? "is-dragging" : ""} ${workbook ? "is-compact" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            className="file-input"
            type="file"
            accept=".xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.tsv"
            onChange={handleFileInput}
          />

          <div className="upload-copy">
            <span className="upload-icon">
              <UploadCloud size={28} />
            </span>
            <div>
              <h2>{workbook ? workbook.fileName : "Upload a spreadsheet"}</h2>
              <p>
                {workbook
                  ? `${workbook.sheets.length} sheet${workbook.sheets.length === 1 ? "" : "s"} analyzed locally`
                  : "Excel, CSV, TSV, and OpenDocument tables"}
              </p>
            </div>
          </div>

          <div className="upload-actions">
            <button type="button" className="primary-button" onClick={() => fileInputRef.current?.click()}>
              <UploadCloud size={18} />
              Choose file
            </button>
            {!workbook && (
              <button type="button" className="secondary-button" onClick={() => void handleFile(createSampleFile())}>
                <Sparkles size={18} />
                Sample data
              </button>
            )}
          </div>
        </section>

        {error && (
          <div className="status-banner error-banner">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}

        {isLoading && (
          <div className="status-banner loading-banner">
            <Sparkles size={18} />
            Analyzing workbook...
          </div>
        )}

        {workbook && activeSheet && !isLoading && (
          <>
            <DatasetToolbar
              workbook={workbook}
              activeSheet={activeSheet}
              activeSheetName={activeSheetName}
              onSheetChange={setActiveSheetName}
              profiles={profiles}
            />

            {activeSheet.rowCount === 0 || activeSheet.columns.length === 0 ? (
              <EmptyDataset />
            ) : (
              <>
                {summary && <MetricsGrid summary={summary} profiles={profiles} rolesCount={roles.length} />}

                <section className="insight-section">
                  <div className="section-heading">
                    <span>Business Insights</span>
                    <strong>{insights.length || roles.length ? `${roles.length} detected roles` : "General analysis only"}</strong>
                  </div>

                  {roles.length === 0 ? (
                    <NoBusinessRoles />
                  ) : insights.length === 0 ? (
                    <NoInsightState />
                  ) : (
                    <div className="insight-grid">
                      {insights.map((insight) => (
                        <InsightCard key={insight.id} insight={insight} />
                      ))}
                    </div>
                  )}
                </section>

                <section className="dashboard-grid">
                  <ChartPanel title="Trend" subtitle={dateRole && measureRole ? `${measureRole.column} by ${dateRole.column}` : "Time series"}>
                    {trendData.length >= 2 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RLineChart data={trendData} margin={{ top: 16, right: 20, left: 0, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#dde2d8" />
                          <XAxis dataKey="period" tickLine={false} axisLine={false} />
                          <YAxis tickLine={false} axisLine={false} tickFormatter={compactNumber} width={58} />
                          <Tooltip formatter={(value) => formatNumber(Number(value))} />
                          <Line type="monotone" dataKey="value" stroke="#196b69" strokeWidth={3} dot={{ r: 3 }} />
                        </RLineChart>
                      </ResponsiveContainer>
                    ) : (
                      <ChartEmpty icon={TrendingUp} label="No date-measure trend detected" />
                    )}
                  </ChartPanel>

                  <ChartPanel
                    title="Top Performers"
                    subtitle={dimensionRole && measureRole ? `${dimensionRole.column} by ${measureRole.column}` : "Ranked contribution"}
                  >
                    {rankedData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RBarChart data={rankedData} layout="vertical" margin={{ top: 10, right: 22, left: 14, bottom: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#dde2d8" />
                          <XAxis type="number" hide />
                          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={112} />
                          <Tooltip formatter={(value) => formatNumber(Number(value))} />
                          <Bar dataKey="value" radius={[0, 8, 8, 0]} fill="#d66f39" />
                        </RBarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ChartEmpty icon={BarChart3} label="No ranked business dimension detected" />
                    )}
                  </ChartPanel>

                  <ChartPanel title="Missing Data" subtitle="Columns with blanks">
                    {missingData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RBarChart data={missingData} margin={{ top: 12, right: 16, left: 0, bottom: 18 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
                          <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={54} />
                          <YAxis tickLine={false} axisLine={false} unit="%" width={44} />
                          <Tooltip formatter={(value, _name, item) => [`${value}% (${item.payload.count} rows)`, "Missing"]} />
                          <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#9b4d45" />
                        </RBarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ChartEmpty icon={Sparkles} label="No missing values detected" />
                    )}
                  </ChartPanel>

                  <ChartPanel title="Distribution" subtitle={primaryNumericProfile?.name ?? "Numeric spread"}>
                    {histogramData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RBarChart data={histogramData} margin={{ top: 12, right: 16, left: 0, bottom: 18 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
                          <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={54} />
                          <YAxis tickLine={false} axisLine={false} width={42} />
                          <Tooltip />
                          <Bar dataKey="value" radius={[8, 8, 0, 0]} fill="#c89b21" />
                        </RBarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ChartEmpty icon={BarChart3} label="No numeric distribution detected" />
                    )}
                  </ChartPanel>

                  <ChartPanel title="Top Values" subtitle={primaryCategoricalProfile?.name ?? "Category frequency"}>
                    {categoricalData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RBarChart data={categoricalData} margin={{ top: 12, right: 16, left: 0, bottom: 18 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#dde2d8" />
                          <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={54} />
                          <YAxis tickLine={false} axisLine={false} width={42} />
                          <Tooltip />
                          <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                            {categoricalData.map((_entry, index) => (
                              <Cell key={`category-${index}`} fill={chartColors[index % chartColors.length]} />
                            ))}
                          </Bar>
                        </RBarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ChartEmpty icon={Layers3} label="No repeated categories detected" />
                    )}
                  </ChartPanel>

                  <ChartPanel title="Correlation" subtitle="Strongest numeric relationships">
                    {correlations.length > 0 ? (
                      <div className="correlation-list">
                        {correlations.slice(0, 6).map((pair) => (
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
                    ) : (
                      <ChartEmpty icon={Table2} label="No numeric column pairs detected" />
                    )}
                  </ChartPanel>
                </section>

                <section className="table-section">
                  <div className="section-heading">
                    <span>Column Intelligence</span>
                    <strong>{profiles.length} profiles</strong>
                  </div>
                  <ColumnProfileTable profiles={profiles} />
                </section>

                <section className="table-section">
                  <div className="section-heading">
                    <span>Data Preview</span>
                    <strong>{Math.min(activeSheet.rows.length, 12)} shown</strong>
                  </div>
                  <PreviewTable sheet={activeSheet} />
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function DatasetToolbar({
  workbook,
  activeSheet,
  activeSheetName,
  onSheetChange,
  profiles,
}: {
  workbook: ParsedWorkbook;
  activeSheet: ParsedSheet;
  activeSheetName: string;
  onSheetChange: (sheetName: string) => void;
  profiles: ColumnProfile[];
}) {
  return (
    <section className="dataset-toolbar">
      <div className="dataset-title">
        <FileSpreadsheet size={22} />
        <div>
          <h2>{activeSheet.name}</h2>
          <p>
            {activeSheet.rowCount.toLocaleString()} rows / {activeSheet.columns.length.toLocaleString()} columns / {workbook.fileType.toUpperCase()}
          </p>
        </div>
      </div>

      <div className="toolbar-controls">
        {workbook.sheets.length > 1 && (
          <label className="sheet-select">
            <span>Sheet</span>
            <select value={activeSheetName} onChange={(event) => onSheetChange(event.target.value)}>
              {workbook.sheets.map((sheet) => (
                <option value={sheet.name} key={sheet.name}>
                  {sheet.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="type-pills">
          <span>{profiles.filter((profile) => profile.type === "numeric").length} numeric</span>
          <span>{profiles.filter((profile) => profile.type === "categorical").length} categorical</span>
          <span>{profiles.filter((profile) => profile.type === "date").length} date</span>
        </div>
      </div>
    </section>
  );
}

function MetricsGrid({
  summary,
  profiles,
  rolesCount,
}: {
  summary: NonNullable<ReturnType<typeof summarizeSheet>>;
  profiles: ColumnProfile[];
  rolesCount: number;
}) {
  const primaryNumeric = profiles.find((profile) => profile.type === "numeric");

  return (
    <section className="metric-grid">
      <MetricCard icon={Table2} label="Rows" value={summary.rowCount.toLocaleString()} detail={`${summary.columnCount} columns`} />
      <MetricCard icon={Sparkles} label="Business Roles" value={rolesCount.toLocaleString()} detail="Auto detected" />
      <MetricCard icon={AlertTriangle} label="Missing Cells" value={formatPercent(summary.missingPercent)} detail={`${summary.missingCells} blanks`} />
      <MetricCard
        icon={BarChart3}
        label={primaryNumeric?.name ?? "Numeric Columns"}
        value={primaryNumeric?.numeric ? compactNumber(primaryNumeric.numeric.sum) : summary.numericColumnCount.toLocaleString()}
        detail={primaryNumeric?.numeric ? "Total value" : "Detected"}
      />
      <MetricCard icon={Layers3} label="Duplicates" value={summary.duplicateRows.toLocaleString()} detail="Repeated rows" />
    </section>
  );
}

function MetricCard({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: string; detail: string }) {
  return (
    <article className="metric-card">
      <Icon size={20} />
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function InsightCard({ insight }: { insight: BusinessInsight }) {
  const Icon = insight.category === "risk" || insight.category === "data-quality" ? AlertTriangle : insight.category === "trend" ? TrendingUp : Lightbulb;

  return (
    <article className={`insight-card ${insight.category}`}>
      <div className="insight-topline">
        <Icon size={19} />
        <span>{insight.priority}</span>
      </div>
      <h3>{insight.title}</h3>
      <p>{insight.explanation}</p>
      <div className="insight-meta">
        <span>{Math.round(insight.confidence * 100)}% confidence</span>
        <span>{insight.relatedColumns.join(", ")}</span>
      </div>
    </article>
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

function ChartEmpty({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="chart-empty">
      <Icon size={24} />
      <span>{label}</span>
    </div>
  );
}

function ColumnProfileTable({ profiles }: { profiles: ColumnProfile[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Column</th>
            <th>Type</th>
            <th>Missing</th>
            <th>Unique</th>
            <th>Quick read</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.name}>
              <td>{profile.name}</td>
              <td>
                <span className={`type-badge ${profile.type}`}>{profile.type}</span>
              </td>
              <td>{formatPercent(profile.missingPercent)}</td>
              <td>{profile.uniqueCount.toLocaleString()}</td>
              <td>{profileSummary(profile)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PreviewTable({ sheet }: { sheet: ParsedSheet }) {
  const columns = sheet.columns.slice(0, 8);
  const rows = sheet.rows.slice(0, 12);

  return (
    <div className="table-wrap preview-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`}>
              {columns.map((column) => (
                <td key={column}>{displayCell(row[column])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyDataset() {
  return (
    <section className="empty-panel">
      <Table2 size={32} />
      <h2>No usable rows found</h2>
      <p>The uploaded sheet has no table rows after the header.</p>
    </section>
  );
}

function NoBusinessRoles() {
  return (
    <div className="empty-panel compact">
      <Sparkles size={28} />
      <h3>No business columns detected</h3>
      <p>EDA charts are still available from the column profiles.</p>
    </div>
  );
}

function NoInsightState() {
  return (
    <div className="empty-panel compact">
      <Lightbulb size={28} />
      <h3>No strong business insight yet</h3>
      <p>The dashboard found business columns, but not enough signal for a reliable claim.</p>
    </div>
  );
}

function profileSummary(profile: ColumnProfile) {
  if (profile.numeric) {
    return `Avg ${compactNumber(profile.numeric.mean)}, range ${compactNumber(profile.numeric.min)}-${compactNumber(profile.numeric.max)}`;
  }

  if (profile.date) {
    return `${profile.date.min.toISOString().slice(0, 10)} to ${profile.date.max.toISOString().slice(0, 10)}`;
  }

  if (profile.categorical?.topValues[0]) {
    return `Top: ${profile.categorical.topValues[0].label} (${profile.categorical.topValues[0].count})`;
  }

  if (profile.boolean) {
    return `${profile.boolean.trueCount} true / ${profile.boolean.falseCount} false`;
  }

  return profile.sampleValues.join(", ") || "No values";
}

function displayCell(value: RawValue) {
  const formatted = formatValue(value);
  return formatted === "Missing" ? "" : formatted;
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

function formatPercent(value: number) {
  return new Intl.NumberFormat("en", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value);
}

export default App;
