import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { FileText, FileCode2, Upload, Truck, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyId?: string;
  separation: any | null;
  isDark?: boolean;
  onDone?: () => void;
}

const nowLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

function parseNfeXml(text: string) {
  try {
    const doc = new DOMParser().parseFromString(text, "text/xml");
    const pick = (tag: string) => doc.getElementsByTagName(tag)[0]?.textContent?.trim() || "";
    const chave =
      doc.getElementsByTagName("infNFe")[0]?.getAttribute("Id")?.replace(/^NFe/i, "") ||
      pick("chNFe") ||
      "";
    return {
      numero: pick("nNF"),
      valor: pick("vNF"),
      emissao: pick("dhEmi") || pick("dEmi"),
      cliente: doc.getElementsByTagName("dest")[0]?.getElementsByTagName("xNome")[0]?.textContent?.trim() || "",
      chave,
    };
  } catch {
    return null;
  }
}

export function ExpedirSeparacaoDialog({ open, onOpenChange, companyId, separation, isDark, onDone }: Props) {
  const queryClient = useQueryClient();
  const xmlRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);

  const [xmlUrl, setXmlUrl] = useState<string | null>(null);
  const [xmlName, setXmlName] = useState<string>("");
  const [xmlContent, setXmlContent] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string>("");
  const [uploading, setUploading] = useState<"xml" | "pdf" | null>(null);

  const [numeroNota, setNumeroNota] = useState("");
  const [valorNota, setValorNota] = useState("");
  const [chave, setChave] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [observacao, setObservacao] = useState("");
  const [expedidoEm, setExpedidoEm] = useState(nowLocal());

  useEffect(() => {
    if (open) {
      setXmlUrl(null); setXmlName(""); setXmlContent(null);
      setPdfUrl(null); setPdfName("");
      setNumeroNota(""); setValorNota(""); setChave("");
      setClienteNome(separation?.destination || "");
      setObservacao("");
      setExpedidoEm(nowLocal());
    }
  }, [open, separation?.id, separation?.destination]);

  const uploadFile = async (file: File, kind: "xml" | "pdf") => {
    if (!companyId) { toast.error("Empresa não identificada"); return; }
    if (file.size > 20 * 1024 * 1024) { toast.error("Arquivo excede 20MB"); return; }
    setUploading(kind);
    try {
      const ext = kind === "xml" ? "xml" : "pdf";
      const path = `${companyId}/expeditions/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("company-documents")
        .upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || (kind === "xml" ? "application/xml" : "application/pdf") });
      if (upErr) throw upErr;
      const { data, error } = await supabase.storage
        .from("company-documents")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (error) throw error;

      if (kind === "xml") {
        setXmlUrl(data?.signedUrl || null);
        setXmlName(file.name);
        const text = await file.text();
        setXmlContent(text);
        const parsed = parseNfeXml(text);
        if (parsed) {
          if (parsed.numero) setNumeroNota(parsed.numero);
          if (parsed.valor) setValorNota(parsed.valor);
          if (parsed.chave) setChave(parsed.chave);
          if (parsed.cliente) setClienteNome((prev) => prev || parsed.cliente);
          if (parsed.emissao) {
            const d = new Date(parsed.emissao);
            if (!isNaN(d.getTime())) {
              d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
              setExpedidoEm(d.toISOString().slice(0, 16));
            }
          }
          toast.success("Dados da NF lidos do XML");
        }
      } else {
        setPdfUrl(data?.signedUrl || null);
        setPdfName(file.name);
      }
    } catch (e: any) {
      toast.error(e?.message || "Erro no upload");
    } finally {
      setUploading(null);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (!companyId || !separation) throw new Error("Separação inválida");
      if (!xmlUrl || !pdfUrl) throw new Error("Anexe o XML e o PDF da nota fiscal");
      if (!numeroNota.trim()) throw new Error("Informe o número da nota fiscal");

      const { data: { user } } = await supabase.auth.getUser();

      const { data: exp, error: expErr } = await supabase
        .from("warehouse_expeditions")
        .insert({
          company_id: companyId,
          numero_nota: numeroNota.trim(),
          valor_nota: valorNota ? Number(String(valorNota).replace(",", ".")) : null,
          valor_venda: valorNota ? Number(String(valorNota).replace(",", ".")) : null,
          status: "expedido",
          baixa_estoque: false,
          cliente_nome: clienteNome || separation.destination || null,
          observacao: [observacao, `Origem: separação "${separation.title}"`, chave ? `Chave: ${chave}` : null]
            .filter(Boolean)
            .join(" · "),
          nota_fiscal_url: pdfUrl,
          nota_fiscal_xml_url: xmlUrl,
          xml_venda: xmlContent,
          data_venda: new Date(expedidoEm).toISOString(),
          acao_em: new Date(expedidoEm).toISOString(),
          source_scope: separation.source_scope || "ambas",
          source_branch_id: separation.source_branch_id || null,
          warehouse_order_id: separation.warehouse_order_id || null,
          issuer_company_id:
            (separation.items || []).find((i: any) => i.source_company_id)?.source_company_id || companyId,
          created_by: user?.id || null,
        })
        .select("id")
        .single();
      if (expErr) throw expErr;

      const items = (separation.items || []).filter((i: any) => i.product_id);
      if (items.length > 0) {
        const { error: itemErr } = await supabase.from("warehouse_expedition_items").insert(
          items.map((i: any) => ({
            expedition_id: exp.id,
            product_id: i.product_id,
            product_name: i.product_name,
            sku: i.product_sku || null,
            quantity: i.quantity,
            serial_number_ids: i.serial_number_ids?.length ? i.serial_number_ids : null,
            source_company_id: i.source_company_id || null,
            order_item_id: i.order_item_id || null,
            kit_action: i.kit_action || null,
            source_kit_instance_id: i.source_kit_instance_id || null,
            kit_replacement_serial_id: i.kit_replacement_serial_id || null,
            separado: true,
          })),
        );
        if (itemErr) throw itemErr;
      }

      const { error: sepErr } = await supabase
        .from("warehouse_separations")
        .update({ status: "expedido", expedited_at: new Date(expedidoEm).toISOString() })
        .eq("id", separation.id);
      if (sepErr) throw sepErr;

      return exp.id;
    },
    onSuccess: () => {
      toast.success("Separação expedida — o estoque será baixado na aba Expedição de NF");
      queryClient.invalidateQueries({ queryKey: ["separacao-drafts"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-expeditions"] });
      onOpenChange(false);
      onDone?.();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao expedir"),
  });

  const ready = !!xmlUrl && !!pdfUrl && !!numeroNota.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-2xl max-h-[92vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-blue-400" />
            Expedir separação
          </DialogTitle>
          <DialogDescription className={isDark ? "text-slate-400" : ""}>
            Anexe o XML e o PDF da nota fiscal. O registro vai para a aba <strong>Expedição de NF</strong> e o estoque
            só é baixado lá, no botão de baixa.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={cn("rounded-xl border p-3 space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200")}>
              <div className="flex items-center gap-2 text-sm font-medium">
                <FileCode2 className="h-4 w-4 text-emerald-400" /> XML da NF <span className="text-red-400">*</span>
              </div>
              <input ref={xmlRef} type="file" accept=".xml,text/xml,application/xml" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f, "xml"); e.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" className="w-full gap-2" disabled={uploading !== null}
                onClick={() => xmlRef.current?.click()}>
                {uploading === "xml" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {xmlUrl ? "Substituir XML" : "Anexar XML"}
              </Button>
              {xmlUrl && (
                <p className="text-xs text-emerald-400 flex items-center gap-1 truncate">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {xmlName}
                </p>
              )}
            </div>

            <div className={cn("rounded-xl border p-3 space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200")}>
              <div className="flex items-center gap-2 text-sm font-medium">
                <FileText className="h-4 w-4 text-blue-400" /> PDF / DANFE <span className="text-red-400">*</span>
              </div>
              <input ref={pdfRef} type="file" accept="application/pdf,.pdf" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f, "pdf"); e.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" className="w-full gap-2" disabled={uploading !== null}
                onClick={() => pdfRef.current?.click()}>
                {uploading === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {pdfUrl ? "Substituir PDF" : "Anexar PDF"}
              </Button>
              {pdfUrl && (
                <p className="text-xs text-blue-400 flex items-center gap-1 truncate">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {pdfName}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Número da NF *</Label>
              <Input value={numeroNota} onChange={(e) => setNumeroNota(e.target.value)}
                className={cn("h-9", isDark && "bg-white/5 border-white/20 text-white")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Valor da NF</Label>
              <Input value={valorNota} onChange={(e) => setValorNota(e.target.value)} placeholder="0,00"
                className={cn("h-9", isDark && "bg-white/5 border-white/20 text-white")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Data/hora da expedição</Label>
              <Input type="datetime-local" value={expedidoEm} onChange={(e) => setExpedidoEm(e.target.value)}
                className={cn("h-9", isDark && "bg-white/5 border-white/20 text-white")} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente / destino</Label>
              <Input value={clienteNome} onChange={(e) => setClienteNome(e.target.value)}
                className={cn("h-9", isDark && "bg-white/5 border-white/20 text-white")} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Chave de acesso</Label>
              <Input value={chave} onChange={(e) => setChave(e.target.value)} placeholder="Preenchida pelo XML"
                className={cn("h-9 font-mono text-xs", isDark && "bg-white/5 border-white/20 text-white")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Observação</Label>
            <Textarea value={observacao} onChange={(e) => setObservacao(e.target.value)}
              className={cn("min-h-[70px] text-sm", isDark && "bg-white/5 border-white/20 text-white")} />
          </div>

          <div className={cn("flex items-start gap-2 rounded-lg border p-3 text-xs",
            isDark ? "border-amber-500/20 bg-amber-500/5 text-amber-200" : "border-amber-200 bg-amber-50 text-amber-800")}>
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Esta ação <strong>não baixa o estoque</strong>. A baixa é feita na aba Expedição de NF, no botão de baixa
              de estoque, mantendo a conferência de números de série e kits.
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => mutation.mutate()} disabled={!ready || mutation.isPending} className="gap-2">
            {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
            Confirmar expedição
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ExpedirSeparacaoDialog;
