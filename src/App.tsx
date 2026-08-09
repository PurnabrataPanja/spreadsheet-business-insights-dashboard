import { lazy, Suspense, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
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
import { parseFile } from "./lib/parser";
import { computeCorrelations, formatValue, isIdentifierProfile, profileSheet, summarizeSheet } from "./lib/profiling";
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

const DashboardCharts = lazy(() => import("./components/DashboardCharts"));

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
    () => {
      const numericProfiles = profiles.filter((profile) => profile.type === "numeric" && !isIdentifierProfile(profile));
      return numericProfiles.find((profile) => profile.name === measureRole?.column) ?? numericProfiles[0];
    },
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
  const analysisWarnings = useMemo(() => {
    if (!workbook || !activeSheet) {
      return [];
    }

    return [...new Set([...workbook.warnings, ...activeSheet.warnings])];
  }, [activeSheet, workbook]);
  const hasDashboardCharts =
    trendData.length >= 2 ||
    rankedData.length > 0 ||
    missingData.length > 0 ||
    histogramData.length > 0 ||
    categoricalData.length > 0 ||
    correlations.length > 0;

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
              <div className="upload-meta">
                <span>Local only</span>
                <span>40 MB max</span>
                <span>Lazy charts</span>
              </div>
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

            {analysisWarnings.length > 0 && <WarningBanner warnings={analysisWarnings} />}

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

                {hasDashboardCharts && (
                  <Suspense
                    fallback={
                      <section className="chart-skeleton-grid">
                        <div className="chart-skeleton">Preparing charts...</div>
                      </section>
                    }
                  >
                    <DashboardCharts
                      trendData={trendData}
                      rankedData={rankedData}
                      missingData={missingData}
                      histogramData={histogramData}
                      categoricalData={categoricalData}
                      correlations={correlations}
                      trendSubtitle={dateRole && measureRole ? `${measureRole.column} by ${dateRole.column}` : "Time series"}
                      rankedSubtitle={dimensionRole && measureRole ? `${dimensionRole.column} by ${measureRole.column}` : "Ranked contribution"}
                      distributionSubtitle={primaryNumericProfile?.name ?? "Numeric spread"}
                      categorySubtitle={primaryCategoricalProfile?.name ?? "Category frequency"}
                    />
                  </Suspense>
                )}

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
  const primaryNumeric = profiles.find((profile) => profile.type === "numeric" && !isIdentifierProfile(profile));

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

function WarningBanner({ warnings }: { warnings: string[] }) {
  return (
    <div className="status-banner warning-banner">
      <AlertTriangle size={18} />
      <div>
        {warnings.map((warning) => (
          <span key={warning}>{warning}</span>
        ))}
      </div>
    </div>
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
