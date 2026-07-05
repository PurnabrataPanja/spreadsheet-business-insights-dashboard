import type {
  BusinessColumnRole,
  BusinessInsight,
  BusinessRole,
  ColumnProfile,
  DataRow,
  ParsedSheet,
  RankedValue,
  TrendPoint,
} from "../types";
import { formatValue, parseDateValue, parseNumber } from "./profiling";

const ROLE_PATTERNS: Record<BusinessRole, string[]> = {
  revenue: ["revenue", "net sales", "gross sales", "sales amount", "turnover", "order value", "booking value", "arr"],
  sales: ["sales", "sale", "deal value", "invoice amount", "amount", "total"],
  cost: ["cost", "expense", "spend", "cogs", "acquisition cost", "purchase cost"],
  profit: ["profit", "gross profit", "net profit", "income", "earnings", "ebitda"],
  margin: ["margin", "profit margin", "gross margin", "markup"],
  quantity: ["quantity", "qty", "units", "volume", "items sold", "count"],
  customer: ["customer", "client", "account", "buyer", "company"],
  product: ["product", "item", "sku", "service", "plan", "package"],
  region: ["region", "country", "state", "city", "market", "territory", "location", "zone"],
  category: ["category", "segment", "channel", "department", "vertical", "type"],
  status: ["status", "stage", "outcome", "result"],
  date: ["date", "day", "month", "quarter", "year", "period", "created", "closed"],
};

export function detectBusinessRoles(profiles: ColumnProfile[]): BusinessColumnRole[] {
  return profiles
    .map((profile) => detectRole(profile))
    .filter((role): role is BusinessColumnRole => role !== null)
    .sort((a, b) => b.confidence - a.confidence);
}

export function generateBusinessInsights(
  sheet: ParsedSheet,
  profiles: ColumnProfile[],
  roles: BusinessColumnRole[],
): BusinessInsight[] {
  const insights: BusinessInsight[] = [];
  const measureRole = findMeasureRole(roles);
  const revenueRole = findRole(roles, "revenue") ?? findRole(roles, "sales");
  const costRole = findRole(roles, "cost");
  const profitRole = findRole(roles, "profit");
  const marginRole = findRole(roles, "margin");
  const dateRole = findRole(roles, "date");
  const dimensions = ["product", "region", "category", "customer"] as const;

  if (revenueRole && dateRole) {
    const trend = buildTrendData(sheet, dateRole.column, revenueRole.column);
    if (trend.length >= 2) {
      const first = trend[0].value;
      const last = trend[trend.length - 1].value;
      const change = first === 0 ? 0 : (last - first) / Math.abs(first);
      const direction = change >= 0 ? "up" : "down";

      insights.push({
        id: "revenue-trend",
        title: `${titleCase(revenueRole.role)} is ${direction} ${formatPercent(Math.abs(change))}`,
        explanation: `${revenueRole.column} moved from ${formatNumber(first)} to ${formatNumber(last)} between ${trend[0].period} and ${trend[trend.length - 1].period}.`,
        category: change >= 0 ? "opportunity" : "risk",
        priority: Math.abs(change) >= 0.2 ? "high" : "medium",
        confidence: averageConfidence(revenueRole, dateRole),
        relatedColumns: [revenueRole.column, dateRole.column],
      });
    }
  }

  if (measureRole) {
    dimensions.forEach((dimensionRoleName) => {
      const dimensionRole = findRole(roles, dimensionRoleName);
      if (!dimensionRole) {
        return;
      }

      const ranked = rankByMeasure(sheet, dimensionRole.column, measureRole.column);
      if (ranked.length < 2) {
        return;
      }

      const top = ranked[0];
      const bottom = ranked[ranked.length - 1];
      insights.push({
        id: `top-${dimensionRoleName}`,
        title: `${top.name} leads by ${measureRole.column}`,
        explanation: `${dimensionRole.column} "${top.name}" contributes ${formatNumber(top.value)}, while "${bottom.name}" is lowest at ${formatNumber(bottom.value)}.`,
        category: "performance",
        priority: "medium",
        confidence: averageConfidence(measureRole, dimensionRole),
        relatedColumns: [dimensionRole.column, measureRole.column],
      });
    });
  }

  if (revenueRole && costRole) {
    const revenue = sumColumn(sheet.rows, revenueRole.column);
    const cost = sumColumn(sheet.rows, costRole.column);
    if (revenue > 0 && cost > 0) {
      const margin = (revenue - cost) / revenue;
      insights.push({
        id: "cost-margin",
        title: margin < 0.15 ? "Margin pressure detected" : "Healthy cost-to-revenue spread",
        explanation: `${costRole.column} is ${formatPercent(cost / revenue)} of ${revenueRole.column}, leaving an estimated ${formatPercent(margin)} margin.`,
        category: margin < 0.15 ? "risk" : "opportunity",
        priority: margin < 0.15 ? "high" : "medium",
        confidence: averageConfidence(revenueRole, costRole),
        relatedColumns: [revenueRole.column, costRole.column],
      });
    }
  } else if (revenueRole && profitRole) {
    const revenue = sumColumn(sheet.rows, revenueRole.column);
    const profit = sumColumn(sheet.rows, profitRole.column);
    if (revenue > 0) {
      const margin = profit / revenue;
      insights.push({
        id: "profit-margin",
        title: `Profit margin is ${formatPercent(margin)}`,
        explanation: `${profitRole.column} totals ${formatNumber(profit)} against ${formatNumber(revenue)} in ${revenueRole.column}.`,
        category: margin < 0.12 ? "risk" : "opportunity",
        priority: margin < 0.12 ? "high" : "medium",
        confidence: averageConfidence(revenueRole, profitRole),
        relatedColumns: [revenueRole.column, profitRole.column],
      });
    }
  } else if (marginRole) {
    const marginProfile = profiles.find((profile) => profile.name === marginRole.column);
    if (marginProfile?.numeric) {
      insights.push({
        id: "average-margin",
        title: `Average margin is ${formatPercent(marginProfile.numeric.mean)}`,
        explanation: `${marginRole.column} ranges from ${formatPercent(marginProfile.numeric.min)} to ${formatPercent(marginProfile.numeric.max)}.`,
        category: marginProfile.numeric.mean < 0.12 ? "risk" : "opportunity",
        priority: marginProfile.numeric.mean < 0.12 ? "high" : "medium",
        confidence: marginRole.confidence,
        relatedColumns: [marginRole.column],
      });
    }
  }

  if (measureRole) {
    const concentrationDimension = findRole(roles, "customer") ?? findRole(roles, "product");
    if (concentrationDimension) {
      const ranked = rankByMeasure(sheet, concentrationDimension.column, measureRole.column);
      const total = ranked.reduce((sum, item) => sum + item.value, 0);
      const topFive = ranked.slice(0, 5).reduce((sum, item) => sum + item.value, 0);
      if (total > 0 && ranked.length >= 5) {
        const share = topFive / total;
        insights.push({
          id: "concentration",
          title: share >= 0.5 ? "Concentration risk in top contributors" : "Contributors are reasonably diversified",
          explanation: `The top 5 ${concentrationDimension.role} values represent ${formatPercent(share)} of ${measureRole.column}.`,
          category: share >= 0.5 ? "risk" : "opportunity",
          priority: share >= 0.65 ? "high" : "medium",
          confidence: averageConfidence(measureRole, concentrationDimension),
          relatedColumns: [concentrationDimension.column, measureRole.column],
        });
      }
    }
  }

  profiles
    .filter((profile) => profile.numeric && profile.numeric.outlierCount > 0)
    .slice(0, 3)
    .forEach((profile) => {
      insights.push({
        id: `outlier-${profile.name}`,
        title: `Unusual values in ${profile.name}`,
        explanation: `${profile.numeric!.outlierCount} rows sit outside the typical range for ${profile.name}. Check these before making decisions from averages.`,
        category: "outlier",
        priority: profile.numeric!.outlierCount / Math.max(profile.validCount, 1) > 0.08 ? "high" : "medium",
        confidence: 0.82,
        relatedColumns: [profile.name],
      });
    });

  roles
    .filter((role) => role.confidence >= 0.55)
    .forEach((role) => {
      const profile = profiles.find((item) => item.name === role.column);
      if (profile && profile.missingPercent >= 0.08) {
        insights.push({
          id: `missing-${role.column}`,
          title: `${role.column} has missing business data`,
          explanation: `${formatPercent(profile.missingPercent)} of rows are missing values in a detected ${role.role} field.`,
          category: "data-quality",
          priority: profile.missingPercent >= 0.2 ? "high" : "medium",
          confidence: role.confidence,
          relatedColumns: [role.column],
        });
      }
    });

  return dedupeInsights(insights)
    .sort((a, b) => priorityScore(b.priority) - priorityScore(a.priority) || b.confidence - a.confidence)
    .slice(0, 10);
}

export function findRole(roles: BusinessColumnRole[], role: BusinessRole): BusinessColumnRole | undefined {
  return roles.find((item) => item.role === role && item.confidence >= 0.5);
}

export function findMeasureRole(roles: BusinessColumnRole[]) {
  return (
    findRole(roles, "revenue") ??
    findRole(roles, "sales") ??
    findRole(roles, "profit") ??
    findRole(roles, "quantity")
  );
}

export function buildTrendData(sheet: ParsedSheet, dateColumn: string, measureColumn: string): TrendPoint[] {
  const grouped = new Map<string, number>();

  sheet.rows.forEach((row) => {
    const date = parseDateValue(row[dateColumn]);
    const value = parseNumber(row[measureColumn]);
    if (!date || value === null) {
      return;
    }

    const period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    grouped.set(period, (grouped.get(period) ?? 0) + value);
  });

  return [...grouped.entries()]
    .map(([period, value]) => ({ period, value }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export function rankByMeasure(sheet: ParsedSheet, dimensionColumn: string, measureColumn: string): RankedValue[] {
  const grouped = new Map<string, number>();

  sheet.rows.forEach((row) => {
    const name = formatValue(row[dimensionColumn]);
    const value = parseNumber(row[measureColumn]);

    if (name === "Missing" || value === null) {
      return;
    }

    grouped.set(name, (grouped.get(name) ?? 0) + value);
  });

  return [...grouped.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

function detectRole(profile: ColumnProfile): BusinessColumnRole | null {
  const normalizedName = normalizeName(profile.name);
  const candidates: BusinessColumnRole[] = [];

  (Object.keys(ROLE_PATTERNS) as BusinessRole[]).forEach((role) => {
    const patternScore = ROLE_PATTERNS[role].reduce((score, pattern) => {
      const normalizedPattern = normalizeName(pattern);
      if (normalizedName === normalizedPattern) {
        return Math.max(score, 0.95);
      }

      if (normalizedName.includes(normalizedPattern)) {
        return Math.max(score, 0.78);
      }

      return score;
    }, 0);

    if (patternScore === 0) {
      return;
    }

    const typeScore = roleTypeScore(role, profile);
    const confidence = Math.min(0.98, patternScore * typeScore);

    if (confidence >= 0.45) {
      candidates.push({
        column: profile.name,
        role,
        confidence,
        reason: `${profile.name} matches ${role} naming and ${profile.type} values.`,
      });
    }
  });

  if (profile.type === "date" && !candidates.some((candidate) => candidate.role === "date")) {
    candidates.push({
      column: profile.name,
      role: "date",
      confidence: 0.74,
      reason: `${profile.name} contains date-like values.`,
    });
  }

  if (candidates.length === 0) {
    return null;
  }

  return candidates.sort((a, b) => b.confidence - a.confidence)[0];
}

function roleTypeScore(role: BusinessRole, profile: ColumnProfile) {
  if (["revenue", "sales", "cost", "profit", "margin", "quantity"].includes(role)) {
    return profile.type === "numeric" ? 1 : 0.55;
  }

  if (role === "date") {
    return profile.type === "date" ? 1 : 0.55;
  }

  if (role === "status") {
    return ["categorical", "boolean", "text"].includes(profile.type) ? 1 : 0.5;
  }

  return ["categorical", "text"].includes(profile.type) ? 1 : 0.5;
}

function sumColumn(rows: DataRow[], column: string) {
  return rows.reduce((sum, row) => sum + (parseNumber(row[column]) ?? 0), 0);
}

function averageConfidence(...roles: BusinessColumnRole[]) {
  return roles.reduce((sum, role) => sum + role.confidence, 0) / roles.length;
}

function dedupeInsights(insights: BusinessInsight[]) {
  const seen = new Set<string>();
  return insights.filter((insight) => {
    if (seen.has(insight.id)) {
      return false;
    }
    seen.add(insight.id);
    return true;
  });
}

function priorityScore(priority: BusinessInsight["priority"]) {
  return priority === "high" ? 3 : priority === "medium" ? 2 : 1;
}

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function titleCase(value: string) {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatNumber(value: number) {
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
