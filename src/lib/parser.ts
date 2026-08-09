import type { DataRow, ParsedSheet, ParsedWorkbook, RawValue } from "../types";

const EXCEL_EXTENSIONS = new Set(["xlsx", "xls", "xlsm", "xlsb", "ods"]);
const DELIMITED_EXTENSIONS = new Set(["csv", "tsv"]);
const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_ANALYSIS_ROWS = 50000;
const MAX_ANALYSIS_COLUMNS = 150;
const MAX_CELL_TEXT_LENGTH = 500;

export async function parseFile(file: File): Promise<ParsedWorkbook> {
  const extension = getExtension(file.name);

  if (!extension || (!EXCEL_EXTENSIONS.has(extension) && !DELIMITED_EXTENSIONS.has(extension))) {
    throw new Error("Unsupported file type. Upload an Excel, CSV, or TSV file.");
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error("This browser version supports files up to 40 MB.");
  }

  if (DELIMITED_EXTENSIONS.has(extension)) {
    const text = await file.text();
    const sheet = await parseDelimitedText(text, extension === "tsv" ? "\t" : undefined);

    return {
      fileName: file.name,
      fileType: extension,
      sheets: [sheet],
      activeSheetName: sheet.name,
      warnings: sheet.warnings,
    };
  }

  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    cellDates: true,
    cellNF: false,
    cellStyles: false,
    dense: true,
  });

  const sheets = workbook.SheetNames.map((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    const sheetWarnings: string[] = [];
    const range = getLimitedWorksheetRange(worksheet["!ref"], XLSX, sheetWarnings);
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: null,
      blankrows: false,
      raw: true,
      range,
    });

    return rowsToSheet(matrix, sheetName, sheetWarnings);
  });

  const nonEmptySheets = sheets.length > 0 ? sheets : [emptySheet("Sheet 1")];
  const warnings = [...new Set(nonEmptySheets.flatMap((sheet) => sheet.warnings))];

  return {
    fileName: file.name,
    fileType: extension,
    sheets: nonEmptySheets,
    activeSheetName: nonEmptySheets[0].name,
    warnings,
  };
}

async function parseDelimitedText(text: string, delimiter?: string): Promise<ParsedSheet> {
  const Papa = (await import("papaparse")).default;
  const result = Papa.parse<string[]>(text, {
    delimiter,
    skipEmptyLines: "greedy",
    preview: MAX_ANALYSIS_ROWS + 2,
  });
  const warnings: string[] = [];

  if (result.errors.some((error) => error.type === "Delimiter")) {
    throw new Error("The file could not be parsed as a table.");
  }

  if (result.data.length >= MAX_ANALYSIS_ROWS + 2) {
    warnings.push(`Only the first ${MAX_ANALYSIS_ROWS.toLocaleString()} rows were analyzed for speed.`);
  }

  return rowsToSheet(result.data, "Uploaded data", warnings);
}

function rowsToSheet(matrix: unknown[][], name: string, baseWarnings: string[] = []): ParsedSheet {
  const warnings = [...baseWarnings];
  const headerIndex = matrix.findIndex((row) => row.some((cell) => !isBlank(cell)));

  if (headerIndex === -1) {
    return emptySheet(name, warnings);
  }

  const allDataRows = matrix.slice(headerIndex + 1).filter((row) => row.some((cell) => !isBlank(cell)));
  const dataRows = allDataRows.slice(0, MAX_ANALYSIS_ROWS);
  const widestRow = Math.max(matrix[headerIndex].length, ...dataRows.map((row) => row.length), 0);
  const columnCount = Math.min(widestRow, MAX_ANALYSIS_COLUMNS);
  const rawHeaders = Array.from({ length: columnCount }, (_, index) => matrix[headerIndex][index]);
  const columns = normalizeHeaders(rawHeaders);
  let truncatedCellCount = 0;

  if (allDataRows.length > MAX_ANALYSIS_ROWS) {
    warnings.push(`Only the first ${MAX_ANALYSIS_ROWS.toLocaleString()} rows were analyzed for speed.`);
  }

  if (widestRow > MAX_ANALYSIS_COLUMNS) {
    warnings.push(`Only the first ${MAX_ANALYSIS_COLUMNS.toLocaleString()} columns were analyzed for browser stability.`);
  }

  const rows: DataRow[] = dataRows.map((row) => {
    return columns.reduce<DataRow>((record, column, index) => {
      const normalized = normalizeCell(row[index]);
      record[column] = normalized.value;
      if (normalized.truncated) {
        truncatedCellCount += 1;
      }
      return record;
    }, {});
  });

  if (truncatedCellCount > 0) {
    warnings.push(`${truncatedCellCount.toLocaleString()} very long text cells were shortened in the preview.`);
  }

  return {
    name,
    columns,
    rows,
    rowCount: rows.length,
    warnings,
  };
}

function normalizeHeaders(headers: unknown[]): string[] {
  const seen = new Map<string, number>();

  return headers.map((header, index) => {
    const base = String(header ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .replace(/[\r\n]+/g, " ");
    const fallback = base || `Column ${index + 1}`;
    const key = fallback.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);

    return count === 0 ? fallback : `${fallback} ${count + 1}`;
  });
}

function normalizeCell(value: unknown): { value: RawValue; truncated: boolean } {
  if (value === undefined || value === null) {
    return { value: null, truncated: false };
  }

  if (value instanceof Date) {
    return { value: Number.isNaN(value.getTime()) ? null : value, truncated: false };
  }

  if (typeof value === "number") {
    return { value: Number.isFinite(value) ? value : null, truncated: false };
  }

  if (typeof value === "boolean") {
    return { value, truncated: false };
  }

  const normalized = String(value).trim();
  if (normalized.length === 0) {
    return { value: null, truncated: false };
  }

  if (normalized.length > MAX_CELL_TEXT_LENGTH) {
    return { value: `${normalized.slice(0, MAX_CELL_TEXT_LENGTH)}...`, truncated: true };
  }

  return { value: normalized, truncated: false };
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || String(value).trim().length === 0;
}

function emptySheet(name: string, warnings: string[] = []): ParsedSheet {
  return {
    name,
    columns: [],
    rows: [],
    rowCount: 0,
    warnings,
  };
}

function getExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function getLimitedWorksheetRange(
  ref: string | undefined,
  XLSX: typeof import("xlsx"),
  warnings: string[],
): string | undefined {
  if (!ref) {
    return undefined;
  }

  const range = XLSX.utils.decode_range(ref);
  const originalRows = range.e.r - range.s.r + 1;
  const originalColumns = range.e.c - range.s.c + 1;

  if (originalRows > MAX_ANALYSIS_ROWS + 1) {
    warnings.push(`Only the first ${MAX_ANALYSIS_ROWS.toLocaleString()} rows were analyzed for speed.`);
    range.e.r = range.s.r + MAX_ANALYSIS_ROWS;
  }

  if (originalColumns > MAX_ANALYSIS_COLUMNS) {
    warnings.push(`Only the first ${MAX_ANALYSIS_COLUMNS.toLocaleString()} columns were analyzed for browser stability.`);
    range.e.c = range.s.c + MAX_ANALYSIS_COLUMNS - 1;
  }

  return XLSX.utils.encode_range(range);
}
