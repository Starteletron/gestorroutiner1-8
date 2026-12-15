import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShoppingCart, CheckCircle, Loader2, Receipt, Paperclip, X, FileText, UserCheck, Truck, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import type { StoreCustomerSession } from "@/components/loja/StoreLoginDialog";

interface StoreOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  customerSession: StoreCustomerSession;
  productId?: string;
  kitId?: string;
  productName: string;
  unitPrice: number;
  primary: string;
  maxQuantity?: number | null;
}

interface ParcelaConfig {
  parcelas: number;
  entrada_percent: number;
}

const PAYMENT_METHODS = [
  { value: "pix", label: "Pix" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "cartao_credito", label: "Cartão de Crédito" },
  { value: "cartao_debito", label: "Cartão de Débito" },
  { value: "boleto", label: "Boleto" },
  { value: "financiamento", label: "Financiamento" },
];

const METHODS_WITHOUT_RECEIPT = ["dinheiro", "financiamento"];

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const StoreOrderDialog = ({
  open,
  onOpenChange,
  companyId,
  customerSession,
  productId,
  kitId,
  productName,
  unitPrice,
  primary,
  maxQuantity,
}: StoreOrderDialogProps) => {
  const [quantity, setQuantity] = useState(1);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("pix");
  const [parcelas, setParcelas] = useState(1);
  const [observation, setObservation] = useState("");
  const [formaEntrega, setFormaEntrega] = useState("retirada");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [parcelasConfig, setParcelasConfig] = useState<ParcelaConfig[]>([]);
  const [taxaBoletoPercent, setTaxaBoletoPercent] = useState(1);
  const [pixChave, setPixChave] = useState<string>("");
  const [pixTipo, setPixTipo] = useState<string>("");
  const [pixQrcodeUrl, setPixQrcodeUrl] = useState<string>("");
  const [comprovante, setComprovante] = useState<File | null>(null);
  const [vendedorId, setVendedorId] = useState("");
  const [pixCopied, setPixCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch vendedores (active members of the company)
  const { data: vendedores = [] } = useQuery({
    queryKey: ["store-vendedores", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const subtotal = unitPrice * quantity;
  const boletoFee = paymentMethod === "boleto" ? subtotal * (taxaBoletoPercent / 100) : 0;
  const total = subtotal + boletoFee;
  const requiresReceipt = !METHODS_WITHOUT_RECEIPT.includes(paymentMethod);

  // Fetch company boleto config
  useEffect(() => {
    if (!companyId || !open) return;
    supabase
      .from("companies")
      .select("configuracoes")
      .eq("id", companyId)
      .single()
      .then(({ data }) => {
        const cfg = data?.configuracoes as Record<string, any> | null;
        const opts = cfg?.pdv_parcelas_boleto as ParcelaConfig[] | undefined;
        setParcelasConfig(opts && opts.length > 0 ? opts : []);
        setTaxaBoletoPercent(cfg?.pdv_taxa_boleto ?? 1);
        setPixChave(cfg?.pdv_pix_chave ?? "");
        setPixTipo(cfg?.pdv_pix_tipo ?? "");
        setPixQrcodeUrl(cfg?.pdv_pix_qrcode_url ?? "");
      });
  }, [companyId, open]);

  // Reset parcelas when payment method changes
  useEffect(() => {
    if (paymentMethod !== "boleto") setParcelas(1);
  }, [paymentMethod]);

  const selectedOpt = parcelasConfig.find((o) => o.parcelas === parcelas);
  const entrada = selectedOpt ? total * (selectedOpt.entrada_percent / 100) : 0;
  const restante = total - entrada;
  const valorParcela = parcelas > 1 && selectedOpt ? restante / selectedOpt.parcelas : total;
  const uploadComprovante = async (): Promise<string | null> => {
    if (!comprovante) return null;
    const ext = comprovante.name.split(".").pop() || "jpg";
    const path = `${companyId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage
      .from("order-receipts")
      .upload(path, comprovante);
    if (error) throw error;
    const { data: urlData } = supabase.storage
      .from("order-receipts")
      .getPublicUrl(path);
    return urlData.publicUrl;
  };

  const handleSubmit = async () => {
    setEmailSentTo(null);
    setEmailNotice(null);
    if (requiresReceipt && !comprovante) {
      toast.error("Anexe o comprovante de pagamento para continuar.");
      return;
    }
    if (vendedores.length > 0 && !vendedorId) {
      toast.error("Selecione o vendedor responsável.");
      return;
    }
    setLoading(true);
    try {
      let comprovanteUrl: string | null = null;
      if (comprovante) {
        comprovanteUrl = await uploadComprovante();
      }
      const { data, error } = await supabase.from("store_orders").insert({
        company_id: companyId,
        customer_id: customerSession.customer_id,
        product_id: productId || null,
        kit_id: kitId || null,
        produto_nome: productName,
        quantidade: quantity,
        preco_unitario: unitPrice,
        preco_total: total,
        forma_pagamento: paymentMethod,
        observacao: observation || null,
        parcelas: parcelas,
        comprovante_url: comprovanteUrl,
        vendedor_id: vendedorId || null,
        salesperson_id: customerSession.member_id || vendedorId || null,
        forma_entrega: formaEntrega,
      } as any).select('order_number').single();
      if (error) throw error;
      const oNum = (data as any)?.order_number || null;
      setOrderNumber(oNum);
      setSuccess(true);

      try {
        const { data: emailResult, error: emailError } = await supabase.functions.invoke("notify-store-order", {
          body: {
            company_id: companyId,
            order_number: oNum,
            customer_name: customerSession.nome || "Cliente",
            customer_level: customerSession.nivel_confianca || "",
            items: [{ nome: productName, quantidade: quantity, preco_unitario: unitPrice, preco_total: total, preco_original: unitPrice, desconto_valor: 0, desconto_nome: null }],
            forma_pagamento: paymentMethod,
            total,
            observacao: observation || undefined,
            comprovante_url: comprovanteUrl || undefined,
            parcelas: parcelas > 1 ? parcelas : undefined,
            entrada: parcelas > 1 && selectedOpt ? entrada : undefined,
            valor_parcela: parcelas > 1 && selectedOpt ? valorParcela : undefined,
            forma_entrega: formaEntrega || undefined,
          },
        });

        if (emailError) {
          console.warn("Email notification failed:", emailError);
          setEmailSentTo(null);
          setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
        } else if (emailResult?.success && emailResult?.email_sent_to) {
          setEmailSentTo(emailResult.email_sent_to);
          setEmailNotice(`📧 Notificação enviada para ${emailResult.email_sent_to}`);
        } else if (emailResult?.skipped) {
          setEmailSentTo(null);
          setEmailNotice("⚠️ Nenhum e-mail de pedidos está configurado no site.");
        } else {
          setEmailSentTo(null);
          setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
        }
      } catch (e) {
        console.warn("Email notification failed:", e);
        setEmailSentTo(null);
        setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
      }
    } catch (err) {
      console.error("Order error:", err);
      toast.error("Erro ao enviar pedido. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
    setTimeout(() => {
      setQuantity(1);
      setPaymentMethod("pix");
      setParcelas(1);
      setObservation("");
      setComprovante(null);
      setVendedorId("");
      setFormaEntrega("retirada");
      setOrderNumber(null);
      setEmailSentTo(null);
      setEmailNotice(null);
      setSuccess(false);
      setPixCopied(false);
    }, 300);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Arquivo muito grande. Máximo 10MB.");
      return;
    }
    setComprovante(file);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-md max-h-[90vh] overflow-y-auto">
        {success ? (
          <div className="flex flex-col items-center py-8 gap-4">
            <CheckCircle className="h-16 w-16" style={{ color: primary }} />
            <h2 className="text-xl font-bold text-slate-800">Pedido Realizado!</h2>
            {orderNumber && (
              <span className="text-sm font-mono font-bold px-3 py-1 rounded-lg bg-slate-100 text-slate-600">
                Pedido #{orderNumber}
              </span>
            )}
            <p className="text-sm text-slate-500 text-center break-words [overflow-wrap:anywhere]">
              Seu pedido de <strong className="break-words [overflow-wrap:anywhere]">{productName}</strong> foi enviado com sucesso.
              A loja entrará em contato em breve.
            </p>
            {emailNotice && (
              <p className="text-xs text-slate-400 text-center">
                {emailSentTo ? (
                  <>📧 Notificação enviada para <span className="font-semibold text-slate-600">{emailSentTo}</span></>
                ) : (
                  emailNotice
                )}
              </p>
            )}
            <div className="bg-slate-50 rounded-lg p-4 w-full space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Quantidade:</span>
                <span className="font-medium">{quantity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total:</span>
                <span className="font-bold" style={{ color: primary }}>{formatPrice(total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pagamento:</span>
                <span className="font-medium">
                  {PAYMENT_METHODS.find(m => m.value === paymentMethod)?.label}
                  {paymentMethod === "boleto" && parcelas > 1 && ` (${parcelas}x)`}
                </span>
              </div>
              {paymentMethod === "boleto" && parcelas > 1 && selectedOpt && (
                <>
                  {selectedOpt.entrada_percent > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Entrada ({selectedOpt.entrada_percent}%):</span>
                      <span className="font-medium">{formatPrice(entrada)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">{parcelas}x de:</span>
                    <span className="font-medium">{formatPrice(valorParcela)}</span>
                  </div>
                </>
              )}
              {comprovante && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Comprovante:</span>
                  <span className="font-medium text-emerald-600">✓ Enviado</span>
                </div>
              )}
            </div>
            <button
              onClick={handleClose}
              className="w-full py-3 rounded-xl text-white font-bold mt-2"
              style={{ backgroundColor: primary }}
            >
              Fechar
            </button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Fazer Pedido</DialogTitle>
            </DialogHeader>
            <div className="space-y-5 pt-2">
              {/* Product info */}
              <div className="bg-slate-50 rounded-lg p-4 min-w-0 overflow-hidden">
                <p
                  className="text-sm font-semibold text-slate-800 leading-snug break-words [overflow-wrap:anywhere]"
                  title={productName}
                >
                  {productName}
                </p>
                <p className="text-lg font-extrabold mt-1" style={{ color: primary }}>
                  {formatPrice(unitPrice)}
                </p>
              </div>

              {/* Quantity */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Quantidade</label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="w-10 h-10 rounded-lg border border-slate-200 text-lg font-bold hover:bg-slate-50"
                    disabled={quantity <= 1}
                  >
                    −
                  </button>
                  <Input
                    type="number"
                    min={1}
                    max={maxQuantity ?? undefined}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 1;
                      setQuantity(Math.max(1, maxQuantity ? Math.min(val, maxQuantity) : val));
                    }}
                    className="w-20 text-center font-bold"
                  />
                  <button
                    onClick={() => setQuantity(maxQuantity ? Math.min(quantity + 1, maxQuantity) : quantity + 1)}
                    className="w-10 h-10 rounded-lg border border-slate-200 text-lg font-bold hover:bg-slate-50"
                    disabled={maxQuantity != null && quantity >= maxQuantity}
                  >
                    +
                  </button>
                  {maxQuantity != null && (
                    <span className="text-xs text-slate-400 break-words [overflow-wrap:anywhere]">
                      {maxQuantity} disponíveis
                    </span>
                  )}
                </div>
              </div>

              {/* Payment method */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Forma de Pagamento</label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* PIX QR Code and Copy Key */}
              {paymentMethod === "pix" && pixChave && (
                <div className="space-y-3 p-4 rounded-xl border border-emerald-200 bg-emerald-50">
                  <div className="text-center">
                    <p className="text-sm font-semibold text-emerald-800 mb-1">Pagamento via PIX</p>
                    <p className="text-xs text-emerald-600">Escaneie o QR Code ou copie a chave para pagar</p>
                  </div>
                  <div className="flex justify-center">
                    <img
                      src={pixQrcodeUrl || `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(pixChave)}&margin=8`}
                      alt="QR Code PIX"
                      className="w-[180px] h-[180px] rounded-lg border border-emerald-200 bg-white p-1 object-contain"
                    />
                  </div>
                  <div className="space-y-1.5">
                    {pixTipo && (
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 text-center">
                        Chave {pixTipo === "aleatoria" ? "Aleatória" : pixTipo.toUpperCase()}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-white rounded-lg border border-emerald-200 px-3 py-2 text-sm font-mono text-slate-700 truncate">
                        {pixChave}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(pixChave);
                          setPixCopied(true);
                          toast.success("Chave PIX copiada!");
                          setTimeout(() => setPixCopied(false), 2000);
                        }}
                        className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white transition-colors"
                        style={{ backgroundColor: pixCopied ? "#059669" : primary }}
                      >
                        {pixCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {pixCopied ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Boleto installments */}
              {paymentMethod === "boleto" && (() => {
                if (customerSession.status_financeiro === "pendente") return (
                  <div className="text-xs p-3 rounded-lg text-center bg-amber-50 text-amber-700 border border-amber-200">
                    Clientes com status financeiro pendente não podem parcelar no boleto. O pedido será à vista.
                  </div>
                );
                if (parcelasConfig.length === 0) return (
                  <div className="text-xs p-3 rounded-lg text-center bg-amber-50 text-amber-700 border border-amber-200">
                    Nenhuma opção de parcelamento configurada pela loja. O pedido será à vista.
                  </div>
                );
                return (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5" />
                      Parcelamento (Boleto)
                    </label>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setParcelas(1)}
                        className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all text-center ${
                          parcelas === 1
                            ? "border-slate-800 bg-slate-800/10 text-slate-800 shadow-sm"
                            : "border-slate-200 text-slate-500 hover:border-slate-300"
                        }`}
                      >
                        <div>1x (à vista)</div>
                        {total > 0 && <div className="text-[10px] opacity-70">{formatPrice(total)}</div>}
                      </button>
                      {[...parcelasConfig].sort((a, b) => a.parcelas - b.parcelas).map((opt) => {
                        const e = total * (opt.entrada_percent / 100);
                        const r = total - e;
                        const vp = r / opt.parcelas;
                        return (
                          <button
                            key={opt.parcelas}
                            type="button"
                            onClick={() => setParcelas(opt.parcelas)}
                            className={`px-3 py-2 rounded-lg border text-xs font-bold transition-all text-center min-w-[90px] ${
                              parcelas === opt.parcelas
                                ? "border-slate-800 bg-slate-800/10 text-slate-800 shadow-sm"
                                : "border-slate-200 text-slate-500 hover:border-slate-300"
                            }`}
                          >
                            <div>{opt.parcelas}x</div>
                            {total > 0 && (
                              <div className="text-[10px] opacity-70">
                                {opt.entrada_percent > 0 && `Entrada ${opt.entrada_percent}%`}
                                {opt.entrada_percent > 0 && <br />}
                                {formatPrice(vp)}/parcela
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Comprovante upload */}
              {requiresReceipt && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5" />
                    Comprovante de Pagamento <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {comprovante ? (
                    <div className="flex items-center gap-3 p-3 rounded-lg border border-emerald-200 bg-emerald-50">
                      <FileText className="h-5 w-5 text-emerald-600 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-emerald-800 truncate">{comprovante.name}</p>
                        <p className="text-[10px] text-emerald-600">
                          {(comprovante.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setComprovante(null)}
                        className="p-1 rounded-full hover:bg-emerald-100 text-emerald-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-slate-300 hover:border-slate-400 text-slate-500 hover:text-slate-600 transition-colors"
                    >
                      <Paperclip className="h-4 w-4" />
                      <span className="text-sm font-medium">Anexar comprovante (imagem ou PDF)</span>
                    </button>
                  )}
                </div>
              )}

              {/* Vendedor */}
              {vendedores.length > 0 && (
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" />
                    Vendedor <span className="text-red-500">*</span>
                  </label>
                  <Select value={vendedorId} onValueChange={setVendedorId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o vendedor" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendedores.map((v: any) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.nome}{v.funcao ? ` (${v.funcao})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Shipping method */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5" />
                  Forma de Entrega
                </label>
                <Select value={formaEntrega} onValueChange={setFormaEntrega}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retirada">Retirada no local</SelectItem>
                    <SelectItem value="entrega">Entrega / Envio</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Observation */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Observação (opcional)</label>
                <Textarea
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder="Alguma observação sobre o pedido..."
                  rows={2}
                  maxLength={500}
                />
              </div>

              {/* Total */}
              <div className="border-t pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">Subtotal:</span>
                  <span className="text-sm font-medium text-slate-600">{formatPrice(subtotal)}</span>
                </div>
                {boletoFee > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-500">Taxa boleto ({taxaBoletoPercent}%):</span>
                    <span className="text-sm font-medium text-slate-600">+ {formatPrice(boletoFee)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">Total do pedido:</span>
                  <span className="text-2xl font-extrabold" style={{ color: primary }}>
                    {formatPrice(total)}
                  </span>
                </div>

                {/* Boleto breakdown */}
                {paymentMethod === "boleto" && parcelas > 1 && selectedOpt && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Detalhamento do Parcelamento
                    </div>
                    {selectedOpt.entrada_percent > 0 && (
                      <div className="flex justify-between items-center p-2 rounded-lg bg-emerald-50">
                         <div className="flex items-center gap-2">
                           <div className="w-2 h-2 rounded-full bg-emerald-500" />
                           <span className="text-sm font-medium text-emerald-700">
                             Entrada ({selectedOpt.entrada_percent}%) — via Pix
                           </span>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-emerald-700">
                          {formatPrice(entrada)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center p-2 rounded-lg bg-slate-100">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-slate-600" />
                        <span className="text-sm font-medium text-slate-700">
                          {selectedOpt.parcelas}x de {formatPrice(valorParcela)}
                        </span>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-slate-700">
                        Saldo: {formatPrice(restante)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit */}
              <button
                onClick={handleSubmit}
                disabled={loading || (requiresReceipt && !comprovante)}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl text-white font-bold text-base transition-all hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: primary }}
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <ShoppingCart className="h-5 w-5" />
                    Confirmar Pedido
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default StoreOrderDialog;
