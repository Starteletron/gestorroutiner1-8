import JsBarcode from "jsbarcode";

/** Situações possíveis de uma etiqueta de recebimento. */
export type LabelStatus = "pendente" | "recebida" | "armazenada" | "cancelada";

export const LABEL_STATUS_LABEL: Record<LabelStatus, string> = {
  pendente: "Pendente",
  recebida: "Recebida",
  armazenada: "Armazenada",
  cancelada: "Cancelada",
};

export const LABEL_STATUS_CLASS: Record<LabelStatus, string> = {
  pendente: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  recebida: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  armazenada: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  cancelada: "bg-destructive/10 text-destructive border-destructive/30",
};

/** Metadados de exibição por situação. */
export const LABEL_STATUS: Record<LabelStatus, { label: string; className: string }> = {
  pendente: { label: LABEL_STATUS_LABEL.pendente, className: LABEL_STATUS_CLASS.pendente },
  recebida: { label: LABEL_STATUS_LABEL.recebida, className: LABEL_STATUS_CLASS.recebida },
  armazenada: { label: LABEL_STATUS_LABEL.armazenada, className: LABEL_STATUS_CLASS.armazenada },
  cancelada: { label: LABEL_STATUS_LABEL.cancelada, className: LABEL_STATUS_CLASS.cancelada },
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChunk(size: number) {
  let out = "";
  const buf = new Uint32Array(size);
  crypto.getRandomValues(buf);
  for (let i = 0; i < size; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

/** Código único da etiqueta: ET-AAMMDD-XXXX */
export function generateLabelCode(): string {
  const d = new Date();
  const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `ET-${stamp}-${randomChunk(5)}`;
}

/** Código da posição de estoque a partir dos campos informados. */
export function buildLocationCode(parts: {
  zona?: string | null;
  corredor?: string | null;
  prateleira?: string | null;
  nivel?: string | null;
  lado?: string | null;
}): string {
  const chunks = [parts.zona, parts.corredor, parts.prateleira, parts.nivel, parts.lado]
    .map((p) => String(p ?? "").trim().toUpperCase().replace(/\s+/g, ""))
    .filter(Boolean);
  return chunks.length ? `LOC-${chunks.join("-")}` : "";
}

export function describeLocation(loc: any | null | undefined): string {
  if (!loc) return "—";
  const parts = [
    loc.zona && `Zona ${loc.zona}`,
    loc.corredor && `Corredor ${loc.corredor}`,
    loc.prateleira && `Prateleira ${loc.prateleira}`,
    loc.nivel && `Nível ${loc.nivel}`,
    loc.lado && `Lado ${loc.lado}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : loc.codigo || "—";
}

/** Gera o SVG (string) de um código de barras Code128. */
export function barcodeSvg(value: string, opts?: { height?: number; width?: number; fontSize?: number }): string {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, value, {
      format: "CODE128",
      height: opts?.height ?? 34,
      width: opts?.width ?? 1.4,
      margin: 0,
      displayValue: true,
      fontSize: opts?.fontSize ?? 11,
      textMargin: 1,
    });
  } catch {
    return "";
  }
  return new XMLSerializer().serializeToString(svg);
}

export interface PrintableLabel {
  codigo: string;
  titulo: string;
  linha1?: string | null;
  linha2?: string | null;
  linha3?: string | null;
}

/**
 * Impressão térmica 50x30mm — uma etiqueta por página.
 * Abre uma janela dedicada com folha de estilo @page 50mm x 30mm.
 */
export function printThermalLabels(labels: PrintableLabel[]) {
  if (!labels.length) return;
  const body = labels
    .map((l) => {
      const svg = barcodeSvg(l.codigo, { height: 30, width: 1.3, fontSize: 10 });
      return `
        <div class="etq">
          <div class="tit">${escapeHtml(l.titulo)}</div>
          ${l.linha1 ? `<div class="sub">${escapeHtml(l.linha1)}</div>` : ""}
          <div class="bar">${svg}</div>
          <div class="foot">
            <span>${escapeHtml(l.linha2 || "")}</span>
            <span>${escapeHtml(l.linha3 || "")}</span>
          </div>
        </div>`;
    })
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>Etiquetas</title>
  <style>
    @page { size: 50mm 30mm; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
    .etq { width: 50mm; height: 30mm; padding: 1.2mm 1.5mm; page-break-after: always;
           display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
    .etq:last-child { page-break-after: auto; }
    .tit { font-size: 8pt; font-weight: 700; line-height: 1.1; max-height: 6mm; overflow: hidden; }
    .sub { font-size: 6pt; color: #333; line-height: 1.1; max-height: 3mm; overflow: hidden; }
    .bar { display: flex; justify-content: center; }
    .bar svg { max-width: 46mm; height: 11mm; }
    .foot { display: flex; justify-content: space-between; font-size: 6pt; color: #222; gap: 2mm; }
    .foot span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  </style></head><body>${body}
  <script>window.onload = function () { window.focus(); window.print(); };<\/script>
  </body></html>`;

  const win = window.open("", "_blank", "width=420,height=620");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function escapeHtml(value: string) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
