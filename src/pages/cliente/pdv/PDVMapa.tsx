import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { getAllTrustLevels, getTrustLevelDisplay, extractTrustConfig } from "@/lib/trust-levels";

// Fix default marker icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const makeIcon = (color: string) =>
  new L.DivIcon({
    className: "",
    html: `<div style="
      width:14px;height:14px;border-radius:50%;
      background:${color};border:2px solid white;
      box-shadow:0 1px 4px rgba(0,0,0,.4);
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -10],
  });

const ICONS: Record<string, L.DivIcon> = {
  ouro: makeIcon("#f59e0b"),
  prata: makeIcon("#94a3b8"),
  bronze: makeIcon("#d97706"),
  default: makeIcon("#3b82f6"),
};

/**
 * Normalize raw coordinate strings from the database into [lat, lng].
 * Formats seen:
 *  "-397513,-4447476"
 *  "-6768244226843230,-4300779125397310"
 *  "-5824134408,-461594644660592"
 */
function parseCoordinates(raw: string): [number, number] | null {
  if (!raw) return null;
  const parts = raw.split(",").map((s) => s.trim());
  if (parts.length !== 2) return null;

  let lat = Number(parts[0]);
  let lng = Number(parts[1]);
  if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) return null;

  // Normalize lat into [-34, 6]
  lat = normalizeValue(lat, -34, 6);
  // Normalize lng into [-74, -34]
  lng = normalizeValue(lng, -74, -34);

  if (lat === null || lng === null) return null;
  return [lat, lng];
}

function normalizeValue(val: number, min: number, max: number): number | null {
  // Already valid
  if (val >= min && val <= max) return val;

  const absVal = Math.abs(val);
  const sign = val < 0 ? -1 : 1;

  // Try dividing by powers of 10
  let v = absVal;
  for (let i = 0; i < 20 && v > Math.max(Math.abs(min), Math.abs(max)); i++) {
    v /= 10;
  }
  const result = sign * v;
  if (result >= min && result <= max) return Math.round(result * 1e6) / 1e6;
  return null;
}

interface Customer {
  id: string;
  nome: string;
  coordenadas: string | null;
  nivel_confianca: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  vendedor_nome?: string | null;
}

const PDVMapa = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const trustConfig = extractTrustConfig(selectedCompany?.configuracoes);
  const trustLevels = getAllTrustLevels(trustConfig);

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ["pdv-customers-map", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select(`
          id, nome, coordenadas, nivel_confianca,
          endereco_cidade, endereco_uf,
          vendedor:company_members!pdv_customers_vendedor_id_fkey(user_id, profiles:profiles!company_members_user_id_fkey(full_name))
        `)
        .eq("company_id", selectedCompany!.id)
        .not("coordenadas", "is", null)
        .eq("ativo", true);

      if (error) throw error;

      return (data || []).map((c: any) => ({
        id: c.id,
        nome: c.nome,
        coordenadas: c.coordenadas,
        nivel_confianca: c.nivel_confianca,
        endereco_cidade: c.endereco_cidade,
        endereco_uf: c.endereco_uf,
        vendedor_nome: c.vendedor?.profiles?.full_name || null,
      })) as Customer[];
    },
    enabled: !!selectedCompany?.id,
  });

  const markers = customers
    .map((c) => {
      const coords = parseCoordinates(c.coordenadas || "");
      if (!coords) return null;
      return { ...c, lat: coords[0], lng: coords[1] };
    })
    .filter(Boolean) as (Customer & { lat: number; lng: number })[];

  const tileUrl = isDark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

  return (
    <div className={cn("rounded-xl border overflow-hidden", theme.border, theme.cardBg)}>
      <div className={cn("px-4 py-3 border-b flex items-center justify-between", theme.border)}>
        <div>
          <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>
            Mapa de Clientes
          </h3>
          <p className={cn("text-xs", theme.textSecondary)}>
            {markers.length} cliente{markers.length !== 1 ? "s" : ""} com localização
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          {trustLevels.map((lvl) => (
            <span key={lvl.key} className={cn("flex items-center gap-1", theme.textSecondary)}>
              <span
                className="inline-block w-2.5 h-2.5 rounded-full border border-white/50"
                style={{ background: lvl.key === "ouro" ? "#f59e0b" : lvl.key === "prata" ? "#94a3b8" : "#d97706" }}
              />
              {lvl.emoji} {lvl.label}
            </span>
          ))}
          <span className={cn("flex items-center gap-1", theme.textSecondary)}>
            <span
              className="inline-block w-2.5 h-2.5 rounded-full border border-white/50"
              style={{ background: "#3b82f6" }}
            />
            Outros
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className={cn("flex items-center justify-center h-[500px]", theme.textSecondary)}>
          Carregando mapa...
        </div>
      ) : (
        <MapContainer
          center={[-14.2, -51.9]}
          zoom={4}
          style={{ height: 500, width: "100%" }}
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
            url={tileUrl}
          />
          {markers.map((m) => {
            const nivel = (m.nivel_confianca || "").toLowerCase();
            const icon = ICONS[nivel] || ICONS.default;
            return (
              <Marker key={m.id} position={[m.lat, m.lng]} icon={icon}>
                <Popup>
                  <div className="text-sm space-y-1 min-w-[160px]">
                    <p className="font-semibold">{m.nome}</p>
                    {(m.endereco_cidade || m.endereco_uf) && (
                      <p className="text-xs text-gray-500">
                        {[m.endereco_cidade, m.endereco_uf].filter(Boolean).join(" - ")}
                      </p>
                    )}
                    {m.vendedor_nome && (
                      <p className="text-xs text-gray-500">Vendedor: {m.vendedor_nome}</p>
                    )}
                    {m.nivel_confianca && (() => {
                      const lvl = getTrustLevelDisplay(m.nivel_confianca, trustConfig);
                      return (
                        <p className="text-xs">
                          Confiança: <span className="font-medium">{lvl.emoji} {lvl.label}</span>
                        </p>
                      );
                    })()}
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      )}
    </div>
  );
};

export default PDVMapa;
