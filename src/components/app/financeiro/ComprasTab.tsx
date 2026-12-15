import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Ship, ShoppingBag, AlertTriangle, Trash2, Loader2, PackageCheck, Eye, ArrowLeft, CreditCard, DollarSign, Link, Barcode, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import PurchaseOrderForm from "@/components/cliente/PurchaseOrderForm";
import PurchaseDetailView from "@/components/cliente/PurchaseDetailView";
import PurchaseReceivingDialog from "@/components/cliente/PurchaseReceivingDialog";
import { toast } from "sonner";

interface ComprasTabProps {
  companyId: string;
  competencia?: string;
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pedido_feito: { label: "Pedido Feito", color: "bg-slate-500" },
  despachado: { label: "Despachado", color: "bg-blue-500" },
  logistica_internacional: { label: "Logística Internacional", color: "bg-indigo-500" },
  desembaraco_aduaneiro: { label: "Desembaraço", color: "bg-purple-500" },
  desembaracado: { label: "Desembaraçado", color: "bg-amber-500" },
  logistica_domestica: { label: "Logística Doméstica", color: "bg-orange-500" },
  recebido: { label: "Recebido", color: "bg-emerald-500" },
};

const ComprasTab = ({ companyId, competencia }: ComprasTabProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [managingPurchase, setManagingPurchase] = useState<any>(null);
  const [filterTab, setFilterTab] = useState("todos");
  const [receivingDialogOpen, setReceivingDialogOpen] = useState(false);
  const [receivingPurchase, setReceivingPurchase] = useState<any>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("ComprasTab:searchTerm", "");
  const [sortField, setSortField] = usePersistentFilter<"date" | "supplier_name" | "status" | "total" | null>("ComprasTab:sortField", null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Financial info state for manage view
  const [formaPagamento, setFormaPagamento] = useState("");
  const [numeroParcelas, setNumeroParcelas] = useState("");
  const [valorFrete, setValorFrete] = useState("");
  const [desconto, setDesconto] = useState("");
  const [dataRecebimento, setDataRecebimento] = useState("");
  const [obsFinanceira, setObsFinanceira] = useState("");
  const [notaUrl, setNotaUrl] = useState("");
  const [fornecedorManage, setFornecedorManage] = useState("");
  const [itemSerials, setItemSerials] = useState<Record<string, string>>({});
  const [savingFinancial, setSavingFinancial] = useState(false);

  const { data: purchases, isLoading } = useQuery({
    queryKey: ["purchases-internal", companyId],
    queryFn: async () => {
      const allPurchases: any[] = [];
      const pageSize = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("purchases")
          .select("*")
          .eq("company_id", companyId)
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) throw error;
        if (!data?.length) break;

        allPurchases.push(...data);

        if (data.length < pageSize) break;
        from += pageSize;
      }

      return allPurchases;
    },
    enabled: !!companyId,
  });

  const { data: purchaseItems } = useQuery({
    queryKey: ["purchase-items-manage", managingPurchase?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_items")
        .select("*")
        .eq("purchase_id", managingPurchase.id);
      if (error) throw error;
      return data;
    },
    enabled: !!managingPurchase?.id,
  });

  const { data: lowStockProducts } = useQuery({
    queryKey: ["low-stock-products-internal", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, stock_quantity, min_stock, unit")
        .eq("company_id", companyId)
        .eq("is_service", false)
        .eq("active", true)
        .gt("min_stock", 0);
      if (error) throw error;
      return data?.filter(p => Number(p.stock_quantity) <= Number(p.min_stock)) || [];
    },
    enabled: !!companyId,
  });

  const savePurchaseMutation = useMutation({
    mutationFn: async (formData: any) => {
      if (formData.items.length === 0) throw new Error("Adicione ao menos um item");
      const total = formData.items.reduce((sum: number, item: any) => sum + item.total, 0);
      const isImport = formData.tipo === "importacao";

      const { data: purchase, error: purchaseError } = await supabase.from("purchases").insert({
        company_id: companyId,
        supplier_name: formData.supplierName || null,
        fornecedor_pais: formData.fornecedorPais || null,
        invoice_number: formData.invoiceNumber || null,
        total,
        notes: formData.notes || null,
        purchased_by: user?.id,
        informacoes_complementares: formData.informacoesComplementares || null,
        tipo: formData.tipo,
        status: "pedido_feito",
        data_pedido: formData.dataPedido || null,
        previsao_chegada: isImport ? (formData.previsaoChegada || null) : null,
        bl_number: isImport ? (formData.blNumber || null) : null,
        bl_date: isImport ? (formData.blDate || null) : null,
        packing_list_number: isImport ? (formData.packingListNumber || null) : null,
        packing_list_volumes: isImport ? (formData.packingListVolumes || null) : null,
        packing_list_peso_bruto: isImport ? (formData.packingListPesoBruto || null) : null,
        transportadora: (formData as any).transportadora || null,
        icms_valor: formData.icmsValor ? parseFloat(formData.icmsValor) : 0,
        icms_aliquota: formData.icmsAliquota ? parseFloat(formData.icmsAliquota) : 0,
        custo_real: formData.custoReal ? parseFloat(formData.custoReal) : null,
      } as any).select().single();
      if (purchaseError) throw purchaseError;

      // Upload nota fiscal file if provided
      if (formData.notaFile && purchase.id) {
        const fileExt = formData.notaFile.name.split(".").pop();
        const filePath = `${companyId}/compras/${purchase.id}/nota.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from("company-documents")
          .upload(filePath, formData.notaFile, { upsert: true });
        if (!uploadError) {
          const { data: signed } = await supabase.storage
            .from("company-documents")
            .createSignedUrl(filePath, 60 * 60 * 24 * 365);
          await supabase.from("purchases")
            .update({ nota_url: signed?.signedUrl ?? "" } as any)
            .eq("id", purchase.id);
        }
      }

      const purchaseItemsData = formData.items.map((item: any) => ({
        purchase_id: purchase.id,
        product_id: item.product_id || null,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_cost: item.unit_cost,
        total: item.total,
        icms_aliquota: item.icms_aliquota || 0,
        icms_valor: item.icms_valor || 0,
      }));
      const { error: itemsError } = await supabase.from("purchase_items").insert(purchaseItemsData);
      if (itemsError) throw itemsError;

      await supabase.from("purchase_status_history").insert({
        purchase_id: purchase.id,
        status: "pedido_feito",
        observacao: "Pedido criado",
        changed_by: user?.id,
      });

      return { purchase, isImport };
    },
    onSuccess: () => {
      toast.success("Compra registrada com sucesso!");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["purchases-internal"] });
    },
    onError: (error) => { toast.error(error.message); },
  });

  const deletePurchaseMutation = useMutation({
    mutationFn: async (purchaseId: string) => {
      const { error: itemsErr } = await supabase.from("purchase_items").delete().eq("purchase_id", purchaseId);
      if (itemsErr) throw itemsErr;
      const { error: histErr } = await supabase.from("purchase_status_history").delete().eq("purchase_id", purchaseId);
      if (histErr) throw histErr;
      const { error } = await supabase.from("purchases").delete().eq("id", purchaseId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Compra excluída!");
      queryClient.invalidateQueries({ queryKey: ["purchases-internal"] });
    },
    onError: (error) => { toast.error(error.message); },
  });

  const handleOpenManage = (purchase: any) => {
    setManagingPurchase(purchase);
    setFormaPagamento((purchase as any).forma_pagamento || "");
    setNumeroParcelas((purchase as any).numero_parcelas?.toString() || "");
    setValorFrete((purchase as any).valor_frete?.toString() || "0");
    setDesconto((purchase as any).desconto?.toString() || "0");
    setDataRecebimento((purchase as any).data_recebimento || "");
    setObsFinanceira((purchase as any).observacao_financeira || "");
    setNotaUrl((purchase as any).nota_url || "");
    setFornecedorManage(purchase.supplier_name || "");
    setItemSerials({});
  };

  const handleSaveFinancial = async () => {
    if (!managingPurchase) return;
    setSavingFinancial(true);
    try {
      const { error } = await supabase.from("purchases").update({
        forma_pagamento: formaPagamento || null,
        numero_parcelas: numeroParcelas ? parseInt(numeroParcelas) : null,
        valor_frete: valorFrete ? parseFloat(valorFrete) : 0,
        desconto: desconto ? parseFloat(desconto) : 0,
        observacao_financeira: obsFinanceira || null,
        nota_url: notaUrl || null,
        supplier_name: fornecedorManage || null,
      } as any).eq("id", managingPurchase.id);
      if (error) throw error;
      toast.success("Informações financeiras salvas!");
      queryClient.invalidateQueries({ queryKey: ["purchases-internal"] });
      setManagingPurchase({
        ...managingPurchase,
        forma_pagamento: formaPagamento || null,
        numero_parcelas: numeroParcelas ? parseInt(numeroParcelas) : null,
        valor_frete: valorFrete ? parseFloat(valorFrete) : 0,
        desconto: desconto ? parseFloat(desconto) : 0,
        observacao_financeira: obsFinanceira || null,
        nota_url: notaUrl || null,
        supplier_name: fornecedorManage || null,
      });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingFinancial(false);
    }
  };

  const handleConfirmReceiving = async () => {
    if (!managingPurchase) return;
    if (!dataRecebimento) {
      toast.error("Informe a data de recebimento");
      return;
    }
    setSavingFinancial(true);
    try {
      const { error } = await supabase.from("purchases").update({
        status: "recebido",
        data_recebimento: dataRecebimento,
        forma_pagamento: formaPagamento || null,
        numero_parcelas: numeroParcelas ? parseInt(numeroParcelas) : null,
        valor_frete: valorFrete ? parseFloat(valorFrete) : 0,
        desconto: desconto ? parseFloat(desconto) : 0,
        observacao_financeira: obsFinanceira || null,
        nota_url: notaUrl || null,
        supplier_name: fornecedorManage || null,
      } as any).eq("id", managingPurchase.id);
      if (error) throw error;

      await supabase.from("purchase_status_history").insert({
        purchase_id: managingPurchase.id,
        status: "recebido",
        observacao: `Recebido em ${format(new Date(dataRecebimento + "T12:00:00"), "dd/MM/yyyy")}. Pagamento: ${formaPagamento || "Não informado"}`,
        changed_by: user?.id,
      });

      // Insert serial numbers for items that have them
      if (purchaseItems) {
        for (const item of purchaseItems) {
          const serialsText = itemSerials[item.id] || "";
          if (!serialsText.trim() || !item.product_id) continue;
          const serials = serialsText.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
          if (serials.length > 0) {
            const serialRows = serials.map(sn => ({
              company_id: companyId,
              product_id: item.product_id,
              serial_number: sn,
              status: "disponivel" as const,
            }));
            await supabase.from("product_serial_numbers").insert(serialRows);
          }
        }
      }

      toast.success("Recebimento confirmado e estoque atualizado!");
      queryClient.invalidateQueries({ queryKey: ["purchases-internal"] });
      setManagingPurchase(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingFinancial(false);
    }
  };

  const getPurchaseReferenceDate = (purchase: any) => {
    if (purchase.data_pedido) return purchase.data_pedido as string;
    if (purchase.created_at) return String(purchase.created_at).slice(0, 10);
    return "";
  };

  const filteredPurchases = purchases?.filter(p => {
    const referenceDate = getPurchaseReferenceDate(p);

    if (competencia && referenceDate && !referenceDate.startsWith(competencia)) return false;

    // Apply tab filter
    if (filterTab === "nacional" && p.tipo !== "nacional") return false;
    if (filterTab === "importacao" && p.tipo !== "importacao") return false;
    if (filterTab === "em_andamento" && p.status === "recebido") return false;
    if (filterTab === "recebido" && p.status !== "recebido") return false;
    // Apply search
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const supplierMatch = (p.supplier_name || "").toLowerCase().includes(term);
      const invoiceMatch = (p.invoice_number || "").toLowerCase().includes(term);
      const notesMatch = (p.notes || "").toLowerCase().includes(term);
      const infoMatch = ((p as any).informacoes_complementares || "").toLowerCase().includes(term);
      const displayDate = referenceDate
        ? format(new Date(`${referenceDate}T12:00:00`), "dd/MM/yyyy", { locale: ptBR })
        : "";
      const dateMatch = referenceDate.toLowerCase().includes(term) || displayDate.toLowerCase().includes(term);
      if (!supplierMatch && !invoiceMatch && !notesMatch && !infoMatch && !dateMatch) return false;
    }
    return true;
  });

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ field }: { field: typeof sortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />;
    return sortDir === "asc" ? <ArrowUp className="h-3 w-3 ml-1" /> : <ArrowDown className="h-3 w-3 ml-1" />;
  };

  const sortedPurchases = (() => {
    if (!filteredPurchases || !sortField) return filteredPurchases;
    return [...filteredPurchases].sort((a, b) => {
      let cmp = 0;
      if (sortField === "date") {
        const da = getPurchaseReferenceDate(a) || String(a.created_at).slice(0, 10);
        const db = getPurchaseReferenceDate(b) || String(b.created_at).slice(0, 10);
        cmp = da.localeCompare(db);
      } else if (sortField === "supplier_name") {
        cmp = (a.supplier_name || "").localeCompare(b.supplier_name || "", "pt-BR");
      } else if (sortField === "status") {
        cmp = (a.status || "").localeCompare(b.status || "");
      } else if (sortField === "total") {
        cmp = Number(a.total || 0) - Number(b.total || 0);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  })();

  // Dynamic stats based on filtered results
  const totalCompras = filteredPurchases?.reduce((sum, p) => sum + Number(p.total || 0), 0) || 0;
  const totalIcms = filteredPurchases?.reduce((sum, p) => sum + Number((p as any).icms_valor || 0), 0) || 0;
  const pendingCount = filteredPurchases?.filter(p => p.status !== "recebido").length || 0;
  const importCount = filteredPurchases?.filter(p => p.tipo === "importacao").length || 0;
  const receivedCount = filteredPurchases?.filter(p => p.status === "recebido").length || 0;

  // Detail view
  if (selectedPurchase) {
    return (
      <PurchaseDetailView
        purchase={selectedPurchase}
        onBack={() => setSelectedPurchase(null)}
        canWrite={true}
      />
    );
  }

  // Manage/Receive view
  if (managingPurchase) {
    const statusConf = STATUS_CONFIG[managingPurchase.status] || { label: managingPurchase.status, color: "bg-slate-500" };
    const isReceived = managingPurchase.status === "recebido";
    const totalCompra = Number(managingPurchase.total || 0);
    const frete = parseFloat(valorFrete) || 0;
    const desc = parseFloat(desconto) || 0;
    const totalFinal = totalCompra + frete - desc;

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setManagingPurchase(null)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Gerenciar Compra</h2>
            <p className="text-sm text-muted-foreground">
              {managingPurchase.supplier_name || "Sem fornecedor"} • {format(new Date(managingPurchase.created_at), "dd/MM/yyyy", { locale: ptBR })}
            </p>
          </div>
          <Badge className={`${statusConf.color} text-white`}>{statusConf.label}</Badge>
        </div>

        {/* Purchase summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Tipo</p>
            <p className="text-sm font-medium">{managingPurchase.tipo === "importacao" ? "Importação" : "Nacional"}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Nota/Invoice</p>
            <p className="text-sm font-medium">
              {managingPurchase.invoice_number ? (
                (managingPurchase as any).nota_url ? (
                  <a
                    href={(managingPurchase as any).nota_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    {managingPurchase.invoice_number}
                  </a>
                ) : managingPurchase.invoice_number
              ) : "—"}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Data do Pedido</p>
            <p className="text-sm font-medium">{managingPurchase.data_pedido ? format(new Date(managingPurchase.data_pedido + "T12:00:00"), "dd/MM/yyyy") : "—"}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Valor Itens</p>
            <p className="text-sm font-medium">R$ {totalCompra.toFixed(2)}</p>
          </div>
        </div>

        {/* Fornecedor & Nota URL */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-muted-foreground">Fornecedor</Label>
            <Input
              value={fornecedorManage}
              onChange={(e) => setFornecedorManage(e.target.value)}
              placeholder="Nome do fornecedor"
              disabled={isReceived}
            />
          </div>
          <div className="space-y-2">
            <Label className="text-muted-foreground flex items-center gap-1">
              <Link className="h-3 w-3" /> Link da Nota Fiscal
            </Label>
            <Input
              value={notaUrl}
              onChange={(e) => setNotaUrl(e.target.value)}
              placeholder="https://..."
              disabled={isReceived}
            />
            {notaUrl && (
              <a href={notaUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">
                Abrir nota fiscal ↗
              </a>
            )}
          </div>
        </div>

        {/* Items table */}
        {purchaseItems && purchaseItems.length > 0 && (
          <div>
            <h3 className="text-sm font-medium mb-2 text-muted-foreground">Itens da Compra</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Qtd</TableHead>
                  <TableHead className="text-right">Custo Un.</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchaseItems.map((item: any) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.product_name}</TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell className="text-right">R$ {Number(item.unit_cost).toFixed(2)}</TableCell>
                    <TableCell className="text-right font-medium">R$ {Number(item.total).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Serial Numbers per item */}
        {purchaseItems && purchaseItems.length > 0 && !isReceived && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Barcode className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-medium">Números de Série (SN)</h3>
            </div>
            <p className="text-xs text-muted-foreground">Informe os números de série dos produtos recebidos (um por linha ou separados por vírgula). Apenas itens vinculados a produtos serão registrados.</p>
            <div className="space-y-3">
              {purchaseItems.filter((item: any) => item.product_id).map((item: any) => (
                <div key={item.id} className="space-y-1">
                  <Label className="text-sm">{item.product_name} <span className="text-muted-foreground">(Qtd: {item.quantity})</span></Label>
                  <Textarea
                    value={itemSerials[item.id] || ""}
                    onChange={(e) => setItemSerials(prev => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder={`Ex: SN001, SN002, SN003\nou um por linha`}
                    rows={2}
                    className="text-xs"
                  />
                  {itemSerials[item.id] && (
                    <p className="text-xs text-muted-foreground">
                      {itemSerials[item.id].split(/[\n,;]+/).filter(s => s.trim()).length} SN(s) informado(s)
                    </p>
                  )}
                </div>
              ))}
              {purchaseItems.filter((item: any) => !item.product_id).length > 0 && (
                <p className="text-xs text-amber-500">⚠ Itens sem vínculo a produto não permitem cadastro de SN.</p>
              )}
            </div>
          </div>
        )}

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-medium">Informações Financeiras</h3>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-muted-foreground">Forma de Pagamento</Label>
              <Select value={formaPagamento} onValueChange={setFormaPagamento} disabled={isReceived}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="avista">À Vista</SelectItem>
                  <SelectItem value="parcelado_boleto">Parcelado - Boleto</SelectItem>
                  <SelectItem value="parcelado_cartao">Parcelado - Cartão</SelectItem>
                  <SelectItem value="pix">PIX</SelectItem>
                  <SelectItem value="transferencia">Transferência</SelectItem>
                  <SelectItem value="boleto">Boleto</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="credito_fornecedor">Crédito Fornecedor</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(formaPagamento === "parcelado_boleto" || formaPagamento === "parcelado_cartao") && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Nº de Parcelas</Label>
                <Input
                  type="number"
                  min="2"
                  value={numeroParcelas}
                  onChange={(e) => setNumeroParcelas(e.target.value)}
                  placeholder="Ex: 3"
                  disabled={isReceived}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-muted-foreground">Frete (R$)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={valorFrete}
                onChange={(e) => setValorFrete(e.target.value)}
                placeholder="0.00"
                disabled={isReceived}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-muted-foreground">Desconto (R$)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
                placeholder="0.00"
                disabled={isReceived}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-muted-foreground">Data de Recebimento</Label>
              <Input
                type="date"
                value={dataRecebimento}
                onChange={(e) => setDataRecebimento(e.target.value)}
                disabled={isReceived}
              />
            </div>
          </div>

          {/* Total final */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Total Final</span>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold">R$ {totalFinal.toFixed(2)}</p>
              {(frete > 0 || desc > 0) && (
                <p className="text-xs text-muted-foreground">
                  Itens: R$ {totalCompra.toFixed(2)}
                  {frete > 0 && ` + Frete: R$ ${frete.toFixed(2)}`}
                  {desc > 0 && ` - Desconto: R$ ${desc.toFixed(2)}`}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-muted-foreground">Observações Financeiras</Label>
            <Textarea
              value={obsFinanceira}
              onChange={(e) => setObsFinanceira(e.target.value)}
              placeholder="Condições de pagamento, dados bancários, etc."
              disabled={isReceived}
            />
          </div>

          {!isReceived && (
            <div className="flex gap-3">
              <Button variant="outline" onClick={handleSaveFinancial} disabled={savingFinancial} className="flex-1">
                {savingFinancial ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Salvar Info Financeira
              </Button>
              <Button onClick={handleConfirmReceiving} disabled={savingFinancial} className="flex-1">
                {savingFinancial ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PackageCheck className="h-4 w-4 mr-2" />}
                Confirmar Recebimento
              </Button>
            </div>
          )}

          {isReceived && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-center">
              <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                ✓ Compra recebida em {(managingPurchase as any).data_recebimento
                  ? format(new Date((managingPurchase as any).data_recebimento + "T12:00:00"), "dd/MM/yyyy")
                  : "—"}
              </p>
              {(managingPurchase as any).forma_pagamento && (
                <p className="text-xs text-muted-foreground mt-1">
                  Pagamento: {(managingPurchase as any).forma_pagamento === "avista" ? "À Vista" : 
                    (managingPurchase as any).forma_pagamento === "parcelado_boleto" ? `Parcelado Boleto (${(managingPurchase as any).numero_parcelas || "?"}x)` :
                    (managingPurchase as any).forma_pagamento === "parcelado_cartao" ? `Parcelado Cartão (${(managingPurchase as any).numero_parcelas || "?"}x)` :
                    (managingPurchase as any).forma_pagamento?.toUpperCase()}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // List view
  return (
    <div className="space-y-4">
      {lowStockProducts && lowStockProducts.length > 0 && (
        <div className="p-3 rounded-lg border flex items-start gap-3 bg-amber-50 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
              {lowStockProducts.length} produto{lowStockProducts.length > 1 ? "s" : ""} abaixo do estoque mínimo
            </p>
            <div className="flex flex-wrap gap-1 mt-1">
              {lowStockProducts.slice(0, 5).map(p => (
                <Badge key={p.id} variant="outline" className="text-xs border-amber-300 text-amber-700 dark:border-amber-500/40 dark:text-amber-300">
                  {p.name} ({Number(p.stock_quantity)}/{Number(p.min_stock)} {p.unit})
                </Badge>
              ))}
              {lowStockProducts.length > 5 && (
                <Badge variant="outline" className="text-xs border-amber-300 text-amber-700 dark:border-amber-500/40 dark:text-amber-300">
                  +{lowStockProducts.length - 5} mais
                </Badge>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-semibold">Compras e Entrada de Mercadorias</h2>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" /> Nova Compra
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Registrar Compra</DialogTitle>
            </DialogHeader>
            <PurchaseOrderForm
              companyId={companyId}
              onSubmit={(data) => savePurchaseMutation.mutate(data)}
              isPending={savePurchaseMutation.isPending}
              variant="internal"
            />
          </DialogContent>
        </Dialog>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Buscar por fornecedor, nota fiscal, observações ou data..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="flex-1"
        />
        <Tabs value={filterTab} onValueChange={setFilterTab}>
          <TabsList className="bg-transparent h-auto p-0 gap-1">
            <TabsTrigger value="todos" className="text-xs px-3 py-1.5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Todos
            </TabsTrigger>
            <TabsTrigger value="em_andamento" className="text-xs px-3 py-1.5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Em andamento
            </TabsTrigger>
            <TabsTrigger value="recebido" className="text-xs px-3 py-1.5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <PackageCheck className="h-3 w-3 mr-1" /> Recebidos
            </TabsTrigger>
            <TabsTrigger value="importacao" className="text-xs px-3 py-1.5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Ship className="h-3 w-3 mr-1" /> Importações
            </TabsTrigger>
            <TabsTrigger value="nacional" className="text-xs px-3 py-1.5 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <ShoppingBag className="h-3 w-3 mr-1" /> Nacionais
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Dynamic Dashboard - reacts to filters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg border bg-card">
          <p className="text-xs text-muted-foreground">Total Compras</p>
          <p className="text-lg font-bold">R$ {totalCompras.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
          <p className="text-xs text-muted-foreground">{filteredPurchases?.length || 0} compra(s){(filterTab !== "todos" || searchTerm.trim()) ? " (filtrado)" : ""}</p>
        </div>
        <div className="p-3 rounded-lg border bg-card">
          <p className="text-xs text-muted-foreground">Total ICMS</p>
          <p className="text-lg font-bold text-primary">R$ {totalIcms.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
        </div>
        <div className="p-3 rounded-lg border bg-card">
          <p className="text-xs text-muted-foreground">Em Andamento</p>
          <p className="text-lg font-bold">{pendingCount}</p>
          {importCount > 0 && <p className="text-xs text-muted-foreground">{importCount} importaç{importCount > 1 ? "ões" : "ão"}</p>}
        </div>
        <div className="p-3 rounded-lg border bg-card">
          <p className="text-xs text-muted-foreground">Recebidos</p>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{receivedCount}</p>
        </div>
      </div>

      <div>
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : sortedPurchases && sortedPurchases.length > 0 ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
               <TableRow>
                  <TableHead>
                    <button onClick={() => toggleSort("date")} className="flex items-center hover:text-foreground transition-colors">
                      Data <SortIcon field="date" />
                    </button>
                  </TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>
                    <button onClick={() => toggleSort("supplier_name")} className="flex items-center hover:text-foreground transition-colors">
                      Fornecedor <SortIcon field="supplier_name" />
                    </button>
                  </TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead>
                    <button onClick={() => toggleSort("status")} className="flex items-center hover:text-foreground transition-colors">
                      Status <SortIcon field="status" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button onClick={() => toggleSort("total")} className="flex items-center justify-end hover:text-foreground transition-colors ml-auto">
                      Total <SortIcon field="total" />
                    </button>
                  </TableHead>
                  <TableHead className="w-24"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedPurchases.map((purchase) => {
                  const statusConf = STATUS_CONFIG[purchase.status] || { label: purchase.status, color: "bg-slate-500" };
                  const fp = (purchase as any).forma_pagamento;
                  return (
                    <TableRow key={purchase.id}>
                      <TableCell>
                        {format(
                          new Date(`${getPurchaseReferenceDate(purchase) || String(purchase.created_at).slice(0, 10)}T12:00:00`),
                          "dd/MM/yy",
                          { locale: ptBR }
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {purchase.tipo === "importacao" ? (
                            <><Ship className="h-3 w-3 mr-1" /> Importação</>
                          ) : "Nacional"}
                        </Badge>
                      </TableCell>
                      <TableCell>{purchase.supplier_name || "—"}</TableCell>
                      <TableCell>
                        {fp ? (
                          <span className="text-xs text-muted-foreground">
                            {fp === "avista" ? "À Vista" : fp === "pix" ? "PIX" : fp === "parcelado_boleto" || fp === "parcelado_cartao" ? `Parcelado ${(purchase as any).numero_parcelas || ""}x` : fp}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={`${statusConf.color} text-white text-xs`}>{statusConf.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        R$ {Number(purchase.total).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Gerenciar"
                            onClick={() => handleOpenManage(purchase)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm("Deseja excluir esta compra?")) {
                                deletePurchaseMutation.mutate(purchase.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-center py-8 text-muted-foreground">Nenhuma compra registrada</p>
        )}
      </div>

      {receivingPurchase && (
        <PurchaseReceivingDialog
          open={receivingDialogOpen}
          onOpenChange={(open) => {
            setReceivingDialogOpen(open);
            if (!open) setReceivingPurchase(null);
          }}
          purchase={receivingPurchase}
          onComplete={async () => {
            try {
              await supabase.from("purchases").update({ status: "recebido" }).eq("id", receivingPurchase.id);
              await supabase.from("purchase_status_history").insert({
                purchase_id: receivingPurchase.id,
                status: "recebido",
                observacao: "Recebimento registrado",
                changed_by: user?.id,
              });
              queryClient.invalidateQueries({ queryKey: ["purchases-internal"] });
            } catch (err) {
              console.error(err);
            }
            setReceivingPurchase(null);
          }}
        />
      )}
    </div>
  );
};

export default ComprasTab;
