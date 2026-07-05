import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { DataRow, ParsedSheet, ParsedWorkbook, RawValue } from "../types";

const EXCEL_EXTENSIONS = new Set(["xlsx", "xls", "xlsm", "xlsb", "ods"]);
const DELIMITED_EXTENSIONS = new Set(["csv", "tsv"]);
const MAX_FILE_BYTES = 40 * 1024 * 1024;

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
    const sheet = parseDelimitedText(text, extension === "tsv" ? "\t" : undefined);

    return {
      fileName: file.name,
      fileType: extension,
      sheets: [sheet],
      activeSheetName: sheet.name,
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    cellDates: true,
    cellNF: false,
    cellStyles: false,
    dense: true,
  });

  const sheets = workbook.SheetNames.map((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: null,
      blankrows: false,
      raw: true,
    });

    return rowsToSheet(matrix, sheetName);
  });

  const nonEmptySheets = sheets.length > 0 ? sheets : [emptySheet("Sheet 1")];

  return {
    fileName: file.name,
    fileType: extension,
    sheets: nonEmptySheets,
    activeSheetName: nonEmptySheets[0].name,
  };
}

function parseDelimitedText(text: string, delimiter?: string): ParsedSheet {
  const result = Papa.parse<string[]>(text, {
    delimiter,
    skipEmptyLines: "greedy",
  });

  if (result.errors.some((error) => error.type === "Delimiter")) {
    throw new Error("The file could not be parsed as a table.");
  }

  return rowsToSheet(result.data, "Uploaded data");
}

function rowsToSheet(matrix: unknown[][], name: string): ParsedSheet {
  const headerIndex = matrix.findIndex((row) => row.some((cell) => !isBlank(cell)));

  if (headerIndex === -1) {
    return emptySheet(name);
  }

  const dataRows = matrix.slice(headerIndex + 1).filter((row) => row.some((cell) => !isBlank(cell)));
  const widestRow = Math.max(matrix[headerIndex].length, ...dataRows.map((row) => row.length), 0);
  const rawHeaders = Array.from({ length: widestRow }, (_, index) => matrix[headerIndex][index]);
  const columns = normalizeHeaders(rawHeaders);

  const rows: DataRow[] = dataRows.map((row) => {
    return columns.reduce<DataRow>((record, column, index) => {
      record[column] = normalizeCell(row[index]);
      return record;
    }, {});
  });

  return {
    name,
    columns,
    rows,
    rowCount: rows.length,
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

function normalizeCell(value: unknown): RawValue {
  if (value === undefined || value === null) {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).trim();
  return normalized.length === 0 ? null : normalized;
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || String(value).trim().length === 0;
}

function emptySheet(name: string): ParsedSheet {
  return {
    name,
    columns: [],
    rows: [],
    rowCount: 0,
  };
}

function getExtension(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}
