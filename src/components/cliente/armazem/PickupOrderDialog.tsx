import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardList, Car, FileCheck, Send, Upload, User, X, ShieldCheck, IdCard, MapPin, Building2, Package, FileSignature, UserCheck, Sparkles, FileText, Paperclip, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import jsPDF from "jspdf";

export type PickupDialogStep = "form" | "upload";

export interface PickupOrderDialogGroup {
  order_number: string | null;
  customer: { nome?: string | null; email?: string | null; cpf_cnpj?: string | null } | null;
  items: any[];
  total: number;
  forma_pagamento: string;
  forma_entrega: string | null;
  created_at: string;
  comprovante_url?: string | null;
  observacao?: string | null;
  nota_fiscal_url?: string | null;
}

interface PickupOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderGroup: PickupOrderDialogGroup | null;
  company: any | null;
  initialStep?: PickupDialogStep;
  onCompleted?: () => void;
}

const PickupOrderDialog = ({
  open,
  onOpenChange,
  orderGroup,
  company,
  initialStep = "form",
  onCompleted,
}: PickupOrderDialogProps) => {
  const queryClient = useQueryClient();
  const signedDocInputRef = useRef<HTMLInputElement>(null);

  const [pickupAutorizante, setPickupAutorizante] = useState("");
  const [pickupAutorizanteCpf, setPickupAutorizanteCpf] = useState("");
  const [pickupRecebedor, setPickupRecebedor] = useState("");
  const [pickupRecebedorCpf, setPickupRecebedorCpf] = useState("");
  const [pickupLocalRetirada, setPickupLocalRetirada] = useState("");
  const [pickupDestinatarioNome, setPickupDestinatarioNome] = useState("");
  const [pickupDestinatarioCnpjCpf, setPickupDestinatarioCnpjCpf] = useState("");
  const [pickupDescricaoMercadoria, setPickupDescricaoMercadoria] = useState("");
  const [pickupPlaca, setPickupPlaca] = useState("");
  const [pickupCorVeiculo, setPickupCorVeiculo] = useState("");
  const [pickupModeloVeiculo, setPickupModeloVeiculo] = useState("");
  const [pickupResponsavelVenda, setPickupResponsavelVenda] = useState("");
  const [localComprovanteUrl, setLocalComprovanteUrl] = useState<string | null>(null);
  const [localInvoiceUrl, setLocalInvoiceUrl] = useState<string | null>(null);
  const [pickupStep, setPickupStep] = useState<PickupDialogStep>(initialStep);
  const [pickupSignedFile, setPickupSignedFile] = useState<File | null>(null);
  const [savingPickup, setSavingPickup] = useState(false);
  const [uploadingSignedDoc, setUploadingSignedDoc] = useState(false);
  const [sendingPickupEmail, setSendingPickupEmail] = useState(false);

  const companyId = orderGroup?.items?.[0]?.company_id as string | undefined;
  const orderNumber = orderGroup?.order_number || "";

  const { data: sellers = [] } = useQuery({
    queryKey: ["pickup-dialog-sellers", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao, role_cliente")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return (data || []).filter(
        (m: any) => m.funcao === "vendedor" || m.role_cliente === "cliente_pdv"
      );
    },
    enabled: !!companyId && open,
  });

  const formatCpf = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 14);
    if (digits.length <= 11) {
      if (digits.length <= 3) return digits;
      if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
      if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
      return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
    } else {
      // CNPJ
      if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
      return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
    }
  };

  // Pre-fill from data the customer submitted on the storefront (if any)
  const customerSubmitted = orderGroup?.items?.[0] || null;
  const customerProvidedRecebedor = customerSubmitted?.retirada_recebedor_nome || "";
  const customerProvidedRecebedorCpf = customerSubmitted?.retirada_recebedor_cpf || "";
  const customerProvidedPlaca = customerSubmitted?.retirada_veiculo_placa || "";
  const customerProvidedModelo = customerSubmitted?.retirada_veiculo_modelo || "";
  const customerProvidedCor = customerSubmitted?.retirada_veiculo_cor || "";
  const hasCustomerData = Boolean(customerProvidedRecebedor || customerProvidedRecebedorCpf);

  const customerName = orderGroup?.customer?.nome || "";
  const customerDoc = orderGroup?.customer?.cpf_cnpj || "";

  useEffect(() => {
    setPickupAutorizante("");
    setPickupAutorizanteCpf("");
    setPickupRecebedor(customerProvidedRecebedor || customerName);
    setPickupRecebedorCpf(formatCpf(customerProvidedRecebedorCpf || customerDoc || ""));
    setPickupLocalRetirada("");
    setPickupDestinatarioNome(customerName);
    setPickupDestinatarioCnpjCpf(customerDoc);
    setPickupDescricaoMercadoria("");
    setPickupPlaca(customerProvidedPlaca);
    setPickupCorVeiculo(customerProvidedCor);
    setPickupModeloVeiculo(customerProvidedModelo);
    setPickupResponsavelVenda("");
    setLocalComprovanteUrl(orderGroup?.comprovante_url || null);
    setLocalInvoiceUrl(orderGroup?.nota_fiscal_url || null);
    setPickupStep(initialStep);
    setPickupSignedFile(null);
    setSavingPickup(false);
    setUploadingSignedDoc(false);
    setSendingPickupEmail(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialStep, orderGroup?.order_number, open]);

  const refreshRelatedData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["store-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["pickup-authorizations-pending"] }),
      queryClient.invalidateQueries({ queryKey: ["warehouse-pickup-delivery-status"] }),
      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] }),
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] }),
    ]);
  };

  const handleCreatePickupOrder = async () => {
    if (!orderGroup || !companyId) {
      toast.error("Pedido inválido para retirada.");
      return;
    }

    if (!pickupAutorizante.trim()) {
      toast.error("Informe quem autoriza a retirada.");
      return;
    }
    if (!pickupAutorizanteCpf.trim()) {
      toast.error("Informe o CPF de quem autoriza.");
      return;
    }
    if (!pickupRecebedor.trim()) {
      toast.error("Informe quem vai retirar o produto.");
      return;
    }
    if (!pickupRecebedorCpf.trim()) {
      toast.error("Informe o CPF de quem retira.");
      return;
    }
    if (!pickupDestinatarioNome.trim()) {
      toast.error("Informe o destinatário.");
      return;
    }
    if (!pickupResponsavelVenda.trim()) {
      toast.error("Informe o responsável pela venda.");
      return;
    }

    setSavingPickup(true);

    try {
      const { data: linkedSales } = await supabase
        .from("sales")
        .select("id")
        .eq("company_id", companyId)
        .eq("tipo_venda", "site")
        .ilike("notes", `%${orderNumber}%`);

      if (linkedSales && linkedSales.length > 0) {
        const saleIds = linkedSales.map((sale: any) => sale.id);
        const { data: deliveries } = await supabase
          .from("pdv_deliveries")
          .select("id")
          .in("sale_id", saleIds);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const now = new Date().toISOString();

        if (deliveries && deliveries.length > 0) {
          for (const delivery of deliveries) {
            await supabase
              .from("pdv_deliveries")
              .update({
                retirada_recebedor_nome: pickupRecebedor.trim(),
                retirada_placa_veiculo: pickupPlaca.trim() || null,
                retirada_cor_veiculo: pickupCorVeiculo.trim() || null,
                retirada_modelo_veiculo: pickupModeloVeiculo.trim() || null,
                retirada_responsavel_venda: pickupResponsavelVenda.trim(),
                retirada_ordem_criada_em: now,
                retirada_ordem_criada_por: user?.id || null,
                status: "pendente",
              } as any)
              .eq("id", delivery.id);

            await supabase.from("pdv_delivery_history" as any).insert({
              delivery_id: delivery.id,
              status: "ordem_retirada",
              observacao: `Ordem de retirada criada. Recebedor: ${pickupRecebedor.trim()} (CPF: ${pickupRecebedorCpf.trim()})${pickupPlaca.trim() ? ` | Veículo: ${pickupModeloVeiculo.trim()} ${pickupCorVeiculo.trim()} - ${pickupPlaca.trim()}` : ""} | Vendedor: ${pickupResponsavelVenda.trim()}`,
              created_by: user?.id || null,
            });
          }
        }
      }

      const orderIds = orderGroup.items.map((item: any) => item.id);
      const { error: storeOrderError } = await supabase
        .from("store_orders")
        .update({ retirada_ordem_criada: true } as any)
        .in("id", orderIds);

      if (storeOrderError) throw storeOrderError;

      const supplierName = company?.razao_social || company?.nome_fantasia || "Fornecedor";
      const todayStr = format(new Date(), "dd/MM/yyyy");
      const cityUf = [company?.endereco_cidade, company?.endereco_uf].filter(Boolean).join(" - ") || "Local";
      const itemsDesc =
        pickupDescricaoMercadoria.trim() ||
        orderGroup.items
          .map((item: any) => `${item.quantidade || 1} un. de ${item.produto_nome || "Produto"}`)
          .join(", ");

      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 20;
      const contentWidth = pageWidth - margin * 2;
      let y = 30;

      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.text("AUTORIZAÇÃO DE RETIRADA", pageWidth / 2, y, { align: "center" });
      y += 15;

      doc.setDrawColor(0);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageWidth - margin, y);
      y += 12;

      doc.setFontSize(12);
      doc.setFont("helvetica", "normal");

      const bodyText = `Eu, ${pickupAutorizante.trim()}, portador(a) do CPF nº ${pickupAutorizanteCpf.trim()}, autorizo o(a) Sr.(a) ${pickupRecebedor.trim()}, portador(a) do CPF nº ${pickupRecebedorCpf.trim()}, a retirar a mercadoria${pickupLocalRetirada.trim() ? ` na ${pickupLocalRetirada.trim()}` : ""}, destinada a ${pickupDestinatarioNome.trim()}${pickupDestinatarioCnpjCpf.trim() ? `, inscrita no CNPJ/CPF ${pickupDestinatarioCnpjCpf.trim()}` : ""}, referente à compra de ${itemsDesc}, cujo fornecedor é a ${supplierName}.`;

      const lines = doc.splitTextToSize(bodyText, contentWidth);
      doc.text(lines, margin, y);
      y += lines.length * 7 + 10;

      if (pickupModeloVeiculo.trim() || pickupCorVeiculo.trim() || pickupPlaca.trim()) {
        doc.setFont("helvetica", "bold");
        doc.text("Dados do veículo utilizado para retirada da mercadoria:", margin, y);
        y += 8;
        doc.setFont("helvetica", "normal");
        if (pickupModeloVeiculo.trim()) {
          doc.text(`Modelo: ${pickupModeloVeiculo.trim()}`, margin, y);
          y += 7;
        }
        if (pickupCorVeiculo.trim()) {
          doc.text(`Cor: ${pickupCorVeiculo.trim()}`, margin, y);
          y += 7;
        }
        if (pickupPlaca.trim()) {
          doc.text(`Placa: ${pickupPlaca.trim()}`, margin, y);
          y += 7;
        }
        y += 8;
      }

      y = Math.max(y, 180);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(10);
      doc.text("(Assinatura e carimbo da Empresa, preferencialmente com CNPJ)", pageWidth / 2, y, { align: "center" });
      y += 15;
      doc.line(margin + 20, y, pageWidth - margin - 20, y);
      y += 20;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(12);
      doc.text(`${cityUf}, ${todayStr}.`, pageWidth / 2, y, { align: "center" });

      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Pedido #${orderNumber} — Gerado automaticamente pelo Gestor Routiner`, pageWidth / 2, doc.internal.pageSize.getHeight() - 10, { align: "center" });
      doc.setTextColor(0);

      doc.save(`Termo_Autorizacao_Retirada_${orderNumber}.pdf`);

      await refreshRelatedData();
      toast.success("Termo de Autorização gerado! Agora anexe o documento assinado para concluir a ordem.");
      setPickupStep("upload");
    } catch (error) {
      console.error("Error creating pickup order:", error);
      toast.error("Erro ao criar ordem de retirada.");
    } finally {
      setSavingPickup(false);
    }
  };

  const handleUploadSignedTerm = async () => {
    if (!pickupSignedFile || !companyId || !orderGroup) return;

    setUploadingSignedDoc(true);

    try {
      const ext = pickupSignedFile.name.split(".").pop() || "pdf";
      const filePath = `${companyId}/termo_assinado_${orderNumber}_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("order-receipts")
        .upload(filePath, pickupSignedFile);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from("order-receipts").getPublicUrl(filePath);
      const signedDocUrl = urlData?.publicUrl || null;

      const { data: linkedSales } = await supabase
        .from("sales")
        .select("id")
        .eq("company_id", companyId)
        .eq("tipo_venda", "site")
        .ilike("notes", `%${orderNumber}%`);

      if (linkedSales && linkedSales.length > 0) {
        const saleIds = linkedSales.map((sale: any) => sale.id);
        const { data: deliveries } = await supabase
          .from("pdv_deliveries")
          .select("id")
          .in("sale_id", saleIds);

        if (deliveries && deliveries.length > 0) {
          for (const delivery of deliveries) {
            await supabase
              .from("pdv_deliveries")
              .update({
                retirada_termo_assinado_url: signedDocUrl,
              } as any)
              .eq("id", delivery.id);
          }
        }
      }

      setSendingPickupEmail(true);

      const itemsList = orderGroup.items.map((item: any) => ({
        nome: item.produto_nome || "Produto",
        quantidade: item.quantidade || 1,
        preco_unitario: item.preco_unitario || 0,
        preco_total: item.preco_total || 0,
      }));

      await supabase.functions.invoke("notify-order-confirmation", {
        body: {
          company_id: companyId,
          order_number: orderNumber,
          customer_name: orderGroup.customer?.nome || "Cliente",
          customer_email: orderGroup.customer?.email || null,
          items: itemsList,
          forma_pagamento: orderGroup.forma_pagamento,
          total: orderGroup.total,
          forma_entrega: orderGroup.forma_entrega,
          event_type: "termo_autorizacao",
          signed_doc_url: signedDocUrl,
          recebedor_nome: pickupRecebedor.trim(),
          recebedor_cpf: pickupRecebedorCpf.trim(),
          autorizante_nome: pickupAutorizante.trim(),
          destinatario_nome: pickupDestinatarioNome.trim(),
        },
      });

      await refreshRelatedData();
      toast.success("Termo assinado anexado e fluxo concluído com sucesso!");
      onOpenChange(false);
      onCompleted?.();
    } catch (error) {
      console.error("Error uploading signed pickup term:", error);
      toast.error("Erro ao enviar o termo assinado.");
    } finally {
      setUploadingSignedDoc(false);
      setSendingPickupEmail(false);
    }
  };

  const requiredCount = 6;
  const filledRequired = [
    pickupAutorizante,
    pickupAutorizanteCpf,
    pickupRecebedor,
    pickupRecebedorCpf,
    pickupDestinatarioNome,
    pickupResponsavelVenda,
  ].filter((value) => value.trim()).length;
  const progressPercent = Math.round((filledRequired / requiredCount) * 100);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[95vw] max-h-[92vh] flex flex-col p-0 overflow-hidden gap-0">
        {/* Gradient hero header */}
        <div className="relative bg-gradient-to-br from-primary via-primary/90 to-primary/70 px-6 pt-6 pb-5 text-primary-foreground">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,white,transparent_60%)]" />
          <DialogHeader className="relative space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm ring-1 ring-white/20">
                {pickupStep === "form" ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <FileSignature className="h-5 w-5" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <DialogTitle className="text-lg font-semibold tracking-tight text-primary-foreground">
                  {pickupStep === "form" ? "Autorização de Retirada" : "Anexar Termo Assinado"}
                </DialogTitle>
                <p className="text-xs text-primary-foreground/80 mt-0.5">
                  Pedido <span className="font-mono font-semibold">#{orderNumber || "—"}</span> · gerado e protocolado dentro do Armazém
                </p>
              </div>
            </div>

            {pickupStep === "form" && (
              <div className="relative pt-2">
                <div className="flex items-center justify-between text-[11px] text-primary-foreground/85 mb-1.5">
                  <span>Campos obrigatórios</span>
                  <span className="font-medium">{filledRequired}/{requiredCount}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </DialogHeader>
        </div>

        {pickupStep === "form" ? (
          <>
            <div className="space-y-5 px-6 py-5 max-h-[65vh] overflow-y-auto">
              {hasCustomerData && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-start gap-2.5">
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-foreground/85 space-y-1">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">Dados pré-preenchidos pelo cliente</p>
                    <p>O cliente informou o recebedor{customerProvidedPlaca || customerProvidedModelo ? " e dados do veículo" : ""} pelo portal "Meus Pedidos". Revise e complete o restante do termo.</p>
                  </div>
                </div>
              )}
              {/* Section: Authorizer */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Quem autoriza</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Responsável legal pela liberação da mercadoria</p>
                  </div>
                </header>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Nome completo <span className="text-destructive">*</span></Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input value={pickupAutorizante} onChange={(event) => setPickupAutorizante(event.target.value)} placeholder="Nome de quem autoriza" className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">CPF <span className="text-destructive">*</span></Label>
                    <div className="relative">
                      <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input value={pickupAutorizanteCpf} onChange={(event) => setPickupAutorizanteCpf(event.target.value)} placeholder="000.000.000-00" className="pl-10" />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section: Receiver */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Quem vai retirar</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Pessoa física que comparecerá ao local</p>
                  </div>
                </header>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Nome completo <span className="text-destructive">*</span></Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input value={pickupRecebedor} onChange={(event) => setPickupRecebedor(event.target.value)} placeholder="Nome do recebedor" className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">CPF <span className="text-destructive">*</span></Label>
                    <div className="relative">
                      <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input value={pickupRecebedorCpf} onChange={(event) => setPickupRecebedorCpf(event.target.value)} placeholder="000.000.000-00" className="pl-10" />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section: Destination */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Destinatário & Local</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Para quem e onde será entregue</p>
                  </div>
                </header>
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Empresa/Pessoa destinatária <span className="text-destructive">*</span></Label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input value={pickupDestinatarioNome} onChange={(event) => setPickupDestinatarioNome(event.target.value)} placeholder="Razão social ou nome" className="pl-10" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">CNPJ/CPF do destinatário</Label>
                      <div className="relative">
                        <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input value={pickupDestinatarioCnpjCpf} onChange={(event) => setPickupDestinatarioCnpjCpf(event.target.value)} placeholder="00.000.000/0000-00" className="pl-10" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Local de retirada</Label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input value={pickupLocalRetirada} onChange={(event) => setPickupLocalRetirada(event.target.value)} placeholder="Ex: Matriz / Filial / Depósito" className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-muted-foreground" />
                      Descrição da mercadoria
                    </Label>
                    <Textarea value={pickupDescricaoMercadoria} onChange={(event) => setPickupDescricaoMercadoria(event.target.value)} placeholder="Detalhes opcionais — usaremos os itens do pedido se vazio" rows={2} className="resize-none" />
                  </div>
                </div>
              </section>

              {/* Section: Vehicle */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <Car className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Veículo (opcional)</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Usado para identificar o veículo na retirada</p>
                  </div>
                </header>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Modelo</Label>
                    <Input value={pickupModeloVeiculo} onChange={(event) => setPickupModeloVeiculo(event.target.value)} placeholder="Ex: Fiat Strada" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Cor</Label>
                    <Input value={pickupCorVeiculo} onChange={(event) => setPickupCorVeiculo(event.target.value)} placeholder="Ex: Branca" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Placa</Label>
                    <Input value={pickupPlaca} onChange={(event) => setPickupPlaca(event.target.value.toUpperCase())} placeholder="ABC-1234" maxLength={8} className="font-mono uppercase" />
                  </div>
                </div>
              </section>

              {/* Section: Responsible */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    <UserCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Responsável pela venda</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Vendedor que acompanhará o processo</p>
                  </div>
                </header>
                <div className="space-y-1.5">
                  <Label className="text-xs">Vendedor responsável <span className="text-destructive">*</span></Label>
                  <Select value={pickupResponsavelVenda} onValueChange={setPickupResponsavelVenda}>
                    <SelectTrigger>
                      <SelectValue placeholder={sellers.length === 0 ? "Nenhum vendedor cadastrado" : "Selecione o vendedor"} />
                    </SelectTrigger>
                    <SelectContent>
                      {sellers.map((s: any) => (
                        <SelectItem key={s.id} value={s.nome}>
                          {s.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </section>

              {/* Section: Documents attached */}
              <section className="rounded-xl border bg-card/50 p-4 space-y-3">
                <header className="flex items-center gap-2 pb-1 border-b">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-none">Documentos Anexados</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Nota Fiscal e Comprovante de Pagamento</p>
                  </div>
                </header>
                <div className="flex flex-wrap gap-4 pt-1">
                  {localInvoiceUrl ? (
                    <a
                      href={localInvoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium hover:underline p-2 bg-emerald-500/5 rounded-lg border border-emerald-500/10 transition-colors"
                    >
                      <FileText className="h-4 w-4" />
                      Visualizar Nota Fiscal
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground p-2 bg-muted/50 rounded-lg border border-border/50 italic">
                      <FileText className="h-4 w-4 opacity-40" />
                      Nota Fiscal não anexada
                    </div>
                  )}

                  {localComprovanteUrl ? (
                    <a
                      href={localComprovanteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400 font-medium hover:underline p-2 bg-blue-500/5 rounded-lg border border-blue-500/10 transition-colors"
                    >
                      <Paperclip className="h-4 w-4" />
                      Visualizar Comprovante
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground p-2 bg-muted/50 rounded-lg border border-border/50 italic">
                      <Paperclip className="h-4 w-4 opacity-40" />
                      Comprovante não anexado
                    </div>
                  )}
                </div>
              </section>
            </div>

            <DialogFooter className="gap-2 px-6 py-4 border-t bg-muted/30">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button
                onClick={handleCreatePickupOrder}
                disabled={
                  savingPickup ||
                  !pickupAutorizante.trim() ||
                  !pickupAutorizanteCpf.trim() ||
                  !pickupRecebedor.trim() ||
                  !pickupRecebedorCpf.trim() ||
                  !pickupDestinatarioNome.trim() ||
                  !pickupResponsavelVenda.trim()
                }
                className="gap-2"
              >
                <FileSignature className="h-4 w-4" />
                {savingPickup ? "Gerando termo..." : "Gerar Termo de Autorização"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="px-6 py-5 space-y-4">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 flex items-start gap-2.5">
                <FileCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-xs text-foreground/80">
                  O termo do pedido <strong>#{orderNumber || "—"}</strong> foi gerado e baixado. Anexe o documento <strong>assinado</strong> para concluir a retirada — tudo dentro do Armazém.
                </p>
              </div>

              <input
                ref={signedDocInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 10 * 1024 * 1024) {
                    toast.error("Arquivo muito grande. Máximo 10MB.");
                    return;
                  }
                  setPickupSignedFile(file);
                }}
              />

              <div
                onClick={() => signedDocInputRef.current?.click()}
                className="cursor-pointer rounded-xl border-2 border-dashed border-border bg-muted/20 p-8 text-center transition-all hover:border-primary/50 hover:bg-primary/5"
              >
                {pickupSignedFile ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10">
                      <FileCheck className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <p className="text-sm font-semibold">{pickupSignedFile.name}</p>
                    <p className="text-xs text-muted-foreground">{(pickupSignedFile.size / 1024).toFixed(0)} KB</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1"
                      onClick={(event) => {
                        event.stopPropagation();
                        setPickupSignedFile(null);
                      }}
                    >
                      <X className="mr-1 h-4 w-4" /> Remover
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                      <Upload className="h-7 w-7 text-primary" />
                    </div>
                    <p className="text-sm font-semibold">Clique para anexar o termo assinado</p>
                    <p className="text-xs text-muted-foreground">PDF, JPG ou PNG — máx. 10MB</p>
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2 px-6 py-4 border-t bg-muted/30">
              <Button
                variant="outline"
                onClick={() => {
                  setPickupSignedFile(null);
                  onOpenChange(false);
                }}
              >
                Pular (sem anexo)
              </Button>
              <Button
                disabled={!pickupSignedFile || uploadingSignedDoc || sendingPickupEmail}
                onClick={handleUploadSignedTerm}
                className="gap-2"
              >
                <Send className="h-4 w-4" />
                {uploadingSignedDoc || sendingPickupEmail ? "Enviando..." : "Confirmar e Enviar por E-mail"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PickupOrderDialog;
