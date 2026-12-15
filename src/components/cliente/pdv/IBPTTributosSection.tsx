import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Loader2, RefreshCw, Search, FileSearch, History, AlertTriangle, ShieldCheck } from "lucide-react";

interface Props {
  productId?: string;
  companyId: string;
  ncm?: string;
  origem?: number;
  valorUnitario?: number;
  unidade?: string;
  gtin?: string;
  /** dispara consulta automática quando os dados fiscais relevantes mudam */
  autoConsulta?: boolean;
}

interface IbptData {
  ncm: string | null;
  uf: string | null;
  ex_code: string | null;
  descricao: string | null;
  nacional_percent: number;
  importado_percent: number;
  estadual_percent: number;
  municipal_percent: number;
  federal_percent_aplicado: number;
  total_percent: number;
  valor_unitario: number;
  valor_aproximado: number;
  valor_federal: number;
  valor_estadual: number;
  valor_municipal: number;
  origem_aplicada: string | null;
  fonte: string | null;
  chave: string | null;
  versao: string | null;
  vigencia_inicio: string | null;
  vigencia_fim: string | null;
  ultima_consulta_at: string | null;
}

const brl = (n: number) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${(n || 0).toFixed(2).replace(".", ",")}%`;
const fmtDate = (v?: string | null) => (v ? new Date(`${v}T00:00:00`).toLocaleDateString("pt-BR") : "—");
const fmtDateTime = (v?: string | null) => (v ? new Date(v).toLocaleString("pt-BR") : "—");

export function IBPTTributosSection({
  productId,
  companyId,
  ncm,
  origem = 0,
  valorUnitario = 0,
  autoConsulta = true,
}: Props) {
  const { theme, isDark } = useClientThemeClasses();
  const [data, setData] = useState<IbptData | null>(null);
  const [loading, setLoading] = useState(false);
  const [exCode, setExCode] = useState("0");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [lastPayload, setLastPayload] = useState<any>(null);
  const autoKeyRef = useRef<string>("");

  const load = useCallback(async () => {
    if (!productId) return;
    const { data: row } = await supabase
      .from("product_ibpt_data")
      .select("*")
      .eq("product_id", productId)
      .maybeSingle();
    if (row) {
      setData(row as unknown as IbptData);
      setExCode((row as any).ex_code || "0");
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  const consultar = useCallback(
    async (silent = false) => {
      if (!productId) {
        if (!silent) toast.error("Salve o produto antes de consultar o IBPT.");
        return;
      }
      setLoading(true);
      const { data: res, error } = await supabase.functions.invoke("ibpt-integration", {
        body: {
          action: "query",
          product_id: productId,
          company_id: companyId,
          ncm,
          origem,
          valor_unitario: valorUnitario,
          ex_code: exCode || "0",
        },
      });
      setLoading(false);
      if (error) {
        if (!silent) toast.error("A API do IBPT está temporariamente indisponível.");
        return;
      }
      const payload = res as any;
      if (!payload?.ok) {
        if (!silent) toast.error(payload?.message || "Não foi possível consultar o IBPT.");
        return;
      }
      setData(payload.data as IbptData);
      if (!silent) toast.success("Tributos aproximados atualizados.");
    },
    [productId, companyId, ncm, origem, valorUnitario, exCode],
  );

  // Consulta automática quando dados relevantes mudam ou vigência vencida
  useEffect(() => {
    if (!autoConsulta || !productId || !ncm) return;
    const key = `${productId}|${companyId}|${ncm}|${origem}|${valorUnitario}|${exCode}`;
    if (autoKeyRef.current === key) return;
    const vencida = data?.vigencia_fim ? new Date(`${data.vigencia_fim}T00:00:00`).getTime() < Date.now() : false;
    const mudou = !!data && (data.ncm !== String(ncm) || Number(data.valor_unitario) !== Number(valorUnitario) || (data.ex_code || "0") !== (exCode || "0"));
    if (!data || mudou || vencida) {
      autoKeyRef.current = key;
      const t = setTimeout(() => void consultar(true), 900);
      return () => clearTimeout(t);
    }
    autoKeyRef.current = key;
  }, [autoConsulta, productId, companyId, ncm, origem, valorUnitario, exCode, data, consultar]);

  const openDetails = async () => {
    if (productId) {
      const { data: rows } = await supabase
        .from("product_ibpt_query_history")
        .select("*")
        .eq("product_id", productId)
        .order("created_at", { ascending: false })
        .limit(1);
      setLastPayload(rows?.[0] ?? null);
    }
    setDetailsOpen(true);
  };

  const openHistory = async () => {
    if (productId) {
      const { data: rows } = await supabase
        .from("product_ibpt_query_history")
        .select("*")
        .eq("product_id", productId)
        .order("created_at", { ascending: false })
        .limit(50);
      setHistory(rows || []);
    }
    setHistoryOpen(true);
  };

  const vigenciaFim = data?.vigencia_fim ? new Date(`${data.vigencia_fim}T00:00:00`) : null;
  const vencida = vigenciaFim ? vigenciaFim.getTime() < Date.now() : false;
  const proxima = vigenciaFim && !vencida ? vigenciaFim.getTime() - Date.now() < 15 * 24 * 60 * 60 * 1000 : false;

  return (
    <div className={cn("space-y-4 border-t pt-4", theme.border)}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h4 className={cn("text-sm font-semibold", theme.textPrimary)}>Tributos aproximados – IBPT</h4>
          <p className={cn("text-[11px]", theme.textSecondary)}>Valores informativos de carga tributária por NCM.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Label className={cn("text-[11px]", theme.textSecondary)}>EX</Label>
            <Input
              value={exCode}
              onChange={(e) => setExCode(e.target.value.replace(/\D/g, "").slice(0, 3))}
              className={cn("h-8 w-16", theme.inputBg, theme.border, theme.textPrimary)}
            />
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void consultar()} disabled={loading}>
            {loading ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : data ? <RefreshCw className="h-3.5 w-3.5 mr-1" /> : <Search className="h-3.5 w-3.5 mr-1" />}
            {data ? "Atualizar tributos" : "Consultar IBPT"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openDetails}>
            <FileSearch className="h-3.5 w-3.5 mr-1" /> Ver detalhes da consulta
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={openHistory}>
            <History className="h-3.5 w-3.5 mr-1" /> Consultar histórico
          </Button>
        </div>
      </div>

      {!data ? (
        <p className={cn("text-xs py-4", theme.textSecondary)}>
          Nenhuma consulta realizada. Informe o NCM do produto e clique em “Consultar IBPT”.
        </p>
      ) : (
        <div className="space-y-4">
          <div>
            <p className={cn("text-[11px] uppercase tracking-wide", theme.textSecondary)}>Valor aproximado dos tributos</p>
            <p className={cn("text-2xl font-bold tabular-nums", theme.textPrimary)}>{brl(data.valor_aproximado)}</p>
            <p className={cn("text-xs", theme.textSecondary)}>
              Percentual total aproximado: {pct(data.total_percent)} · Origem utilizada: {data.origem_aplicada || "Nacional"}
            </p>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className={cn("text-left", theme.textSecondary)}>
                <th className="font-normal text-[11px] uppercase py-1">Composição</th>
                <th className="font-normal text-[11px] uppercase py-1 text-right">Percentual</th>
                <th className="font-normal text-[11px] uppercase py-1 text-right">Valor aproximado</th>
              </tr>
            </thead>
            <tbody className={theme.textPrimary}>
              <Row label="Federal" p={data.federal_percent_aplicado} v={data.valor_federal} theme={theme} />
              <Row label="Estadual" p={data.estadual_percent} v={data.valor_estadual} theme={theme} />
              <Row label="Municipal" p={data.municipal_percent} v={data.valor_municipal} theme={theme} />
              <tr className={cn("border-t font-semibold", theme.border)}>
                <td className="py-1.5">Total</td>
                <td className="py-1.5 text-right tabular-nums">{pct(data.total_percent)}</td>
                <td className="py-1.5 text-right tabular-nums">{brl(data.valor_aproximado)}</td>
              </tr>
            </tbody>
          </table>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Info label="NCM consultado" value={data.ncm || "—"} theme={theme} />
            <Info label="UF" value={data.uf || "—"} theme={theme} />
            <Info label="Código EX" value={data.ex_code || "0"} theme={theme} />
            <Info label="Descrição IBPT" value={data.descricao || "—"} theme={theme} />
            <Info label="Fonte" value={data.fonte || "IBPT"} theme={theme} />
            <Info label="Versão" value={data.versao || "—"} theme={theme} />
            <Info label="Chave" value={data.chave || "—"} theme={theme} />
            <Info label="Vigência" value={`${fmtDate(data.vigencia_inicio)} até ${fmtDate(data.vigencia_fim)}`} theme={theme} />
            <Info label="Última atualização" value={fmtDateTime(data.ultima_consulta_at)} theme={theme} />
          </div>

          {vigenciaFim && (
            <div
              className={cn(
                "flex items-center gap-2 text-xs",
                vencida ? "text-red-500" : proxima ? (isDark ? "text-amber-400" : "text-amber-600") : (isDark ? "text-emerald-400" : "text-emerald-600"),
              )}
            >
              {vencida || proxima ? <AlertTriangle className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              {vencida
                ? "Tabela IBPT vencida. Atualize os dados tributários."
                : proxima
                  ? "A tabela IBPT utilizada está próxima do vencimento."
                  : "Tabela IBPT vigente"}
            </div>
          )}

          <p className={cn("text-[11px] leading-relaxed", theme.textSecondary)}>
            Os valores apresentados são estimativas de carga tributária fornecidas pelo IBPT para fins de transparência
            fiscal. Eles não representam os impostos efetivamente calculados ou recolhidos nesta operação.
          </p>
        </div>
      )}

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className={cn("max-w-2xl", theme.cardBg, theme.border)}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>Detalhes da consulta IBPT</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-[60vh] overflow-auto">
            <div>
              <p className={cn("text-[11px] uppercase", theme.textSecondary)}>Dados enviados</p>
              <pre className={cn("text-[11px] p-2 rounded overflow-auto", theme.mutedBg, theme.textPrimary)}>
                {JSON.stringify(lastPayload?.request_payload ?? {}, null, 2)}
              </pre>
            </div>
            <div>
              <p className={cn("text-[11px] uppercase", theme.textSecondary)}>Retorno do IBPT</p>
              <pre className={cn("text-[11px] p-2 rounded overflow-auto", theme.mutedBg, theme.textPrimary)}>
                {JSON.stringify(lastPayload?.response_payload ?? {}, null, 2)}
              </pre>
            </div>
            <p className={cn("text-[11px]", theme.textSecondary)}>O token da API nunca é exibido nem enviado ao navegador.</p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className={cn("max-w-4xl", theme.cardBg, theme.border)}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>Histórico de consultas IBPT</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-xs">
              <thead className={cn("sticky top-0", theme.tableHeaderBg, theme.textSecondary)}>
                <tr>
                  <th className="text-left p-2 font-normal">Data</th>
                  <th className="text-left p-2 font-normal">NCM / UF</th>
                  <th className="text-left p-2 font-normal">Origem</th>
                  <th className="text-right p-2 font-normal">Valor unit.</th>
                  <th className="text-right p-2 font-normal">Total %</th>
                  <th className="text-right p-2 font-normal">Valor aprox.</th>
                  <th className="text-left p-2 font-normal">Versão</th>
                  <th className="text-left p-2 font-normal">Resultado</th>
                </tr>
              </thead>
              <tbody className={theme.textPrimary}>
                {history.length === 0 && (
                  <tr><td colSpan={8} className={cn("p-4 text-center", theme.textSecondary)}>Nenhuma consulta registrada.</td></tr>
                )}
                {history.map((h) => (
                  <tr key={h.id} className={cn("border-t", theme.borderSubtle)}>
                    <td className="p-2 whitespace-nowrap">{fmtDateTime(h.created_at)}</td>
                    <td className="p-2">{h.ncm || "—"} / {h.uf || "—"}</td>
                    <td className="p-2">{h.origem_aplicada || "—"}</td>
                    <td className="p-2 text-right tabular-nums">{brl(Number(h.valor_unitario || 0))}</td>
                    <td className="p-2 text-right tabular-nums">{h.total_percent != null ? pct(Number(h.total_percent)) : "—"}</td>
                    <td className="p-2 text-right tabular-nums">{h.valor_aproximado != null ? brl(Number(h.valor_aproximado)) : "—"}</td>
                    <td className="p-2">{h.versao || "—"}</td>
                    <td className={cn("p-2", h.sucesso ? "" : "text-red-500")}>{h.sucesso ? "Sucesso" : h.erro_mensagem || "Erro"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, p, v, theme }: { label: string; p: number; v: number; theme: any }) {
  return (
    <tr className={cn("border-t", theme.borderSubtle)}>
      <td className="py-1.5">{label}</td>
      <td className="py-1.5 text-right tabular-nums">{pct(p)}</td>
      <td className="py-1.5 text-right tabular-nums">{brl(v)}</td>
    </tr>
  );
}

function Info({ label, value, theme }: { label: string; value: string; theme: any }) {
  return (
    <div className="min-w-0">
      <p className={cn("text-[11px] uppercase tracking-wide", theme.textSecondary)}>{label}</p>
      <p className={cn("text-xs truncate", theme.textPrimary)} title={value}>{value}</p>
    </div>
  );
}

/** Texto pronto para informações complementares da NF-e (uso futuro). */
export function buildIbptComplementaryInfo(d: IbptData | null, quantidade = 1): string {
  if (!d) return "";
  const f = (n: number) => brl((n || 0) * quantidade);
  return `Valor aproximado dos tributos: ${f(d.valor_aproximado)}, sendo ${f(d.valor_federal)} federais, ${f(
    d.valor_estadual,
  )} estaduais e ${f(d.valor_municipal)} municipais. Fonte: IBPT. Versão: ${d.versao ?? "-"}.`;
}
