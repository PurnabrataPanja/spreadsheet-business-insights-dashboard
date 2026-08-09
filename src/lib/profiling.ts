import type {
  ColumnProfile,
  CorrelationPair,
  DataRow,
  EdaSummary,
  ParsedSheet,
  RawValue,
} from "../types";

const MISSING_LABELS = new Set(["", "-", "--", "n/a", "na", "null", "none", "undefined"]);
const MAX_DUPLICATE_SCAN_ROWS = 10000;
const MAX_CORRELATION_ROWS = 10000;
const MIN_CORRELATION_STRENGTH = 0.15;

export function profileSheet(sheet: ParsedSheet): ColumnProfile[] {
  return sheet.columns.map((column) => profileColumn(column, sheet.rows));
}

export function summarizeSheet(sheet: ParsedSheet, profiles: ColumnProfile[]): EdaSummary {
  const totalCells = sheet.rowCount * sheet.columns.length;
  const missingCells = profiles.reduce((total, profile) => total + profile.missingCount, 0);

  return {
    rowCount: sheet.rowCount,
    columnCount: sheet.columns.length,
    duplicateRows: countDuplicateRows(sheet.rows),
    missingCells,
    missingPercent: totalCells === 0 ? 0 : missingCells / totalCells,
    numericColumnCount: profiles.filter((profile) => profile.type === "numeric").length,
    categoricalColumnCount: profiles.filter((profile) => profile.type === "categorical").length,
    dateColumnCount: profiles.filter((profile) => profile.type === "date").length,
  };
}

export function computeCorrelations(sheet: ParsedSheet, profiles: ColumnProfile[]): CorrelationPair[] {
  const sampledRows = sampleRows(sheet.rows, MAX_CORRELATION_ROWS);
  const numericColumns = profiles
    .filter((profile) => profile.type === "numeric" && profile.validCount >= 3 && !isIdentifierProfile(profile))
    .slice(0, 8)
    .map((profile) => profile.name);
  const pairs: CorrelationPair[] = [];

  for (let i = 0; i < numericColumns.length; i += 1) {
    for (let j = i + 1; j < numericColumns.length; j += 1) {
      const x = numericColumns[i];
      const y = numericColumns[j];
      const points = sampledRows
        .map((row) => [parseNumber(row[x]), parseNumber(row[y])] as const)
        .filter((point): point is readonly [number, number] => point[0] !== null && point[1] !== null);

      if (points.length >= 3) {
        const coefficient = pearson(points.map(([xValue]) => xValue), points.map(([, yValue]) => yValue));
        if (Number.isFinite(coefficient) && Math.abs(coefficient) >= MIN_CORRELATION_STRENGTH) {
          pairs.push({ x, y, coefficient, sampleSize: points.length });
        }
      }
    }
  }

  return pairs.sort((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));
}

export function parseNumber(value: RawValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (isMissingValue(trimmed)) {
    return null;
  }

  const isParentheticalNegative = /^\(.+\)$/.test(trimmed);
  const withoutCurrency = trimmed
    .replace(/[,$€£₹¥]/g, "")
    .replace(/\s/g, "")
    .replace(/[()]/g, "");
  const percent = withoutCurrency.endsWith("%");
  const numericText = percent ? withoutCurrency.slice(0, -1) : withoutCurrency;

  if (!/^-?\d+(\.\d+)?$/.test(numericText)) {
    return null;
  }

  const parsed = Number(numericText);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  const signed = isParentheticalNegative ? -Math.abs(parsed) : parsed;
  return percent ? signed / 100 : signed;
}

export function isIdentifierProfile(profile: ColumnProfile): boolean {
  const normalizedName = profile.name.toLowerCase().replace(/[_/-]+/g, " ").trim();
  const nameLooksLikeIdentifier = /(^|\s)(id|uuid|identifier|code|number|no|#)(\s|$)/.test(normalizedName);
  const uniqueRatio = profile.validCount === 0 ? 0 : profile.uniqueCount / profile.validCount;

  return nameLooksLikeIdentifier || (profile.type === "numeric" && profile.validCount >= 50 && uniqueRatio >= 0.9);
}

export function parseDateValue(value: RawValue): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (isMissingValue(trimmed)) {
    return null;
  }

  const looksDateLike =
    /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/.test(trimmed) ||
    /\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/.test(trimmed) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i.test(trimmed);

  if (!looksDateLike) {
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const year = parsed.getFullYear();
  return year >= 1900 && year <= 2100 ? parsed : null;
}

export function formatValue(value: RawValue): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  if (value === null || isMissingValue(value)) {
    return "Missing";
  }

  return String(value);
}

function profileColumn(name: string, rows: DataRow[]): ColumnProfile {
  const values = rows.map((row) => row[name]);
  const nonMissing = values.filter((value) => !isMissingValue(value));
  const validCount = nonMissing.length;
  const missingCount = rows.length - validCount;
  const uniqueValues = uniqueStrings(nonMissing);
  const numericValues = nonMissing
    .map(parseNumber)
    .filter((value): value is number => value !== null);
  const dateValues = nonMissing
    .map(parseDateValue)
    .filter((value): value is Date => value !== null);
  const booleanValues = nonMissing
    .map(parseBoolean)
    .filter((value): value is boolean => value !== null);
  const type = inferColumnType(validCount, uniqueValues.length, numericValues.length, dateValues.length, booleanValues.length);
  const profile: ColumnProfile = {
    name,
    type,
    validCount,
    missingCount,
    missingPercent: rows.length === 0 ? 0 : missingCount / rows.length,
    uniqueCount: uniqueValues.length,
    sampleValues: uniqueValues.slice(0, 5),
  };

  if (type === "numeric") {
    profile.numeric = numericStats(numericValues);
  }

  if (type === "date") {
    profile.date = {
      min: new Date(Math.min(...dateValues.map((date) => date.getTime()))),
      max: new Date(Math.max(...dateValues.map((date) => date.getTime()))),
    };
  }

  if (type === "categorical" || type === "text") {
    profile.categorical = {
      topValues: topValues(nonMissing, rows.length).slice(0, 8),
    };
  }

  if (type === "boolean") {
    profile.boolean = {
      trueCount: booleanValues.filter(Boolean).length,
      falseCount: booleanValues.filter((value) => !value).length,
    };
  }

  return profile;
}

function inferColumnType(
  validCount: number,
  uniqueCount: number,
  numericCount: number,
  dateCount: number,
  booleanCount: number,
) {
  if (validCount === 0) {
    return "empty";
  }

  if (dateCount / validCount >= 0.82) {
    return "date";
  }

  if (booleanCount / validCount >= 0.9 && uniqueCount <= 3) {
    return "boolean";
  }

  if (numericCount / validCount >= 0.85) {
    return "numeric";
  }

  if (uniqueCount <= Math.max(12, Math.min(60, validCount * 0.25)) || (validCount <= 100 && uniqueCount <= 30)) {
    return "categorical";
  }

  return "text";
}

function numericStats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((total, value) => total + value, 0);
  const mean = sorted.length === 0 ? 0 : sum / sorted.length;
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  return {
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    sum,
    mean,
    median: quantile(sorted, 0.5),
    standardDeviation:
      sorted.length <= 1
        ? 0
        : Math.sqrt(sorted.reduce((total, value) => total + (value - mean) ** 2, 0) / (sorted.length - 1)),
    q1,
    q3,
    outlierCount: sorted.filter((value) => value < lowerFence || value > upperFence).length,
  };
}

function topValues(values: RawValue[], totalRows: number) {
  const counts = new Map<string, number>();

  values.forEach((value) => {
    const label = formatValue(value);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  });

  return [...counts.entries()]
    .map(([label, count]) => ({
      label,
      count,
      percent: totalRows === 0 ? 0 : count / totalRows,
    }))
    .sort((a, b) => b.count - a.count);
}

function quantile(sorted: number[], percentile: number) {
  if (sorted.length === 0) {
    return 0;
  }

  const index = (sorted.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);

  if (lower === upper) {
    return sorted[lower];
  }

  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function parseBoolean(value: RawValue): boolean | null {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (["true", "yes", "y", "1", "active", "won"].includes(normalized)) {
    return true;
  }

  if (["false", "no", "n", "0", "inactive", "lost"].includes(normalized)) {
    return false;
  }

  return null;
}

function pearson(xValues: number[], yValues: number[]) {
  const xMean = xValues.reduce((total, value) => total + value, 0) / xValues.length;
  const yMean = yValues.reduce((total, value) => total + value, 0) / yValues.length;
  let numerator = 0;
  let xDenominator = 0;
  let yDenominator = 0;

  xValues.forEach((x, index) => {
    const xDelta = x - xMean;
    const yDelta = yValues[index] - yMean;
    numerator += xDelta * yDelta;
    xDenominator += xDelta ** 2;
    yDenominator += yDelta ** 2;
  });

  return numerator / Math.sqrt(xDenominator * yDenominator);
}

function countDuplicateRows(rows: DataRow[]) {
  const seen = new Set<string>();
  let duplicates = 0;
  const scannedRows = rows.slice(0, MAX_DUPLICATE_SCAN_ROWS);

  scannedRows.forEach((row) => {
    const key = JSON.stringify(row, (_key, value) => (value instanceof Date ? value.toISOString() : value));
    if (seen.has(key)) {
      duplicates += 1;
    } else {
      seen.add(key);
    }
  });

  return duplicates;
}

function sampleRows(rows: DataRow[], maxRows: number) {
  if (rows.length <= maxRows) {
    return rows;
  }

  const stride = rows.length / maxRows;
  return Array.from({ length: maxRows }, (_value, index) => rows[Math.floor(index * stride)]);
}

function uniqueStrings(values: RawValue[]) {
  return [...new Set(values.map(formatValue))];
}

function isMissingValue(value: RawValue | string): boolean {
  if (value === null || value === undefined) {
    return true;
  }

  if (value instanceof Date || typeof value === "number" || typeof value === "boolean") {
    return false;
  }

  return MISSING_LABELS.has(value.trim().toLowerCase());
}
