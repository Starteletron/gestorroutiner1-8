/**
 * Converte um gráfico Recharts (SVG dentro de um container) em PNG (dataURL),
 * sem depender de bibliotecas externas como html2canvas.
 */
export async function chartToPng(
  container: HTMLElement | null,
  opts: { scale?: number; background?: string } = {}
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!container) return null;
  const svg = container.querySelector("svg");
  if (!svg) return null;

  const scale = opts.scale ?? 2;
  const background = opts.background ?? "#ffffff";

  const rect = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || Number(svg.getAttribute("width")) || 600));
  const height = Math.max(1, Math.round(rect.height || Number(svg.getAttribute("height")) || 300));

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);

  // Garante cor de texto/eixos legível no PNG (o app pode estar em dark mode)
  const luminance = (color: string) => {
    const m = color.match(/(\d+(?:\.\d+)?)/g);
    if (!m || m.length < 3) return 0;
    const [r, g, b] = m.map(Number);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  };

  clone.querySelectorAll("text").forEach((t) => {
    const el = t as SVGTextElement;
    const computed = window.getComputedStyle(el);
    const fill = el.getAttribute("fill") || computed.fill || "";
    // fundo do PNG é claro: qualquer texto claro vira cinza escuro
    if (!fill || fill === "none" || luminance(fill) > 0.55) {
      el.setAttribute("fill", "#374151");
    }
    el.setAttribute("font-family", "Helvetica, Arial, sans-serif");
  });

  clone.querySelectorAll("line, path.recharts-cartesian-axis-line, .recharts-cartesian-grid line").forEach((n) => {
    const el = n as SVGElement;
    const stroke = el.getAttribute("stroke") || window.getComputedStyle(el).stroke || "";
    if (stroke && stroke !== "none" && luminance(stroke) > 0.6) {
      el.setAttribute("stroke", "#cbd5e1");
    }
  });


  const svgString = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

  const img = new Image();
  img.crossOrigin = "anonymous";
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
  if (!loaded) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return { dataUrl: canvas.toDataURL("image/png"), width, height };
}
