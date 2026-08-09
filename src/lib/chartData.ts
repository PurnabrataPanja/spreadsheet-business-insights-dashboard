import type { ColumnProfile, ParsedSheet, RankedValue } from "../types";
import { parseNumber } from "./profiling";

export function buildMissingData(profiles: ColumnProfile[]) {
  return profiles
    .filter((profile) => profile.missingCount > 0)
    .sort((a, b) => b.missingPercent - a.missingPercent)
    .slice(0, 8)
    .map((profile) => ({
      name: shortLabel(profile.name),
      value: Math.round(profile.missingPercent * 1000) / 10,
      count: profile.missingCount,
    }));
}

export function buildHistogramData(sheet: ParsedSheet, profile?: ColumnProfile) {
  if (!profile || profile.type !== "numeric" || !profile.numeric) {
    return [];
  }

  const values = sheet.rows
    .map((row) => parseNumber(row[profile.name]))
    .filter((value): value is number => value !== null);

  if (values.length === 0) {
    return [];
  }

  const min = profile.numeric.min;
  const max = profile.numeric.max;
  const bucketCount = Math.min(10, Math.max(4, Math.ceil(Math.sqrt(values.length))));
  const span = max - min || 1;
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const start = min + (span / bucketCount) * index;
    const end = index === bucketCount - 1 ? max : min + (span / bucketCount) * (index + 1);
    return {
      name: `${compactNumber(start)}-${compactNumber(end)}`,
      value: 0,
    };
  });

  values.forEach((value) => {
    const index = Math.min(bucketCount - 1, Math.floor(((value - min) / span) * bucketCount));
    buckets[index].value += 1;
  });

  return buckets;
}

export function topCategoricalData(profile?: ColumnProfile) {
  if (!profile?.categorical) {
    return [];
  }

  return profile.categorical.topValues.slice(0, 8).map((item) => ({
    name: shortLabel(item.label),
    value: item.count,
  }));
}

export function rankedChartData(values: RankedValue[]) {
  return values.slice(0, 8).map((item) => ({
    name: shortLabel(item.name),
    value: Math.round(item.value * 100) / 100,
  }));
}

function shortLabel(value: string) {
  return value.length > 18 ? `${value.slice(0, 15)}...` : value;
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en", {
    notation: Math.abs(value) >= 1_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 1,
  }).format(value);
}
