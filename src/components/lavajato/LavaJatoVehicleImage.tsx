import carro from "@/assets/lavajato/carro.webp.asset.json";
import moto from "@/assets/lavajato/moto.webp.asset.json";
import suv from "@/assets/lavajato/suv.webp.asset.json";
import caminhonete from "@/assets/lavajato/caminhonete.webp.asset.json";
import van from "@/assets/lavajato/van.webp.asset.json";
import caminhao from "@/assets/lavajato/caminhao.webp.asset.json";
import item from "@/assets/lavajato/item.webp.asset.json";
import { cn } from "@/lib/utils";
import { WashKind, washKindLabel } from "@/lib/lavajato-vehicle-types";

const images: Record<WashKind, string> = {
  carro: carro.url, moto: moto.url, suv: suv.url, caminhonete: caminhonete.url,
  van: van.url, caminhao: caminhao.url, item: item.url,
};

/** Imagem que identifica o que está sendo lavado: tipo do veículo ou item avulso. */
/** Use `decorative` quando o nome já aparece em texto ao lado da imagem. */
export default function LavaJatoVehicleImage({ kind, className, decorative }: { kind: WashKind; className?: string; decorative?: boolean }) {
  return (
    <img
      src={images[kind]}
      alt={decorative ? "" : washKindLabel(kind)}
      loading="lazy"
      className={cn("h-14 w-14 shrink-0 rounded-2xl border border-border bg-muted object-cover", className)}
    />
  );
}
