import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  CreditCard,
  FileText,
  Clock,
  Receipt,
  PackageOpen,
  ExternalLink,
  Camera,
  PenTool,
  ClipboardList,
} from "lucide-react";
import DispatchConfirmationDialog, { type DispatchConfirmationData } from "@/components/cliente/DispatchConfirmationDialog";

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const PAYMENT_LABELS: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao_credito: "Cartão de Crédito",
  cartao_debito: "Cartão de Débito",
  boleto: "Boleto",
  financiamento: "Financiamento",
  emprestimo_mercadoria: "Empréstimo de Mercadoria",
};

interface WarehouseOrderDetailProps {
  delivery: any;
  saleItems: any[];
  productsMap: Record<string, any>;
  storeOrder?: any;
  onBack: () => void;
}

const WarehouseOrderDetail = ({
  delivery,
  saleItems,
  productsMap,
  storeOrder,
  onBack,
}: WarehouseOrderDetailProps) => {
  const { theme, isDark } = useClientThemeClasses();
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [dispatchDialogOpen, setDispatchDialogOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  const canConfirmDispatch = delivery.status === "pendente" && !delivery.saida_confirmada_por;
  console.log("[WarehouseOrderDetail] delivery.status:", delivery.status, "saida_confirmada_por:", delivery.saida_confirmada_por, "canConfirmDispatch:", canConfirmDispatch);

  const orderProducts = useMemo(() => {
    return saleItems.map((item: any) => ({ name: item.product_name || "Produto", quantity: item.quantity || 1 }));
  }, [saleItems]);

  // Build pickup authorization prefill from delivery + linked store_order + customer
  const pickupAuthorization = useMemo(() => {
    const sale = delivery.sales;
    const customer = sale?.pdv_customers;

    const fromDelivery = {
      recebedor_nome: delivery?.retirada_recebedor_nome || null,
      recebedor_cpf: delivery?.retirada_recebedor_cpf || null,
      recebedor_rg: delivery?.retirada_recebedor_rg || null,
      veiculo_placa: delivery?.retirada_veiculo_placa || null,
      veiculo_modelo: delivery?.retirada_veiculo_modelo || null,
      veiculo_cor: delivery?.retirada_veiculo_cor || null,
      termo_url: delivery?.retirada_termo_assinado_url || null,
    };
    const fromStore = storeOrder ? {
      recebedor_nome: storeOrder.retirada_recebedor_nome || null,
      recebedor_cpf: storeOrder.retirada_recebedor_cpf || null,
      recebedor_rg: storeOrder.retirada_recebedor_rg || null,
      veiculo_placa: storeOrder.retirada_veiculo_placa || null,
      veiculo_modelo: storeOrder.retirada_veiculo_modelo || null,
      veiculo_cor: storeOrder.retirada_veiculo_cor || null,
      termo_url: null,
    } : null;

    // Prefer delivery values, fallback to storeOrder, then fallback to customer data
    const merged = {
      recebedor_nome: fromDelivery.recebedor_nome || fromStore?.recebedor_nome || customer?.nome || null,
      recebedor_cpf: fromDelivery.recebedor_cpf || fromStore?.recebedor_cpf || customer?.cpf_cnpj || null,
      recebedor_rg: fromDelivery.recebedor_rg || fromStore?.recebedor_rg || null,
      veiculo_placa: fromDelivery.veiculo_placa || fromStore?.veiculo_placa || null,
      veiculo_modelo: fromDelivery.veiculo_modelo || fromStore?.veiculo_modelo || null,
      veiculo_cor: fromDelivery.veiculo_cor || fromStore?.veiculo_cor || null,
      termo_url: fromDelivery.termo_url,
    };
    return merged;
  }, [delivery, storeOrder]);

  const handleDispatchConfirm = async (data: DispatchConfirmationData) => {
    if (!user?.id || approving) return;
    setApproving(true);
    try {
      const now = new Date().toISOString();
      const updateData: any = {
        status: "a_caminho",
        saida_confirmada_por: user.id,
        saida_confirmada_em: now,
        retirado_por: data.retirado_por || null,
        despacho_produto_nome: data.produto_nome || null,
        despacho_quantidade: data.quantidade || null,
        despacho_data_hora: data.data_hora_retirada || now,
        despacho_foto_url: data.foto_url || null,
        despacho_observacao: data.observacao || null,
        despacho_cpf: data.retirado_cpf || null,
        despacho_assinatura_url: data.assinatura_url || null,
        despacho_selfie_url: data.selfie_url || null,
      };

      const { error } = await supabase
        .from("pdv_deliveries" as any)
        .update(updateData)
        .eq("id", delivery.id);
      if (error) throw error;

      await supabase.from("pdv_delivery_history" as any).insert({
        delivery_id: delivery.id,
        status: "a_caminho",
        observacao: `Saída confirmada por estoquista. Retirado por: ${data.retirado_por || "—"}`,
        created_by: user.id,
      });

      // Send dispatch email notification
      try {
        const sale = delivery.sales;
        const customer = sale?.pdv_customers;
        const orderNum = storeOrder?.order_number || delivery.sale_id?.slice(0, 8) || "N/A";
        const customerName = customer?.nome || storeOrder?.customer_name || "Cliente";
        const customerEmail = customer?.email || storeOrder?.customer_email || "";

        await supabase.functions.invoke("notify-order-confirmation", {
          body: {
            company_id: selectedCompany?.id,
            order_number: orderNum,
            customer_name: customerName,
            customer_email: customerEmail,
            event_type: "retirada_mercadoria",
            retirado_por: data.retirado_por,
            retirado_cpf: data.retirado_cpf,
            produto_nome: data.produto_nome,
            quantidade: data.quantidade,
            data_hora_retirada: data.data_hora_retirada,
            observacao: data.observacao,
            foto_url: data.foto_url,
            selfie_url: data.selfie_url,
            assinatura_url: data.assinatura_url,
          },
        });
      } catch (emailErr) {
        console.error("Email notification error:", emailErr);
      }

      queryClient.invalidateQueries({ queryKey: ["warehouse-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["logistica-deliveries"] });
      toast.success("Saída confirmada com sucesso!");
      onBack();
    } catch (err) {
      console.error("Dispatch error:", err);
      toast.error("Erro ao confirmar saída");
    } finally {
      setApproving(false);
      setDispatchDialogOpen(false);
    }
  };

  const sale = delivery.sales;
  const customer = sale?.pdv_customers;

  // Fetch company info
  const { data: companyInfo } = useQuery({
    queryKey: ["warehouse-company-info", selectedCompany?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("razao_social, nome_fantasia, cnpj, email, telefone, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep")
        .eq("id", selectedCompany!.id)
        .maybeSingle();
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch delivery history
  const { data: deliveryHistory } = useQuery({
    queryKey: ["warehouse-delivery-history", delivery.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("pdv_delivery_history" as any)
        .select("*")
        .eq("delivery_id", delivery.id)
        .order("created_at", { ascending: true });
      if (!data) return [];
      const userIds = [...new Set((data as any[]).filter((h: any) => h.created_by).map((h: any) => h.created_by))];
      let profilesMap: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", userIds);
        if (profiles) {
          profilesMap = Object.fromEntries(profiles.map((p: any) => [p.id, p.full_name]));
        }
      }
      return (data as any[]).map((h: any) => ({
        ...h,
        user_name: profilesMap[h.created_by] || "Sistema",
      }));
    },
    enabled: !!delivery.id,
  });

  // Fetch who confirmed payment
  const { data: paymentConfirmerName } = useQuery({
    queryKey: ["warehouse-payment-confirmer", delivery.pagamento_confirmado_por],
    queryFn: async () => {
      if (!delivery.pagamento_confirmado_por) return null;
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", delivery.pagamento_confirmado_por)
        .maybeSingle();
      return data?.full_name || null;
    },
    enabled: !!delivery.pagamento_confirmado_por,
  });

  const statusMap: Record<string, { label: string; color: string }> = {
    pendente: { label: "Aguardando Saída", color: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
    em_transito: { label: "Em Trânsito", color: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
    a_caminho: { label: "Em Trânsito", color: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
    entregue: { label: "Entregue", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
  };
  const st = statusMap[delivery.status] || statusMap.pendente;

  const orderNum = (() => {
    const notes = sale?.notes || "";
    const match = notes.match(/#(\d+)/);
    return match ? match[1] : sale?.sale_number ? String(sale.sale_number).padStart(6, "0") : null;
  })();

  const nfInfo = useMemo(() => {
    // First check store_orders for NF data (primary source)
    if (storeOrder?.nota_fiscal_numero) return storeOrder.nota_fiscal_numero;
    // Fallback: try extracting from sale notes
    const notes = sale?.notes || "";
    const nfMatch = notes.match(/NF[:\s]*(\d+)/i) || notes.match(/NF emitida[:\s]*([\w\d\-]+)/i);
    return nfMatch ? nfMatch[1] : null;
  }, [sale?.notes, storeOrder?.nota_fiscal_numero]);

  const nfUrl = useMemo(() => {
    return storeOrder?.nota_fiscal_url || sale?.nf_url || null;
  }, [storeOrder?.nota_fiscal_url, sale?.nf_url]);

  const HISTORY_STATUS_LABELS: Record<string, string> = {
    venda: "Venda Registrada",
    pagamento_confirmado: "Pagamento Confirmado",
    pendente: "Aguardando Saída",
    a_caminho: "Em Trânsito",
    em_transito: "Em Trânsito",
    entregue: "Entregue",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <h2 className={cn("text-lg font-bold", theme.textPrimary)}>
            Pedido #{orderNum || "—"} · {format(new Date(delivery.created_at), "dd/MM/yyyy", { locale: ptBR })}
          </h2>
          <p className={cn("text-xs", theme.textSecondary)}>
            {saleItems.length} produto(s) · {format(new Date(delivery.created_at), "HH:mm")}
          </p>
        </div>
        <Badge variant="outline" className={cn("gap-1 text-xs font-semibold border", st.color)}>
          {st.label}
        </Badge>
        {canConfirmDispatch && (
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => setDispatchDialogOpen(true)}
          >
            <PackageOpen className="h-4 w-4" />
            Confirmar Saída
          </Button>
        )}
      </div>

      {/* Payment + NF Info */}
      <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-4")}>
        {/* Payment Info */}
        <div className={cn("border rounded-lg p-4 space-y-3", theme.cardBg, theme.border)}>
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            <p className={cn("font-semibold text-sm", theme.textPrimary)}>Informações de Pagamento</p>
          </div>
          <div className={cn("space-y-2 text-sm", theme.textSecondary)}>
            <div className="flex justify-between">
              <span>Método:</span>
              <strong className={theme.textPrimary}>
                {PAYMENT_LABELS[sale?.payment_method] || sale?.payment_method || "—"}
              </strong>
            </div>
            {sale?.parcelas > 1 && (
              <div className="flex justify-between">
                <span>Parcelas:</span>
                <strong className={theme.textPrimary}>{sale.parcelas}x de {formatPrice((sale.total || 0) / sale.parcelas)}</strong>
              </div>
            )}
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <strong className={theme.textPrimary}>{formatPrice(sale?.subtotal || sale?.total || 0)}</strong>
            </div>
            {(sale?.discount || 0) > 0 && (
              <div className="flex justify-between">
                <span>Desconto:</span>
                <strong className="text-emerald-400">-{formatPrice(sale.discount)}</strong>
              </div>
            )}
            {(delivery.taxa_entrega || 0) > 0 && (
              <div className="flex justify-between">
                <span>Frete:</span>
                <strong className={theme.textPrimary}>{formatPrice(delivery.taxa_entrega)}</strong>
              </div>
            )}
            <div className={cn("flex justify-between border-t pt-2", theme.border)}>
              <span className="font-bold">Total:</span>
              <strong className="text-primary text-base">{formatPrice((sale?.total || 0) + (delivery.taxa_entrega || 0))}</strong>
            </div>
          </div>
          {delivery.pagamento_confirmado_em ? (
            <div className="flex items-center gap-2 pt-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span className={cn("text-xs", theme.textSecondary)}>
                Pagamento confirmado em {format(new Date(delivery.pagamento_confirmado_em), "dd/MM/yyyy HH:mm")}
                {paymentConfirmerName && <> por <strong className={theme.textPrimary}>{paymentConfirmerName}</strong></>}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs text-amber-400">Pagamento pendente de confirmação</span>
            </div>
          )}
          {/* Comprovante de pagamento */}
          {storeOrder?.comprovante_url && (
            <div className={cn("border-t pt-2 mt-2", theme.border)}>
              <a href={storeOrder.comprovante_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                <ExternalLink className="h-3.5 w-3.5" />
                Ver comprovante de pagamento
              </a>
            </div>
          )}
        </div>

        {/* NF Info */}
        <div className={cn("border rounded-lg p-4 space-y-3", theme.cardBg, theme.border)}>
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" />
            <p className={cn("font-semibold text-sm", theme.textPrimary)}>Nota Fiscal</p>
          </div>
          <div className={cn("space-y-2 text-sm", theme.textSecondary)}>
            {nfInfo ? (
              <>
                <div className="flex justify-between">
                  <span>Número NF:</span>
                  <strong className={theme.textPrimary}>{nfInfo}</strong>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-xs text-emerald-400">NF emitida</span>
                </div>
                {nfUrl && (
                  <div className={cn("border-t pt-2 mt-2", theme.border)}>
                    <a href={nfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Ver Nota Fiscal
                    </a>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 py-4">
                <FileText className={cn("h-8 w-8 opacity-30", theme.textSecondary)} />
                <div>
                  <p className={cn("text-sm", theme.textSecondary)}>Nenhuma NF registrada</p>
                  <p className={cn("text-xs opacity-70", theme.textSecondary)}>A NF será vinculada pelo setor financeiro</p>
                </div>
              </div>
            )}
            {sale?.notes && (
              <div className={cn("border-t pt-2 mt-2", theme.border)}>
                <p className={cn("text-xs", theme.textSecondary)}>Observações:</p>
                <p className={cn("text-xs mt-1", theme.textPrimary)}>{sale.notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pickup Order Info */}
      {(delivery.retirada_recebedor_nome || storeOrder?.forma_entrega === "retirada") && (
        <div className={cn("border rounded-lg p-4 space-y-3", theme.cardBg, theme.border)}>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            <p className={cn("font-semibold text-sm", theme.textPrimary)}>Ordem de Retirada</p>
          </div>
          {delivery.retirada_recebedor_nome ? (
            <div className={cn("grid grid-cols-2 gap-2 text-sm", theme.textSecondary)}>
              <span>Recebedor:</span>
              <strong className={theme.textPrimary}>{delivery.retirada_recebedor_nome}</strong>
              {delivery.retirada_placa_veiculo && (
                <>
                  <span>Placa:</span>
                  <strong className={theme.textPrimary}>{delivery.retirada_placa_veiculo}</strong>
                </>
              )}
              {delivery.retirada_cor_veiculo && (
                <>
                  <span>Cor do veículo:</span>
                  <strong className={theme.textPrimary}>{delivery.retirada_cor_veiculo}</strong>
                </>
              )}
              {delivery.retirada_modelo_veiculo && (
                <>
                  <span>Modelo:</span>
                  <strong className={theme.textPrimary}>{delivery.retirada_modelo_veiculo}</strong>
                </>
              )}
              {delivery.retirada_responsavel_venda && (
                <>
                  <span>Vendedor responsável:</span>
                  <strong className={theme.textPrimary}>{delivery.retirada_responsavel_venda}</strong>
                </>
              )}
              {delivery.retirada_ordem_criada_em && (
                <>
                  <span>Criada em:</span>
                  <strong className={theme.textPrimary}>{format(new Date(delivery.retirada_ordem_criada_em), "dd/MM/yyyy HH:mm")}</strong>
                </>
              )}
            </div>
          ) : (
            <div className={cn("flex items-center gap-2 py-2", "text-amber-400")}>
              <Clock className="h-4 w-4" />
              <span className="text-sm">Retirada pendente — aguardando ordem de retirada na Gestão de Pedidos</span>
            </div>
          )}
        </div>
      )}

      {(delivery.saida_confirmada_por || delivery.despacho_foto_url || delivery.despacho_assinatura_url || storeOrder?.comprovante_url || nfUrl) && (
        <div className={cn("border rounded-lg p-4 space-y-3", theme.cardBg, theme.border)}>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <p className={cn("font-semibold text-sm", theme.textPrimary)}>Documentos e Comprovantes</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {delivery.despacho_foto_url && (
              <a href={delivery.despacho_foto_url} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Camera className="h-3.5 w-3.5" />
                  Foto do Despacho
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </a>
            )}
            {delivery.despacho_assinatura_url && (
              <a href={delivery.despacho_assinatura_url} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <PenTool className="h-3.5 w-3.5" />
                  Assinatura
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </a>
            )}
            {storeOrder?.comprovante_url && (
              <a href={storeOrder.comprovante_url} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Comprovante de Pagamento
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </a>
            )}
            {nfUrl && (
              <a href={nfUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Receipt className="h-3.5 w-3.5" />
                  Nota Fiscal
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </a>
            )}
          </div>
          {delivery.despacho_observacao && (
            <p className={cn("text-xs mt-1", theme.textSecondary)}>
              Obs. despacho: {delivery.despacho_observacao}
            </p>
          )}
        </div>
      )}

      {/* Sender + Customer addresses */}
      <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-6 border-b pb-5", theme.border)}>
        <div className="space-y-1">
          <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Remetente</p>
          <p className={cn("font-bold", theme.textPrimary)}>{companyInfo?.razao_social || companyInfo?.nome_fantasia || "—"}</p>
          {companyInfo?.endereco_rua && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[companyInfo.endereco_rua, companyInfo.endereco_numero, companyInfo.endereco_bairro].filter(Boolean).join(", ")}
            </p>
          )}
          {(companyInfo?.endereco_cidade || companyInfo?.endereco_uf) && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[companyInfo.endereco_cidade, companyInfo.endereco_uf].filter(Boolean).join(", ")}
              {companyInfo?.endereco_cep && ` · CEP: ${companyInfo.endereco_cep}`}
            </p>
          )}
          {companyInfo?.cnpj && <p className={cn("text-sm", theme.textPrimary)}>CNPJ: {companyInfo.cnpj}</p>}
        </div>
        <div className="space-y-1">
          <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", theme.textSecondary)}>Endereço de Entrega</p>
          <p className={cn("font-bold", theme.textPrimary)}>{customer?.nome || sale?.customer_name || "—"}</p>
          {delivery.endereco_rua && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[delivery.endereco_rua, delivery.endereco_numero, delivery.endereco_bairro].filter(Boolean).join(", ")}
            </p>
          )}
          {(delivery.endereco_cidade || delivery.endereco_uf) && (
            <p className={cn("text-sm", theme.textPrimary)}>
              {[delivery.endereco_cidade, delivery.endereco_uf].filter(Boolean).join(", ")}
              {delivery.endereco_cep && ` · CEP: ${delivery.endereco_cep}`}
            </p>
          )}
          {customer?.cpf_cnpj && <p className={cn("text-sm", theme.textPrimary)}>Doc: {customer.cpf_cnpj}</p>}
          {customer?.telefone && <p className={cn("text-sm", theme.textPrimary)}>Tel: {customer.telefone}</p>}
        </div>
      </div>

      {/* Product table */}
      <div className={cn("border rounded-lg overflow-hidden", theme.border)}>
        <table className="w-full text-sm">
          <thead>
            <tr className={cn("border-b", theme.border, theme.mutedBg)}>
              <th className={cn("text-left px-4 py-3 font-semibold w-12", theme.textPrimary)}>Nº</th>
              <th className={cn("text-left px-4 py-3 font-semibold", theme.textPrimary)}>Produto</th>
              <th className={cn("text-right px-4 py-3 font-semibold w-28", theme.textPrimary)}>Preço Unit.</th>
              <th className={cn("text-center px-4 py-3 font-semibold w-20", theme.textPrimary)}>Qtd</th>
              <th className={cn("text-right px-4 py-3 font-semibold w-28", theme.textPrimary)}>Total</th>
            </tr>
          </thead>
          <tbody>
            {saleItems.map((item: any, idx: number) => {
              const prod = productsMap[item.product_id];
              const thumb = prod?.thumbnail;
              return (
                <tr key={item.id} className={cn("border-b last:border-b-0", theme.border)}>
                  <td className={cn("px-4 py-4 align-top", theme.textSecondary)}>{idx + 1}</td>
                  <td className="px-4 py-4 align-top">
                    <div className="flex items-start gap-3">
                      <div className={cn("shrink-0 w-14 h-14 rounded-md overflow-hidden flex items-center justify-center", theme.mutedBg)}>
                        {thumb ? (
                          <img src={thumb} alt={item.product_name} className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className={cn("h-5 w-5 opacity-40", theme.textSecondary)} />
                        )}
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <p className={cn("font-semibold leading-tight", theme.textPrimary)}>{item.product_name}</p>
                        {prod?.sku && <p className={cn("text-xs", theme.textSecondary)}>SKU: {prod.sku}</p>}
                        {item.serial_numbers && (
                          <p className={cn("text-xs", theme.textSecondary)}>
                            SN: {Array.isArray(item.serial_numbers) ? item.serial_numbers.join(", ") : item.serial_numbers}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className={cn("px-4 py-4 text-right align-top font-medium", theme.textPrimary)}>
                    {formatPrice(item.unit_price || 0)}
                  </td>
                  <td className={cn("px-4 py-4 text-center align-top", theme.textPrimary)}>{item.quantity}</td>
                  <td className={cn("px-4 py-4 text-right align-top font-bold", theme.textPrimary)}>{formatPrice(item.total || 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* History */}
      {deliveryHistory && deliveryHistory.length > 0 && (
        <div className={cn("border rounded-lg p-4 space-y-3", theme.cardBg, theme.border)}>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            <p className={cn("font-semibold text-sm uppercase tracking-wider", theme.textSecondary)}>Histórico</p>
          </div>
          <div className="space-y-2">
            {deliveryHistory.map((h: any, i: number) => (
              <div key={h.id || i} className={cn("flex items-start gap-3 text-sm", theme.textSecondary)}>
                <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 text-emerald-400 shrink-0" />
                <div>
                  <span>{format(new Date(h.created_at), "dd/MM/yy HH:mm")}</span>
                  <span className="mx-1">→</span>
                  <strong className={theme.textPrimary}>{HISTORY_STATUS_LABELS[h.status] || h.status}</strong>
                  {h.user_name && (
                    <span className="italic ml-1">({h.user_name})</span>
                  )}
                  {h.observacao && (
                    <span className="ml-1">— {h.observacao}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Dispatch confirmation dialog */}
      <DispatchConfirmationDialog
        open={dispatchDialogOpen}
        onOpenChange={(open) => { if (!open) setDispatchDialogOpen(false); }}
        isDark={isDark}
        loading={approving}
        orderProducts={orderProducts}
        pickupAuthorization={pickupAuthorization}
        onConfirm={handleDispatchConfirm}
      />
    </div>
  );
};

export default WarehouseOrderDetail;
