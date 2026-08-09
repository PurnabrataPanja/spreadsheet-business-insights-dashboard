export type RawValue = string | number | boolean | Date | null;

export type DataRow = Record<string, RawValue>;

export type ParsedWorkbook = {
  fileName: string;
  fileType: string;
  sheets: ParsedSheet[];
  activeSheetName: string;
  warnings: string[];
};

export type ParsedSheet = {
  name: string;
  rows: DataRow[];
  columns: string[];
  rowCount: number;
  warnings: string[];
};

export type ColumnType =
  | "numeric"
  | "date"
  | "categorical"
  | "boolean"
  | "text"
  | "empty";

export type NumericStats = {
  min: number;
  max: number;
  sum: number;
  mean: number;
  median: number;
  standardDeviation: number;
  q1: number;
  q3: number;
  outlierCount: number;
};

export type DateStats = {
  min: Date;
  max: Date;
};

export type CategoryValue = {
  label: string;
  count: number;
  percent: number;
};

export type ColumnProfile = {
  name: string;
  type: ColumnType;
  validCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  sampleValues: string[];
  numeric?: NumericStats;
  date?: DateStats;
  categorical?: {
    topValues: CategoryValue[];
  };
  boolean?: {
    trueCount: number;
    falseCount: number;
  };
};

export type BusinessRole =
  | "revenue"
  | "sales"
  | "cost"
  | "profit"
  | "margin"
  | "quantity"
  | "customer"
  | "product"
  | "region"
  | "category"
  | "status"
  | "date";

export type BusinessColumnRole = {
  column: string;
  role: BusinessRole;
  confidence: number;
  reason: string;
};

export type BusinessInsightCategory =
  | "opportunity"
  | "risk"
  | "trend"
  | "performance"
  | "data-quality"
  | "outlier";

export type BusinessInsight = {
  id: string;
  title: string;
  explanation: string;
  category: BusinessInsightCategory;
  priority: "high" | "medium" | "low";
  confidence: number;
  relatedColumns: string[];
};

export type EdaSummary = {
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  missingCells: number;
  missingPercent: number;
  numericColumnCount: number;
  categoricalColumnCount: number;
  dateColumnCount: number;
};

export type CorrelationPair = {
  x: string;
  y: string;
  coefficient: number;
  sampleSize: number;
};

export type TrendPoint = {
  period: string;
  value: number;
};

export type RankedValue = {
  name: string;
  value: number;
};
