import QRCode from "qrcode";
import { barcodeSvg } from "./labels";

/** Tipos de etiqueta suportados. */
export type LabelTemplateType = "mercadoria" | "posicao";

export type LabelFieldKey =
  | "produto"
  | "sku"
  | "codigo"
  | "fornecedor"
  | "nota"
  | "endereco"
  | "deposito"
  | "quantidade"
  | "data"
  | "texto_livre"
  | "codigo_posicao"
  | "zona"
  | "corredor"
  | "prateleira"
  | "nivel"
  | "lado";

export interface LabelFieldOption {
  key: LabelFieldKey;
  label: string;
}

export const MERCADORIA_FIELDS: LabelFieldOption[] = [
  { key: "produto", label: "Nome do produto" },
  { key: "sku", label: "SKU" },
  { key: "codigo", label: "Código único" },
  { key: "fornecedor", label: "Fornecedor" },
  { key: "nota", label: "Nota fiscal" },
  { key: "endereco", label: "Endereço sugerido" },
  { key: "deposito", label: "Depósito" },
  { key: "quantidade", label: "Quantidade" },
  { key: "data", label: "Data de geração" },
  { key: "texto_livre", label: "Texto livre" },
];

export const POSICAO_FIELDS: LabelFieldOption[] = [
  { key: "codigo_posicao", label: "Código da posição" },
  { key: "deposito", label: "Depósito" },
  { key: "zona", label: "Zona" },
  { key: "corredor", label: "Corredor" },
  { key: "prateleira", label: "Prateleira" },
  { key: "nivel", label: "Nível" },
  { key: "lado", label: "Lado" },
  { key: "texto_livre", label: "Texto livre" },
];

export function fieldsFor(tipo: LabelTemplateType) {
  return tipo === "posicao" ? POSICAO_FIELDS : MERCADORIA_FIELDS;
}

export interface LabelTemplateConfig {
  widthMm: number;
  heightMm: number;
  paddingMm: number;
  orientation: "retrato" | "paisagem";
  header: { enabled: boolean; showCompany: boolean; text: string };
  fields: { key: LabelFieldKey; enabled: boolean }[];
  code: {
    show: boolean;
    type: "barcode" | "qrcode";
    heightMm: number;
    barWidth: number;
    showText: boolean;
  };
  typography: {
    titleSize: number;
    textSize: number;
    titleBold: boolean;
    align: "left" | "center";
  };
  footer: { left: LabelFieldKey | "none"; right: LabelFieldKey | "none" };
  freeText: string;
}

export function defaultConfig(tipo: LabelTemplateType = "mercadoria"): LabelTemplateConfig {
  const fields = fieldsFor(tipo).map((f, i) => ({
    key: f.key,
    enabled: tipo === "posicao" ? i < 4 : ["produto", "sku"].includes(f.key),
  }));
  return {
    widthMm: 50,
    heightMm: 30,
    paddingMm: 1.5,
    orientation: "retrato",
    header: { enabled: false, showCompany: false, text: "" },
    fields,
    code: { show: true, type: "barcode", heightMm: 11, barWidth: 1.3, showText: true },
    typography: { titleSize: 8, textSize: 6, titleBold: true, align: "left" },
    footer:
      tipo === "posicao"
        ? { left: "deposito", right: "none" }
        : { left: "fornecedor", right: "endereco" },
    freeText: "",
  };
}

/** Garante que uma config vinda do banco tenha todos os campos. */
export function normalizeConfig(raw: any, tipo: LabelTemplateType): LabelTemplateConfig {
  const base = defaultConfig(tipo);
  if (!raw || typeof raw !== "object") return base;
  const known = fieldsFor(tipo).map((f) => f.key);
  const incoming = Array.isArray(raw.fields) ? raw.fields.filter((f: any) => known.includes(f?.key)) : [];
  const missing = known
    .filter((k) => !incoming.some((f: any) => f.key === k))
    .map((k) => ({ key: k, enabled: false }));
  return {
    ...base,
    ...raw,
    header: { ...base.header, ...(raw.header || {}) },
    code: { ...base.code, ...(raw.code || {}) },
    typography: { ...base.typography, ...(raw.typography || {}) },
    footer: { ...base.footer, ...(raw.footer || {}) },
    fields: incoming.length ? [...incoming, ...missing] : base.fields,
  };
}

export type LabelData = Partial<Record<LabelFieldKey, string | null | undefined>> & {
  codigo: string;
  empresa?: string | null;
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function codeMarkup(config: LabelTemplateConfig, value: string) {
  if (!config.code.show || !value) return "";
  if (config.code.type === "qrcode") {
    try {
      const svg = await QRCode.toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      const text = config.code.showText
        ? `<div class="codetxt">${escapeHtml(value)}</div>`
        : "";
      return `<div class="code qr">${svg}${text}</div>`;
    } catch {
      return "";
    }
  }
  const svg = barcodeSvg(value, {
    height: Math.max(10, config.code.heightMm * 3),
    width: config.code.barWidth,
    fontSize: config.code.showText ? Math.max(6, config.typography.textSize + 2) : 0,
  });
  return `<div class="code">${svg}</div>`;
}

export function templateCss(config: LabelTemplateConfig) {
  const w = config.orientation === "paisagem" ? config.heightMm : config.widthMm;
  const h = config.orientation === "paisagem" ? config.widthMm : config.heightMm;
  return `
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #fff; color: #000; }
    .etq { width: ${w}mm; height: ${h}mm; padding: ${config.paddingMm}mm; overflow: hidden;
           display: flex; flex-direction: column; justify-content: space-between; gap: 0.5mm;
           text-align: ${config.typography.align}; background: #fff; color: #000; }
    .hdr { font-size: ${Math.max(5, config.typography.textSize)}pt; text-transform: uppercase; letter-spacing: .2px; color: #333;
           border-bottom: .2mm solid #999; padding-bottom: .4mm; }
    .tit { font-size: ${config.typography.titleSize}pt; font-weight: ${config.typography.titleBold ? 700 : 400};
           line-height: 1.1; overflow: hidden; }
    .sub { font-size: ${config.typography.textSize}pt; line-height: 1.15; color: #222; overflow: hidden; }
    .code { display: flex; flex-direction: column; align-items: ${config.typography.align === "center" ? "center" : "flex-start"}; }
    .code svg { max-width: ${w - config.paddingMm * 2}mm; height: ${config.code.heightMm}mm; }
    .code.qr svg { width: ${config.code.heightMm}mm; height: ${config.code.heightMm}mm; }
    .codetxt { font-size: ${Math.max(5, config.typography.textSize)}pt; }
    .foot { display: flex; justify-content: space-between; gap: 2mm; font-size: ${config.typography.textSize}pt; color: #222; }
    .foot span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  `;
}

/** HTML de uma etiqueta (div.etq) já renderizada com os dados. */
export async function renderLabelHtml(config: LabelTemplateConfig, data: LabelData) {
  const value = (data.codigo_posicao as string) || data.codigo || "";
  const enabled = config.fields.filter((f) => f.enabled);
  const valueOf = (key: LabelFieldKey) =>
    key === "texto_livre" ? config.freeText : (data[key] ?? "");

  const [first, ...rest] = enabled;
  const title = first ? String(valueOf(first.key) || "") : "";
  const lines = rest
    .map((f) => String(valueOf(f.key) || ""))
    .filter(Boolean)
    .map((t) => `<div class="sub">${escapeHtml(t)}</div>`)
    .join("");

  const header = config.header.enabled
    ? `<div class="hdr">${escapeHtml([config.header.showCompany ? data.empresa : null, config.header.text].filter(Boolean).join(" · "))}</div>`
    : "";

  const footLeft = config.footer.left !== "none" ? String(valueOf(config.footer.left) || "") : "";
  const footRight = config.footer.right !== "none" ? String(valueOf(config.footer.right) || "") : "";
  const footer =
    footLeft || footRight
      ? `<div class="foot"><span>${escapeHtml(footLeft)}</span><span>${escapeHtml(footRight)}</span></div>`
      : "";

  const code = await codeMarkup(config, value);

  return `<div class="etq">${header}<div>${title ? `<div class="tit">${escapeHtml(title)}</div>` : ""}${lines}</div>${code}${footer}</div>`;
}

/** Abre a janela de impressão com todas as etiquetas usando o modelo informado. */
export async function printLabelsWithTemplate(config: LabelTemplateConfig, list: LabelData[]) {
  if (!list.length) return;
  const parts = await Promise.all(list.map((d) => renderLabelHtml(config, d)));
  const w = config.orientation === "paisagem" ? config.heightMm : config.widthMm;
  const h = config.orientation === "paisagem" ? config.widthMm : config.heightMm;

  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>Etiquetas</title>
  <style>
    @page { size: ${w}mm ${h}mm; margin: 0; }
    ${templateCss(config)}
    .etq { page-break-after: always; }
    .etq:last-child { page-break-after: auto; }
  </style></head><body>${parts.join("")}
  <script>window.onload = function () { window.focus(); window.print(); };<\/script>
  </body></html>`;

  const win = window.open("", "_blank", "width=460,height=640");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function sampleData(tipo: LabelTemplateType): LabelData {
  if (tipo === "posicao") {
    return {
      codigo: "LOC-A-01-03-B",
      codigo_posicao: "LOC-A-01-03-B",
      deposito: "Depósito Central",
      zona: "A",
      corredor: "01",
      prateleira: "03",
      nivel: "2",
      lado: "B",
      empresa: "Minha Empresa",
    };
  }
  return {
    codigo: "ET-260902-K7QX9",
    produto: "Carregador Veicular C7000 Turbo",
    sku: "CRG-C7000",
    fornecedor: "Fornecedor Exemplo LTDA",
    nota: "NF 12345",
    endereco: "LOC-A-01-03-B",
    deposito: "Depósito Central",
    quantidade: "1 UN",
    data: new Date().toLocaleDateString("pt-BR"),
    empresa: "Minha Empresa",
  };
}

/* ------------------------------------------------------------------ */
/* Modelos padrão do sistema (não persistidos)                         */
/* ------------------------------------------------------------------ */

export interface SystemLabelTemplate {
  id: string;
  nome: string;
  tipo: LabelTemplateType;
  descricao: string;
  config: LabelTemplateConfig;
}

function buildConfig(
  tipo: LabelTemplateType,
  enabledKeys: LabelFieldKey[],
  overrides: Partial<LabelTemplateConfig> = {},
): LabelTemplateConfig {
  const base = defaultConfig(tipo);
  const known = fieldsFor(tipo).map((f) => f.key);
  const ordered: { key: LabelFieldKey; enabled: boolean }[] = [
    ...enabledKeys.filter((k) => known.includes(k)).map((k) => ({ key: k, enabled: true })),
    ...known.filter((k) => !enabledKeys.includes(k)).map((k) => ({ key: k, enabled: false })),
  ];
  return {
    ...base,
    ...overrides,
    header: { ...base.header, ...(overrides.header || {}) },
    code: { ...base.code, ...(overrides.code || {}) },
    typography: { ...base.typography, ...(overrides.typography || {}) },
    footer: { ...base.footer, ...(overrides.footer || {}) },
    fields: ordered,
  };
}

export const SYSTEM_TEMPLATES: SystemLabelTemplate[] = [
  {
    id: "sys-merc-50x30",
    nome: "Térmica 50x30 compacta",
    tipo: "mercadoria",
    descricao: "Produto, SKU e código de barras.",
    config: buildConfig("mercadoria", ["produto", "sku"], {
      widthMm: 50,
      heightMm: 30,
      paddingMm: 1.5,
      code: { show: true, type: "barcode", heightMm: 11, barWidth: 1.3, showText: true },
      typography: { titleSize: 8, textSize: 6, titleBold: true, align: "left" },
      footer: { left: "none", right: "none" },
    }),
  },
  {
    id: "sys-merc-60x40",
    nome: "Térmica 60x40 completa",
    tipo: "mercadoria",
    descricao: "Cabeçalho com empresa, produto, SKU, nota e endereço.",
    config: buildConfig("mercadoria", ["produto", "sku", "nota"], {
      widthMm: 60,
      heightMm: 40,
      paddingMm: 2,
      header: { enabled: true, showCompany: true, text: "RECEBIMENTO" },
      code: { show: true, type: "barcode", heightMm: 13, barWidth: 1.4, showText: true },
      typography: { titleSize: 9, textSize: 6.5, titleBold: true, align: "left" },
      footer: { left: "fornecedor", right: "endereco" },
    }),
  },
  {
    id: "sys-merc-100x50",
    nome: "Térmica 100x50 logística",
    tipo: "mercadoria",
    descricao: "Produto em destaque, quantidade e código largo.",
    config: buildConfig("mercadoria", ["produto", "sku", "quantidade"], {
      widthMm: 100,
      heightMm: 50,
      paddingMm: 3,
      header: { enabled: true, showCompany: true, text: "" },
      code: { show: true, type: "barcode", heightMm: 16, barWidth: 2.2, showText: true },
      typography: { titleSize: 14, textSize: 9, titleBold: true, align: "left" },
      footer: { left: "endereco", right: "data" },
    }),
  },
  {
    id: "sys-merc-qr-50x30",
    nome: "QR Code 50x30",
    tipo: "mercadoria",
    descricao: "Produto, SKU e QR Code do código único.",
    config: buildConfig("mercadoria", ["produto", "sku"], {
      widthMm: 50,
      heightMm: 30,
      paddingMm: 1.5,
      code: { show: true, type: "qrcode", heightMm: 14, barWidth: 1.2, showText: false },
      typography: { titleSize: 7.5, textSize: 6, titleBold: true, align: "left" },
      footer: { left: "none", right: "none" },
    }),
  },
  {
    id: "sys-pos-50x30",
    nome: "Posição térmica 50x30",
    tipo: "posicao",
    descricao: "Código da posição em destaque e código de barras.",
    config: buildConfig("posicao", ["codigo_posicao"], {
      widthMm: 50,
      heightMm: 30,
      paddingMm: 1.5,
      code: { show: true, type: "barcode", heightMm: 12, barWidth: 1.3, showText: true },
      typography: { titleSize: 11, textSize: 6, titleBold: true, align: "center" },
      footer: { left: "deposito", right: "none" },
    }),
  },
  {
    id: "sys-pos-100x50",
    nome: "Posição 100x50 corredor",
    tipo: "posicao",
    descricao: "Código gigante centralizado para leitura à distância.",
    config: buildConfig("posicao", ["codigo_posicao", "zona", "corredor"], {
      widthMm: 100,
      heightMm: 50,
      paddingMm: 3,
      code: { show: true, type: "barcode", heightMm: 18, barWidth: 2.4, showText: true },
      typography: { titleSize: 22, textSize: 9, titleBold: true, align: "center" },
      footer: { left: "prateleira", right: "nivel" },
    }),
  },
  {
    id: "sys-pos-qr-40x40",
    nome: "Posição QR 40x40",
    tipo: "posicao",
    descricao: "Código da posição com QR Code quadrado.",
    config: buildConfig("posicao", ["codigo_posicao"], {
      widthMm: 40,
      heightMm: 40,
      paddingMm: 2,
      code: { show: true, type: "qrcode", heightMm: 20, barWidth: 1.2, showText: false },
      typography: { titleSize: 9, textSize: 6, titleBold: true, align: "center" },
      footer: { left: "deposito", right: "none" },
    }),
  },
];

export function systemTemplatesFor(tipo: LabelTemplateType) {
  return SYSTEM_TEMPLATES.filter((t) => t.tipo === tipo);
}
