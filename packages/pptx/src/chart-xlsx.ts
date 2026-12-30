import type { ChartElement } from "@negar/core";
import { strToU8, zipSync } from "fflate";
import { escapeXml, fixedZipDate, XML_HEADER } from "./xml.ts";

export const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const PACKAGE_REL_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/package";

/** Convert a 0-based column index to Excel column letters (0 -> A, 25 -> Z, 26 -> AA). */
export function excelColumnLetter(colIdx: number): string {
  let n = colIdx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/**
 * Build a minimal, deterministic, ECMA-376 valid `.xlsx` workbook embedded inside a PPTX chart
 * so PowerPoint's "Edit Data" opens the chart's real backing spreadsheet.
 * Zero new dependencies — reuses `fflate` already used by `@negar/pptx`.
 */
export function buildChartWorkbookXlsx(chart: ChartElement): Uint8Array {
  const rowsXml: string[] = [];

  // Row 1: header row (A1 empty or category header, B1.. series names)
  const headerCells: string[] = [
    `<c r="A1" t="inlineStr"><is><t>Category</t></is></c>`,
    ...chart.series.map((s, sIdx) => {
      const col = excelColumnLetter(sIdx + 1);
      return `<c r="${col}1" t="inlineStr"><is><t>${escapeXml(s.name)}</t></is></c>`;
    }),
  ];
  rowsXml.push(`<row r="1">${headerCells.join("")}</row>`);

  // Rows 2..N+1: category labels in col A, numeric values in cols B..
  for (let rIdx = 0; rIdx < chart.categories.length; rIdx += 1) {
    const excelRow = rIdx + 2;
    const cat = chart.categories[rIdx] ?? "";
    const cells: string[] = [
      `<c r="A${excelRow}" t="inlineStr"><is><t>${escapeXml(cat)}</t></is></c>`,
      ...chart.series.map((s, sIdx) => {
        const col = excelColumnLetter(sIdx + 1);
        const val = s.values[rIdx] ?? 0;
        return `<c r="${col}${excelRow}"><v>${val}</v></c>`;
      }),
    ];
    rowsXml.push(`<row r="${excelRow}">${cells.join("")}</row>`);
  }

  const lastCol = excelColumnLetter(chart.series.length);
  const lastRow = chart.categories.length + 1;

  const contentTypesXml =
    `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const rootRelsXml =
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `${XML_HEADER}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `${XML_HEADER}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
    `</styleSheet>`;

  const sheet1Xml =
    `${XML_HEADER}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<dimension ref="A1:${lastCol}${lastRow}"/>` +
    `<sheetViews><sheetView workbookViewId="0"/></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"/>` +
    `<sheetData>${rowsXml.join("")}</sheetData>` +
    `</worksheet>`;

  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypesXml),
    "_rels/.rels": strToU8(rootRelsXml),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelsXml),
    "xl/styles.xml": strToU8(stylesXml),
    "xl/workbook.xml": strToU8(workbookXml),
    "xl/worksheets/sheet1.xml": strToU8(sheet1Xml),
  };

  return zipSync(files, { level: 6, mtime: fixedZipDate() });
}
