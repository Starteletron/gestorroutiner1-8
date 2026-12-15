import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { renderLabelHtml, templateCss, type LabelData, type LabelTemplateConfig } from "./labelTemplate";

interface Props {
  config: LabelTemplateConfig;
  data: LabelData;
  /** Escala de exibição (1 = tamanho real). "fit" ajusta à largura disponível. */
  scale?: number | "fit";
  /** Escala máxima quando em modo "fit". */
  maxScale?: number;
  className?: string;
}

const MM_TO_PX = 96 / 25.4;

/** Pré-visualização da etiqueta em iframe isolado, sem cortes. */
export default function LabelPreview({ config, data, scale = "fit", maxScale = 2.5, className }: Props) {
  const [html, setHtml] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);

  useEffect(() => {
    let alive = true;
    renderLabelHtml(config, data).then((body) => {
      if (!alive) return;
      setHtml(`<!doctype html><html><head><meta charset="utf-8"><style>${templateCss(config)}
        html,body{margin:0;padding:0;overflow:hidden;}</style></head><body>${body}</body></html>`);
    });
    return () => {
      alive = false;
    };
  }, [config, data]);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setAvailable(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const w = config.orientation === "paisagem" ? config.heightMm : config.widthMm;
  const h = config.orientation === "paisagem" ? config.widthMm : config.heightMm;
  const pxW = w * MM_TO_PX;
  const pxH = h * MM_TO_PX;

  const fitScale = available > 0 ? Math.min(maxScale, Math.max(0.3, available / pxW)) : 1;
  const finalScale = scale === "fit" ? fitScale : scale;

  return (
    <div ref={wrapRef} className={className ?? "w-full overflow-x-auto"}>
      <div
        className="inline-block border border-border p-2"
        style={{
          backgroundImage:
            "linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%, transparent 75%, hsl(var(--muted)) 75%), linear-gradient(45deg, hsl(var(--muted)) 25%, transparent 25%, transparent 75%, hsl(var(--muted)) 75%)",
          backgroundSize: "12px 12px",
          backgroundPosition: "0 0, 6px 6px",
        }}
      >
        <div
          style={{
            width: Math.ceil(pxW * finalScale),
            height: Math.ceil(pxH * finalScale),
            position: "relative",
            background: "#fff",
            boxShadow: "0 0 0 1px rgba(0,0,0,.25)",
          }}
        >
          <iframe
            title="Pré-visualização da etiqueta"
            srcDoc={html}
            scrolling="no"
            style={{
              width: pxW,
              height: pxH,
              border: "0",
              display: "block",
              transform: `scale(${finalScale})`,
              transformOrigin: "top left",
              background: "#fff",
            }}
          />
        </div>
      </div>
    </div>
  );
}
