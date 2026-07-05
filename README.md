# Spreadsheet Business Insights Dashboard

A browser-based React application that lets users upload Excel, CSV, TSV, or spreadsheet-style files and automatically generates a business insight dashboard.

The app runs entirely in the browser. Uploaded files are analyzed locally and are not sent to any backend server.

## Features

- Upload `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`, `.csv`, and `.tsv` files
- Multi-sheet Excel support
- Automatic column type detection
- Business role detection for fields like revenue, sales, cost, profit, product, customer, region, category, and date
- Automatic business insights
- KPI cards
- Trend charts
- Top performer charts
- Distribution charts
- Category frequency charts
- Correlation analysis
- Missing data and data-quality checks
- Data preview table
- Fully client-side processing

## Tech Stack

- React
- TypeScript
- Vite
- Recharts
- PapaParse
- SheetJS

## Getting Started

Install dependencies:

```bash
npm install