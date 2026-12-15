import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, User, IdCard, Car, Package, ShieldCheck, Clock, PackageCheck, Truck, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const DEFAULT_EXPEDICAO_CONFIG = {
  prazo_separacao_horas: 24,
  prazo_despacho_horas: 48,
  prazo_entrega_dias: 5,
  prazo_retirada_dias: 7,
  alerta_atraso_horas: 12,
};

interface PickupCustomerDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  customerId: string;
  orderNumber: string;
  primary?: string;
  onSubmitted?: () => void;
}

const PickupCustomerDataDialog = ({
  open,
  onOpenChange,
  companyId,
  customerId,
  orderNumber,
  primary = "#0ea5e9",
  onSubmitted,
}: PickupCustomerDataDialogProps) => {
  const [recebedorNome, setRecebedorNome] = useState("");
  const [recebedorCpf, setRecebedorCpf] = useState("");
  const [recebedorRg, setRecebedorRg] = useState("");
  const [veiculoModelo, setVeiculoModelo] = useState("");
  const [veiculoCor, setVeiculoCor] = useState("");
  const [veiculoPlaca, setVeiculoPlaca] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const { data: expedicaoConfig } = useQuery({
    queryKey: ["expedicao-config-public", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId)
        .maybeSingle();
      const cfg = (data?.configuracoes as any)?.expedicao_config || {};
      return { ...DEFAULT_EXPEDICAO_CONFIG, ...cfg };
    },
    enabled: !!companyId && open,
  });

  const config = expedicaoConfig || DEFAULT_EXPEDICAO_CONFIG;

  const estimatedPickupDate = useMemo(() => {
    const dias = Number(config.prazo_retirada_dias) || 7;
    const horasDespacho = Number(config.prazo_despacho_horas) || 48;
    const date = new Date();
    date.setHours(date.getHours() + horasDespacho);
    date.setDate(date.getDate() + dias);
    return date;
  }, [config]);

  useEffect(() => {
    if (open) {
      setRecebedorNome("");
      setRecebedorCpf("");
      setRecebedorRg("");
      setVeiculoModelo("");
      setVeiculoCor("");
      setVeiculoPlaca("");
      setSaving(false);
      setSubmitted(false);
    }
  }, [open, orderNumber]);

  const filledRequired = [recebedorNome, recebedorCpf].filter((v) => v.trim()).length;
  const progress = Math.round((filledRequired / 2) * 100);

  const handleSubmit = async () => {
    if (!recebedorNome.trim()) {
      toast.error("Informe o nome de quem vai retirar.");
      return;
    }
    if (!recebedorCpf.trim()) {
      toast.error("Informe o CPF de quem vai retirar.");
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("submit_store_order_pickup_data" as any, {
        p_company_id: companyId,
        p_customer_id: customerId,
        p_order_number: orderNumber,
        p_recebedor_nome: recebedorNome.trim(),
        p_recebedor_cpf: recebedorCpf.trim(),
        p_recebedor_rg: recebedorRg.trim() || null,
        p_veiculo_placa: veiculoPlaca.trim() || null,
        p_veiculo_modelo: veiculoModelo.trim() || null,
        p_veiculo_cor: veiculoCor.trim() || null,
      });

      if (error) throw error;
      const result = data as { success: boolean; error?: string };
      if (!result?.success) {
        toast.error(result?.error || "Erro ao enviar dados.");
        return;
      }

      toast.success("Dados enviados! O armazém foi notificado.");
      setSubmitted(true);
      onSubmitted?.();
    } catch (err: any) {
      console.error("Error submitting pickup data:", err);
      toast.error(err?.message || "Erro ao enviar dados.");
    } finally {
      setSaving(false);
    }
  };

  const formatDateBR = (d: Date) =>
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden gap-0">
        {/* Hero */}
        <div
          className="relative px-6 pt-6 pb-5 text-white"
          style={{ background: `linear-gradient(135deg, ${primary}, ${primary}cc)` }}
        >
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,white,transparent_60%)]" />
          <DialogHeader className="relative space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm ring-1 ring-white/20">
                <Package className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <DialogTitle className="text-lg font-semibold tracking-tight text-white">
                  Dados para Retirada
                </DialogTitle>
                <p className="text-xs text-white/85 mt-0.5">
                  Pedido <span className="font-mono font-semibold">#{orderNumber}</span> · informe quem vai retirar a mercadoria
                </p>
              </div>
            </div>

            <div className="relative pt-2">
              <div className="flex items-center justify-between text-[11px] text-white/85 mb-1.5">
                <span>Campos obrigatórios</span>
                <span className="font-medium">{filledRequired}/2</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </DialogHeader>
        </div>

        {submitted ? (
          <div className="space-y-4 px-6 py-5 max-h-[65vh] overflow-y-auto">
            <section className="rounded-xl border-2 border-emerald-500/30 bg-emerald-500/5 p-4 text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold">Dados enviados com sucesso!</h3>
              <p className="text-xs text-muted-foreground">
                O armazém foi notificado e iniciará o processo de separação.
              </p>
            </section>

            <section className="rounded-xl border bg-card/50 p-4 space-y-3">
              <header className="flex items-center gap-2 pb-1 border-b">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold leading-none">Prazos do seu pedido</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Estimativas a partir desta data</p>
                </div>
              </header>

              <div className="space-y-2">
                <div className="flex items-start gap-3 rounded-lg border bg-background p-3">
                  <PackageCheck className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium">Separação no armazém</p>
                    <p className="text-[11px] text-muted-foreground">
                      Em até <strong>{config.prazo_separacao_horas}h</strong> os produtos serão separados e conferidos.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-lg border bg-background p-3">
                  <Truck className="h-4 w-4 text-sky-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium">Liberação para retirada</p>
                    <p className="text-[11px] text-muted-foreground">
                      Em até <strong>{config.prazo_despacho_horas}h</strong> a mercadoria estará pronta para ser retirada.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-lg border bg-background p-3">
                  <Package className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium">Prazo final para retirada</p>
                    <p className="text-[11px] text-muted-foreground">
                      Você tem até <strong>{config.prazo_retirada_dias} dias</strong> após a liberação para retirar.
                      Estimativa: <strong>{formatDateBR(estimatedPickupDate)}</strong>.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-500">Importante</p>
                    <p className="text-[11px] text-muted-foreground">
                      A retirada deve ser feita pelo recebedor informado, com documento original.
                      Não comparecendo no prazo, contate o estabelecimento.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : (
        <div className="space-y-4 px-6 py-5 max-h-[65vh] overflow-y-auto">
          {/* Receiver */}
          <section className="rounded-xl border bg-card/50 p-4 space-y-3">
            <header className="flex items-center gap-2 pb-1 border-b">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold leading-none">Quem vai retirar</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">Pessoa física que comparecerá ao local</p>
              </div>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Nome completo <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={recebedorNome}
                    onChange={(e) => setRecebedorNome(e.target.value)}
                    placeholder="Nome do recebedor"
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  CPF <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={recebedorCpf}
                    onChange={(e) => setRecebedorCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">RG (opcional)</Label>
                <div className="relative">
                  <IdCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={recebedorRg}
                    onChange={(e) => setRecebedorRg(e.target.value)}
                    placeholder="00.000.000-0"
                    className="pl-10"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Vehicle */}
          <section className="rounded-xl border bg-card/50 p-4 space-y-3">
            <header className="flex items-center gap-2 pb-1 border-b">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-500/10 text-sky-600">
                <Car className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold leading-none">Veículo (opcional)</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">Ajuda o armazém a identificar o veículo na retirada</p>
              </div>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Modelo</Label>
                <Input
                  value={veiculoModelo}
                  onChange={(e) => setVeiculoModelo(e.target.value)}
                  placeholder="Ex: Fiat Strada"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Cor</Label>
                <Input
                  value={veiculoCor}
                  onChange={(e) => setVeiculoCor(e.target.value)}
                  placeholder="Ex: Branca"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Placa</Label>
                <Input
                  value={veiculoPlaca}
                  onChange={(e) => setVeiculoPlaca(e.target.value.toUpperCase())}
                  placeholder="ABC-1234"
                  maxLength={8}
                  className="font-mono uppercase"
                />
              </div>
            </div>
          </section>

          {/* Deadlines preview */}
          <section className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
            <header className="flex items-center gap-2 pb-1 border-b border-primary/10">
              <Clock className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold leading-none">Prazos após o envio</h3>
            </header>
            <ul className="text-[11px] text-muted-foreground space-y-1 pl-1">
              <li>• Separação em até <strong>{config.prazo_separacao_horas}h</strong></li>
              <li>• Liberação para retirada em até <strong>{config.prazo_despacho_horas}h</strong></li>
              <li>• Você terá <strong>{config.prazo_retirada_dias} dias</strong> para retirar a mercadoria</li>
            </ul>
          </section>
        </div>
        )}

        <DialogFooter className="gap-2 px-6 py-4 border-t bg-muted/30">
          {submitted ? (
            <Button onClick={() => onOpenChange(false)} className="gap-2 w-full sm:w-auto" style={{ backgroundColor: primary }}>
              <ShieldCheck className="h-4 w-4" />
              Entendi, fechar
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={saving || !recebedorNome.trim() || !recebedorCpf.trim()}
                className="gap-2"
                style={{ backgroundColor: primary }}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {saving ? "Enviando..." : "Enviar Dados"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PickupCustomerDataDialog;
