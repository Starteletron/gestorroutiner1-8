import * as XLSX from "xlsx";

export const SERIAL_IMPORT_HEADERS = ["numero_serie"];

export function downloadSerialImportTemplate(productName?: string) {
  const ws = XLSX.utils.aoa_to_sheet([
    SERIAL_IMPORT_HEADERS,
    ["SN-EXEMPLO-001"],
    ["SN-EXEMPLO-002"],
    ["SN-EXEMPLO-003"],
  ]);
  (ws as any)["!cols"] = [{ wch: 32 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Numeros de Serie");
  const safe = (productName || "produto").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
  XLSX.writeFile(wb, `modelo_importacao_sn_${safe}.xlsx`);
}

export async function parseSerialImportFile(file: File): Promise<string[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false });
  if (rows.length === 0) return [];

  // Detect header row
  const firstRow = (rows[0] || []).map((c) => String(c ?? "").trim().toLowerCase());
  const hasHeader = firstRow.some((c) =>
    ["numero_serie", "numero de serie", "sn", "serial", "serial_number"].includes(c)
  );
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const seen = new Set<string>();
  const result: string[] = [];
  for (const row of dataRows) {
    for (const cell of row) {
      const v = String(cell ?? "").trim();
      if (!v) continue;
      const key = v.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(v);
      break; // first non-empty column per row
    }
  }
  return result;
}
