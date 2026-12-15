import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { getTrustLevelDisplay, extractTrustConfig } from "@/lib/trust-levels";
import { MapPin, Settings, Check, X, Trash2, Phone, Mail, Building2, User, Award, MapPinIcon, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import brazilMapImg from "@/assets/brazil-map.png";
import mapPinImg from "@/assets/map-pin.png";

const MAP_W = 820;
const MAP_H = 820;

const BRAZIL_UFS = [
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA",
  "MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN",
  "RO","RR","RS","SC","SE","SP","TO",
] as const;

type UF = typeof BRAZIL_UFS[number];

interface StatePosition {
  x: number;
  y: number;
}

type StatePositions = Partial<Record<UF, StatePosition>>;

// Default approximate positions for states on the 3D brazil map image (820x820)
const DEFAULT_STATE_POSITIONS: StatePositions = {
  AC: { x: 115, y: 380 },
  AL: { x: 660, y: 370 },
  AM: { x: 220, y: 280 },
  AP: { x: 400, y: 160 },
  BA: { x: 590, y: 410 },
  CE: { x: 640, y: 290 },
  DF: { x: 500, y: 450 },
  ES: { x: 600, y: 490 },
  GO: { x: 470, y: 450 },
  MA: { x: 530, y: 270 },
  MG: { x: 540, y: 480 },
  MS: { x: 370, y: 520 },
  MT: { x: 330, y: 400 },
  PA: { x: 380, y: 250 },
  PB: { x: 680, y: 320 },
  PE: { x: 665, y: 340 },
  PI: { x: 580, y: 310 },
  PR: { x: 420, y: 580 },
  RJ: { x: 570, y: 530 },
  RN: { x: 680, y: 300 },
  RO: { x: 210, y: 410 },
  RR: { x: 230, y: 150 },
  RS: { x: 390, y: 650 },
  SC: { x: 430, y: 610 },
  SE: { x: 660, y: 380 },
  SP: { x: 470, y: 540 },
  TO: { x: 460, y: 360 },
};

function getStorageKey(companyId: string) {
  return `brazil-map-states-${companyId}`;
}

function loadStatePositions(companyId: string): StatePositions {
  try {
    const raw = localStorage.getItem(getStorageKey(companyId));
    const saved = raw ? JSON.parse(raw) : {};
    // Merge defaults with saved (saved overrides defaults)
    return { ...DEFAULT_STATE_POSITIONS, ...saved };
  } catch {
    return { ...DEFAULT_STATE_POSITIONS };
  }
}

function saveStatePositions(companyId: string, positions: StatePositions) {
  localStorage.setItem(getStorageKey(companyId), JSON.stringify(positions));
}

// Deterministic jitter based on customer id to keep positions stable
function seededRandom(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  }
  return ((h & 0x7fffffff) % 1000) / 1000;
}

function jitterPosition(base: StatePosition, customerId: string, index: number, total: number): [number, number] {
  const spread = Math.min(30, 10 + total * 1.5);
  const r1 = seededRandom(customerId + "x");
  const r2 = seededRandom(customerId + "y");
  const angle = (r1 * Math.PI * 2);
  const dist = r2 * spread;
  return [base.x + Math.cos(angle) * dist, base.y + Math.sin(angle) * dist];
}

interface CustomerPoint {
  id: string;
  nome: string;
  nivel_confianca: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_cep: string | null;
  vendedor_nome: string | null;
  posvenda_nome: string | null;
  telefone: string | null;
  email: string | null;
  cpf_cnpj: string | null;
  categoria: string | null;
  tipo_loja: string | null;
  responsavel: string | null;
  cargo: string | null;
  razao: string | null;
  observacoes: string | null;
  x: number;
  y: number;
}

const TRUST_COLORS: Record<string, string> = {
  ouro: "#f59e0b",
  prata: "#94a3b8",
  bronze: "#d97706",
};
const DEFAULT_DOT_COLOR = "#3b82f6";

const BrazilMapSVG = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const trustConfig = extractTrustConfig(selectedCompany?.configuracoes);
  const [hoveredCustomer, setHoveredCustomer] = useState<CustomerPoint | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  // Calibration state
  const [calibrating, setCalibrating] = useState(false);
  const [selectedUF, setSelectedUF] = useState<UF>("AC");
  const [statePositions, setStatePositions] = useState<StatePositions>(() =>
    selectedCompany ? loadStatePositions(selectedCompany.id) : {}
  );

  // Zoom & pan state
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: MAP_W, h: MAP_H });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [sheetCustomer, setSheetCustomer] = useState<CustomerPoint | null>(null);
  const isZoomed = viewBox.w < MAP_W || viewBox.h < MAP_H;

  // Drag pin state
  const [draggingPinId, setDraggingPinId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  // Custom pin positions (persisted per company)
  const pinPosKey = selectedCompany?.id ? `brazil-map-pins-${selectedCompany.id}` : null;
  const [customPinPositions, setCustomPinPositions] = useState<Record<string, { x: number; y: number }>>(() => {
    if (!pinPosKey) return {};
    try {
      const raw = localStorage.getItem(pinPosKey);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });

  const handleWheel = useCallback((e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const svgPt = pt.matrixTransform(ctm.inverse());

    const zoomFactor = e.deltaY < 0 ? 0.85 : 1.15;
    const newW = Math.max(200, Math.min(MAP_W, viewBox.w * zoomFactor));
    const newH = Math.max(200, Math.min(MAP_H, viewBox.h * zoomFactor));

    const ratioX = (svgPt.x - viewBox.x) / viewBox.w;
    const ratioY = (svgPt.y - viewBox.y) / viewBox.h;
    const newX = svgPt.x - ratioX * newW;
    const newY = svgPt.y - ratioY * newH;

    setViewBox({ x: newX, y: newY, w: newW, h: newH });
  }, [viewBox]);

  const handleMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (calibrating) return;
    if (e.button !== 0) return;
    // If dragging a pin, don't pan
    if (draggingPinId) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX, y: e.clientY });
  }, [calibrating, draggingPinId]);

  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    // Handle pin dragging
    if (draggingPinId) {
      const svg = e.currentTarget;
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const svgPt = pt.matrixTransform(ctm.inverse());
      setDragPos({ x: svgPt.x, y: svgPt.y });
      return;
    }
    if (!isPanning) return;
    const svg = e.currentTarget;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const scale = ctm.a;
    const dx = (e.clientX - panStart.x) / scale;
    const dy = (e.clientY - panStart.y) / scale;
    setViewBox(prev => ({ ...prev, x: prev.x - dx, y: prev.y - dy }));
    setPanStart({ x: e.clientX, y: e.clientY });
  }, [isPanning, panStart, draggingPinId]);

  const handleMouseUp = useCallback(() => {
    // Save dragged pin position
    if (draggingPinId && dragPos && pinPosKey) {
      const newPositions = { ...customPinPositions, [draggingPinId]: dragPos };
      setCustomPinPositions(newPositions);
      localStorage.setItem(pinPosKey, JSON.stringify(newPositions));
    }
    setIsPanning(false);
    setDraggingPinId(null);
    setDragPos(null);
  }, [draggingPinId, dragPos, pinPosKey, customPinPositions]);

  const handlePinMouseDown = useCallback((e: React.MouseEvent, customerId: string) => {
    e.stopPropagation();
    setDraggingPinId(customerId);
  }, []);

  const resetZoom = useCallback(() => {
    setViewBox({ x: 0, y: 0, w: MAP_W, h: MAP_H });
  }, []);

  // Reload positions when company changes
  const companyId = selectedCompany?.id;
  const [lastCompanyId, setLastCompanyId] = useState(companyId);
  if (companyId && companyId !== lastCompanyId) {
    setLastCompanyId(companyId);
    setStatePositions(loadStatePositions(companyId));
  }

  const { data: rawCustomers = [], isLoading } = useQuery({
    queryKey: ["brazil-map-customers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select(`
          id, nome, nivel_confianca, endereco_cidade, endereco_uf, 
          endereco_rua, endereco_numero, endereco_bairro, endereco_cep,
          telefone, email, cpf_cnpj, categoria, tipo_loja, responsavel, cargo, razao, observacoes,
          vendedor:vendedor_id(id, nome),
          posvenda:posvenda_id(id, nome)
        `)
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true);

      if (error) {
        console.error("Erro ao carregar clientes do mapa:", error);
        throw error;
      }

      return (data || []).map((c: any) => ({
        id: c.id,
        nome: c.nome,
        nivel_confianca: c.nivel_confianca,
        endereco_cidade: c.endereco_cidade,
        endereco_uf: c.endereco_uf,
        endereco_rua: c.endereco_rua,
        endereco_numero: c.endereco_numero,
        endereco_bairro: c.endereco_bairro,
        endereco_cep: c.endereco_cep,
        vendedor_nome: c.vendedor?.nome || null,
        posvenda_nome: c.posvenda?.nome || null,
        telefone: c.telefone,
        email: c.email,
        cpf_cnpj: c.cpf_cnpj,
        categoria: c.categoria,
        tipo_loja: c.tipo_loja,
        responsavel: c.responsavel,
        cargo: c.cargo,
        razao: c.razao,
        observacoes: c.observacoes,
      }));
    },
    enabled: !!companyId,
  });

  // Group customers by UF and assign positions
  const customers: CustomerPoint[] = useMemo(() => {
    const byUF: Record<string, typeof rawCustomers> = {};
    const result: CustomerPoint[] = [];

    for (const c of rawCustomers) {
      const uf = (c.endereco_uf || "").toUpperCase().trim();
      if (!uf) continue;
      if (!byUF[uf]) byUF[uf] = [];
      byUF[uf].push(c);
    }

    for (const [uf, group] of Object.entries(byUF)) {
      const pos = statePositions[uf as UF];
      if (!pos) continue; // state not calibrated, skip
      group.forEach((c, i) => {
        const [x, y] = jitterPosition(pos, c.id, i, group.length);
        result.push({ ...c, x, y });
      });
    }

    return result;
  }, [rawCustomers, statePositions]);

  const configuredCount = Object.keys(statePositions).length;
  const totalWithUF = rawCustomers.filter(c => {
    const uf = (c.endereco_uf || "").toUpperCase().trim();
    return uf && statePositions[uf as UF];
  }).length;

  const handleMapClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!calibrating || !companyId) return;
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const svgPt = pt.matrixTransform(ctm.inverse());
    const x = svgPt.x;
    const y = svgPt.y;

    const newPositions = { ...statePositions, [selectedUF]: { x, y } };
    setStatePositions(newPositions);
    saveStatePositions(companyId, newPositions);
    toast.success(`${selectedUF} posicionado no mapa`);

    // Auto-advance to next unconfigured state
    const nextUF = BRAZIL_UFS.find(uf => uf !== selectedUF && !newPositions[uf]);
    if (nextUF) setSelectedUF(nextUF);
  }, [calibrating, companyId, selectedUF, statePositions]);

  const handleRemoveState = (uf: UF) => {
    if (!companyId) return;
    const newPositions = { ...statePositions };
    delete newPositions[uf];
    setStatePositions(newPositions);
    saveStatePositions(companyId, newPositions);
  };

  const handleDotHover = (c: CustomerPoint, e: React.MouseEvent) => {
    const container = (e.currentTarget as Element).closest(".brazil-map-container");
    if (container) {
      const rect = container.getBoundingClientRect();
      setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    setHoveredCustomer(c);
  };

  return (
    <div className="overflow-hidden">
      {/* Config button */}
      <div className="px-1 py-2 flex items-center justify-end">
        <button
          onClick={() => setCalibrating(!calibrating)}
          className={cn(
            "text-xs px-3 py-1.5 font-medium transition-colors",
            calibrating
              ? "bg-primary text-primary-foreground"
              : isDark
                ? "text-white/60 hover:text-white/90"
                : "text-muted-foreground hover:text-foreground"
          )}
        >
          {calibrating ? <Check className="h-3 w-3 mr-1 inline" /> : <Settings className="h-3 w-3 mr-1 inline" />}
          {calibrating ? "Concluir" : "Configurar Estados"}
        </button>
      </div>

      {/* Calibration bar */}
      {calibrating && (
        <div className={cn("px-2 py-2 flex items-center gap-2 flex-wrap text-xs border-t", theme.border)}>
          <MapPin className="h-3.5 w-3.5 text-blue-400 shrink-0" />
          <span className={theme.textSecondary}>Selecione o estado e clique no mapa:</span>
          <div className="flex flex-wrap gap-1">
            {BRAZIL_UFS.map(uf => {
              const isConfigured = !!statePositions[uf];
              const isSelected = selectedUF === uf;
              return (
                <button
                  key={uf}
                  onClick={() => setSelectedUF(uf)}
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors relative group",
                    isSelected
                      ? "bg-blue-500 text-white"
                      : isConfigured
                        ? isDark ? "bg-emerald-500/20 text-emerald-400" : "bg-emerald-100 text-emerald-700"
                        : isDark ? "bg-white/10 text-white/50 hover:bg-white/20" : "bg-slate-200 text-slate-500 hover:bg-slate-300"
                  )}
                >
                  {uf}
                  {isConfigured && !isSelected && (
                    <span
                      onClick={(e) => { e.stopPropagation(); handleRemoveState(uf); }}
                      className="absolute -top-1 -right-1 hidden group-hover:flex w-3 h-3 items-center justify-center rounded-full bg-red-500 text-white cursor-pointer"
                    >
                      <X className="h-2 w-2" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className={cn("flex items-center justify-center h-[500px]", theme.textSecondary)}>
          Carregando mapa...
        </div>
      ) : (
        <div className="brazil-map-container relative" onMouseLeave={handleMouseUp}>
          {isZoomed && (
            <button
              onClick={resetZoom}
              className={cn(
                "absolute top-2 right-2 z-10 text-xs px-3 py-1.5 font-medium transition-colors",
                isDark ? "text-white/60 hover:text-white/90 bg-white/5" : "text-muted-foreground hover:text-foreground bg-muted/50"
              )}
            >
              Resetar Zoom
            </button>
          )}
          <svg
            viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
            className={cn(
              "w-full h-auto max-h-[600px]",
              calibrating && "cursor-crosshair",
              isPanning && "cursor-grabbing",
              !calibrating && !isPanning && "cursor-grab"
            )}
            style={{ minHeight: 400 }}
            onClick={handleMapClick}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            {/* Brazil map image */}
            <image
              href={brazilMapImg}
              x="0" y="0"
              width={MAP_W} height={MAP_H}
              preserveAspectRatio="xMidYMid meet"
            />

            {/* State markers (calibration dots) */}
            {calibrating && Object.entries(statePositions).map(([uf, pos]) => (
              <g key={`state-${uf}`}>
                <circle cx={pos.x} cy={pos.y} r={14} fill="rgba(59,130,246,0.15)" />
                <circle cx={pos.x} cy={pos.y} r={4} fill="#3b82f6" stroke="white" strokeWidth={1.5} />
                <text
                  x={pos.x}
                  y={pos.y - 10}
                  textAnchor="middle"
                  fill="white"
                  fontSize={9}
                  fontWeight={700}
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}
                >
                  {uf}
                </text>
              </g>
            ))}

            {/* Customer pins */}
            {!calibrating && customers.map((c) => {
              const isDragging = draggingPinId === c.id;
              const isSelected = selectedPinId === c.id;
              const pinW = isSelected || isDragging ? 28 : 18;
              const pinH = isSelected || isDragging ? 36 : 24;
              const customPos = customPinPositions[c.id];
              const baseX = customPos ? customPos.x : c.x;
              const baseY = customPos ? customPos.y : c.y;
              const cx = isDragging && dragPos ? dragPos.x : baseX;
              const cy = isDragging && dragPos ? dragPos.y : baseY;
              const shortName = c.nome.length > 20 ? c.nome.slice(0, 18) + "…" : c.nome;
              return (
                <g key={c.id} style={{ opacity: isDragging ? 0.8 : 1 }}>
                  {/* Name label - only shown when selected */}
                  {isSelected && (
                    <>
                      <rect
                        x={cx - shortName.length * 3.2 - 6}
                        y={cy - pinH - 18}
                        width={shortName.length * 6.4 + 12}
                        height={16}
                        rx={4}
                        fill="rgba(0,0,0,0.75)"
                      />
                      <text
                        x={cx}
                        y={cy - pinH - 6}
                        textAnchor="middle"
                        fill="white"
                        fontSize={9}
                        fontWeight={600}
                        style={{ pointerEvents: "none" }}
                      >
                        {shortName}
                      </text>
                    </>
                  )}
                  <image
                    href={mapPinImg}
                    x={cx - pinW / 2}
                    y={cy - pinH}
                    width={pinW}
                    height={pinH}
                    style={{ cursor: "grab", transition: isDragging ? "none" : "all 0.15s ease" }}
                    onMouseEnter={(e) => !draggingPinId && handleDotHover(c, e)}
                    onMouseLeave={() => !draggingPinId && setHoveredCustomer(null)}
                    onMouseDown={(e) => handlePinMouseDown(e, c.id)}
                    onClick={(e) => { e.stopPropagation(); setSelectedPinId(prev => prev === c.id ? null : c.id); setSheetCustomer(c); }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Tooltip */}
          {hoveredCustomer && !calibrating && (
            <div
              className={cn(
                "absolute pointer-events-none z-50 rounded-lg px-3 py-2 shadow-lg border text-xs max-w-[220px]",
                isDark
                  ? "bg-[#0a0a0a] border-white/10 text-white"
                  : "bg-white border-slate-200 text-slate-900"
              )}
              style={{
                left: tooltipPos.x + 12,
                top: tooltipPos.y - 10,
                transform: "translateY(-100%)",
              }}
            >
              <p className="font-semibold text-sm">{hoveredCustomer.nome}</p>
              {(hoveredCustomer.endereco_cidade || hoveredCustomer.endereco_uf) && (
                <p className={theme.textSecondary}>
                  {[hoveredCustomer.endereco_cidade, hoveredCustomer.endereco_uf]
                    .filter(Boolean)
                    .join(" - ")}
                </p>
              )}
              {hoveredCustomer.vendedor_nome && (
                <p className={theme.textSecondary}>
                  Vendedor: {hoveredCustomer.vendedor_nome}
                </p>
              )}
              {hoveredCustomer.nivel_confianca && (() => {
                const lvl = getTrustLevelDisplay(hoveredCustomer.nivel_confianca, trustConfig);
                return (
                  <p>
                    Confiança:{" "}
                    <span className="font-medium">{lvl.emoji} {lvl.label}</span>
                  </p>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Customer detail sheet */}
      <Sheet open={!!sheetCustomer} onOpenChange={(open) => { if (!open) { setSheetCustomer(null); setSelectedPinId(null); } }}>
        <SheetContent className="w-[360px] sm:w-[400px] overflow-y-auto">
          {sheetCustomer && (
            <>
              <SheetHeader className="pb-4">
                <SheetTitle className="text-lg">{sheetCustomer.nome}</SheetTitle>
                {sheetCustomer.razao && (
                  <p className="text-sm text-muted-foreground">{sheetCustomer.razao}</p>
                )}
              </SheetHeader>

              <div className="space-y-5">
                {/* Trust level badge */}
                {sheetCustomer.nivel_confianca && (() => {
                  const lvl = getTrustLevelDisplay(sheetCustomer.nivel_confianca, trustConfig);
                  return (
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Nível de Confiança:</span>
                      <Badge
                        variant="outline"
                        className={cn("capitalize font-semibold", lvl.badgeClass)}
                      >
                        {lvl.emoji} {lvl.label}
                      </Badge>
                    </div>
                  );
                })()}

                {/* Contact info */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-foreground">Contato</h4>
                  {sheetCustomer.telefone && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="h-3.5 w-3.5" />
                      <span>{sheetCustomer.telefone}</span>
                    </div>
                  )}
                  {sheetCustomer.email && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Mail className="h-3.5 w-3.5" />
                      <span>{sheetCustomer.email}</span>
                    </div>
                  )}
                  {sheetCustomer.cpf_cnpj && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Building2 className="h-3.5 w-3.5" />
                      <span>{sheetCustomer.cpf_cnpj}</span>
                    </div>
                  )}
                </div>

                {/* Location */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-foreground">Localização</h4>
                  <div className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MapPinIcon className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <div>
                      {sheetCustomer.endereco_rua && (
                        <p>{sheetCustomer.endereco_rua}{sheetCustomer.endereco_numero ? `, ${sheetCustomer.endereco_numero}` : ""}</p>
                      )}
                      {sheetCustomer.endereco_bairro && <p>{sheetCustomer.endereco_bairro}</p>}
                      <p>
                        {[sheetCustomer.endereco_cidade, sheetCustomer.endereco_uf].filter(Boolean).join(" - ")}
                        {sheetCustomer.endereco_cep ? ` · ${sheetCustomer.endereco_cep}` : ""}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sales team */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-foreground">Equipe Comercial</h4>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <User className="h-3.5 w-3.5" />
                    <span>Vendedor: <span className="text-foreground font-medium">{sheetCustomer.vendedor_nome || "Não atribuído"}</span></span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <User className="h-3.5 w-3.5" />
                    <span>Pós-Venda: <span className="text-foreground font-medium">{sheetCustomer.posvenda_nome || "Não atribuído"}</span></span>
                  </div>
                </div>

                {/* Additional info */}
                {(sheetCustomer.categoria || sheetCustomer.tipo_loja || sheetCustomer.responsavel || sheetCustomer.cargo) && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-foreground">Informações Adicionais</h4>
                    {sheetCustomer.categoria && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Tag className="h-3.5 w-3.5" />
                        <span>Categoria: <span className="text-foreground">{sheetCustomer.categoria}</span></span>
                      </div>
                    )}
                    {sheetCustomer.tipo_loja && (
                      <p className="text-sm text-muted-foreground">Tipo de Loja: <span className="text-foreground">{sheetCustomer.tipo_loja}</span></p>
                    )}
                    {sheetCustomer.responsavel && (
                      <p className="text-sm text-muted-foreground">Responsável: <span className="text-foreground">{sheetCustomer.responsavel}</span></p>
                    )}
                    {sheetCustomer.cargo && (
                      <p className="text-sm text-muted-foreground">Cargo: <span className="text-foreground">{sheetCustomer.cargo}</span></p>
                    )}
                  </div>
                )}

                {/* Observations */}
                {sheetCustomer.observacoes && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-foreground">Observações</h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{sheetCustomer.observacoes}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default BrazilMapSVG;
