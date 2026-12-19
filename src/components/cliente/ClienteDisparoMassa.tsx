import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Send, UploadCloud, Play, Pause, CheckCircle2, MessageSquare, Image as ImageIcon } from "lucide-react";

export default function ClienteDisparoMassa() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;

  const [mensagem, setMensagem] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "pendente" | "em_dia">("todos");
  const [busca, setBusca] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [executando, setExecutando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [intervaloSegundos, setIntervaloSegundos] = useState(3);

  const templates = [
    { label: "Cobrança Amigável", text: "Olá {nome}, tudo bem? Identificamos pendência em seu cadastro. Podemos alinhar pagamento por aqui?" },
    { label: "Promoção Especial", text: "Olá {nome}! Temos condição imperdível válida hoje para você. Quer conferir?" },
    { label: "Lembrete de Vencimento", text: "Oi {nome}! Passando para lembrar da fatura com vencimento próximo. Conte conosco para dúvidas!" },
    { label: "Boas-Vindas", text: "Olá {nome}, seja muito bem-vindo(a)! Ficamos felizes em ter você como cliente." },
  ];

  const { data: customers = [] } = useQuery({
    queryKey: ["disparo-customers", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome, telefone, status_financeiro")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const filteredCustomers = useMemo(() => {
    const normalize = (value?: string | null) =>
      (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");
    const tokens = normalize(busca).split(" ").filter(Boolean);
    return customers.filter((c: any) => {
      if (!c.telefone) return false;
      if (filtro !== "todos" && c.status_financeiro !== filtro) return false;
      if (tokens.length === 0) return true;
      const haystack = normalize([c.nome, c.telefone, c.status_financeiro].filter(Boolean).join(" "));
      const digitsHaystack = onlyDigits(c.telefone);
      return tokens.every((t) => {
        if (haystack.includes(t)) return true;
        const d = onlyDigits(t);
        return d.length >= 2 && /^[\d.\-/()+]+$/.test(t) && digitsHaystack.includes(d);
      });
    });
  }, [customers, filtro, busca]);

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredCustomers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCustomers.map((c) => c.id)));
    }
  };

  const toggleCustomer = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFileUpload = async (file: File) => {
    if (!companyId) return;
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `${companyId}/disparo/${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("company-documents")
        .upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = await supabase.storage
        .from("company-documents")
        .createSignedUrl(path, 60 * 60 * 24 * 30);
      if (data?.signedUrl) {
        setMediaUrl(data.signedUrl);
        toast.success("Arquivo de mídia carregado com sucesso!");
      }
    } catch (e: any) {
      toast.error(e.message || "Falha ao fazer upload da mídia");
    }
  };

  const handleDisparar = async () => {
    const targetCustomers = filteredCustomers.filter((c) => selectedIds.has(c.id));
    if (targetCustomers.length === 0) {
      toast.error("Selecione pelo menos um cliente com telefone cadastrado");
      return;
    }
    if (!mensagem.trim()) {
      toast.error("Escreva uma mensagem antes de iniciar o disparo");
      return;
    }

    setExecutando(true);
    setProgresso(0);

    for (let i = 0; i < targetCustomers.length; i++) {
      const c = targetCustomers[i];
      const renderedMsg = mensagem.replace(/\{nome\}/gi, c.nome || "Cliente");
      const cleanPhone = String(c.telefone || "").replace(/\D/g, "");

      if (cleanPhone) {
        const waUrl = `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(renderedMsg)}`;
        window.open(waUrl, "_blank");
      }

      setProgresso(Math.round(((i + 1) / targetCustomers.length) * 100));
      if (i < targetCustomers.length - 1) {
        await new Promise((res) => setTimeout(res, intervaloSegundos * 1000));
      }
    }

    setExecutando(false);
    toast.success("Disparo em lote concluído!");
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full min-w-0">
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="h-4 w-4" /> Mensagem & Configurações
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Modelos Rápidos (Templates)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((t) => (
                    <Button
                      key={t.label}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs h-7"
                      onClick={() => setMensagem(t.text)}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Mensagem</Label>
                <Textarea
                  rows={5}
                  placeholder="Escreva o texto do disparo. Use {nome} para personalizar."
                  value={mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Mídia Anexa (Imagem ou Documento)</Label>
                <div className="flex gap-2">
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                  {mediaUrl && (
                    <Badge variant="secondary" className="flex items-center gap-1 shrink-0">
                      <ImageIcon className="h-3 w-3" /> Mídia pronta
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Intervalo entre Envios</Label>
                  <select
                    className="w-full h-10 border rounded-md px-3 bg-background text-sm"
                    value={intervaloSegundos}
                    onChange={(e) => setIntervaloSegundos(Number(e.target.value))}
                  >
                    <option value={2}>2 segundos</option>
                    <option value={3}>3 segundos</option>
                    <option value={5}>5 segundos</option>
                    <option value={10}>10 segundos</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Filtro Rápido</Label>
                  <select
                    className="w-full h-10 border rounded-md px-3 bg-background text-sm"
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value as any)}
                  >
                    <option value="todos">Todos com WhatsApp</option>
                    <option value="pendente">Apenas Pendentes Financeiros</option>
                    <option value="em_dia">Apenas Em Dia</option>
                  </select>
                </div>
              </div>

              {executando && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Progresso do Disparo</span>
                    <span>{progresso}%</span>
                  </div>
                  <Progress value={progresso} className="h-2" />
                </div>
              )}

              <Button
                onClick={handleDisparar}
                disabled={executando || selectedIds.size === 0}
                className="w-full gap-2"
              >
                <Send className="h-4 w-4" />
                {executando ? "Disparando na Fila..." : `Iniciar Disparo (${selectedIds.size} selecionados)`}
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-3 flex flex-col gap-2">
              <div className="flex items-center justify-between w-full gap-2">
                <CardTitle className="text-sm font-semibold">
                  Destinatários ({filteredCustomers.length})
                </CardTitle>
                <Button size="sm" variant="ghost" className="h-7 text-xs shrink-0" onClick={toggleSelectAll}>
                  {selectedIds.size === filteredCustomers.length && filteredCustomers.length > 0 ? "Desmarcar" : "Todos"}
                </Button>
              </div>
              <Input
                type="search"
                placeholder="Buscar cliente por nome, CPF/CNPJ ou telefone..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="h-9 text-xs w-full min-w-0"
              />
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-auto max-h-[420px] divide-y">
              {filteredCustomers.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground text-center">Nenhum cliente disponível no filtro.</p>
              ) : (
                filteredCustomers.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-3 p-3 text-xs hover:bg-muted/40 cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedIds.has(c.id)}
                      onCheckedChange={() => toggleCustomer(c.id)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{c.nome}</p>
                      <p className="text-muted-foreground font-mono text-[11px]">{c.telefone}</p>
                    </div>
                    {c.status_financeiro && (
                      <Badge variant="outline" className="text-[9px]">
                        {c.status_financeiro}
                      </Badge>
                    )}
                  </label>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
