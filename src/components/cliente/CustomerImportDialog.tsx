import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Upload, Download, FileSpreadsheet, AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  generateCustomerImportTemplate,
  parseCustomerImportFile,
  CustomerImportRow,
  CustomerImportValidation,
} from "@/lib/customer-import-template";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  isDark: boolean;
  theme: Record<string, string>;
}

/** Detecta valores de telefone gravados por engano no campo "número" do endereço. */
const isPhoneLike = (value?: string | null) => {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  return raw.replace(/\D/g, "").length >= 10 || /^\(\d{2}\)/.test(raw);
};


const CustomerImportDialog = ({ open, onOpenChange, companyId, isDark, theme }: Props) => {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsedRows, setParsedRows] = useState<CustomerImportRow[]>([]);
  const [validationErrors, setValidationErrors] = useState<CustomerImportValidation[]>([]);
  const [step, setStep] = useState<"upload" | "preview">("upload");

  const handleDownloadTemplate = async () => {
    // Busca serviços cadastrados para montar a lista suspensa
    const { data: services } = await supabase
      .from("service_catalog" as any)
      .select("descricao, nome")
      .eq("company_id", companyId)
      .order("descricao");
    const servicesList = (services || []).map((s: any) => String(s.descricao || s.nome || "").trim()).filter(Boolean);
    const blob = generateCustomerImportTemplate(servicesList);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-importacao-clientes.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const { rows, errors } = await parseCustomerImportFile(file);
      setParsedRows(rows);
      setValidationErrors(errors);
      setStep("preview");
    } catch {
      toast.error("Erro ao ler planilha");
    }

    if (fileRef.current) fileRef.current.value = "";
  };

  const importMutation = useMutation({
    mutationFn: async (rows: CustomerImportRow[]) => {
      const BATCH = 50;
      for (let i = 0; i < rows.length; i += BATCH) {
        const batch = rows.slice(i, i + BATCH).map((r) => ({
          company_id: companyId,
          nome: (r.nome || "").slice(0, 255),
          cpf_cnpj: r.cpf_cnpj ? r.cpf_cnpj.replace(/\s+/g, "").slice(0, 18) : null,
          // Número do endereço tem limite de 10 caracteres na emissão fiscal.
          // Quando a planilha traz um telefone nesse campo, ele é redirecionado para "telefone".
          telefone: (r.telefone ? r.telefone.slice(0, 20) : null)
            ?? (isPhoneLike(r.endereco_numero) ? String(r.endereco_numero).slice(0, 20) : null),
          email: r.email ? r.email.replace(/\s+/g, "").slice(0, 255) : null,
          inscricao_estadual: r.inscricao_estadual ? r.inscricao_estadual.replace(/\D/g, "").slice(0, 20) : null,
          indicador_ie: r.indicador_ie || (r.inscricao_estadual ? "1" : "9"),
          endereco_rua: r.endereco_rua ? r.endereco_rua.slice(0, 255) : null,
          endereco_complemento: r.endereco_complemento ? r.endereco_complemento.slice(0, 100) : null,
          endereco_bairro: r.endereco_bairro ? r.endereco_bairro.slice(0, 100) : null,
          endereco_cidade: r.endereco_cidade ? r.endereco_cidade.slice(0, 100) : null,
          endereco_uf: r.endereco_uf ? r.endereco_uf.slice(0, 2) : null,
          endereco_cep: r.endereco_cep ? r.endereco_cep.slice(0, 10) : null,
          endereco_numero: r.endereco_numero
            ? (isPhoneLike(r.endereco_numero) ? "S/N" : r.endereco_numero.slice(0, 10))
            : null,
          data_nascimento: r.data_nascimento || null,
          status_financeiro: r.status_financeiro || "em_dia",
          data_qualificacao: r.data_qualificacao || null,
          tipo_loja: r.tipo_loja || null,
          asc_field: r.asc || null,
          categoria: r.categoria || null,
          cod_prm_matriz: r.cod_prm_matriz || null,
          cod_prm_filial: r.cod_prm_filial || null,
          razao: r.razao || null,
          coordenadas: r.coordenadas || null,
          responsavel: r.responsavel || null,
          cargo: r.cargo || null,
          observacoes: [
            r.observacoes || null,
            (r.plano_servico || r.dia_vencimento || r.usuario_acesso || r.senha_acesso || r.mac_dispositivo)
              ? `[PLANO] Serviço: ${r.plano_servico || "-"} | Venc: ${r.dia_vencimento || "-"} | Usuário: ${r.usuario_acesso || "-"} | Senha: ${r.senha_acesso || "-"} | MAC: ${r.mac_dispositivo || "-"}`
              : null,
          ].filter(Boolean).join("\n") || null,
        }));

        const { error } = await supabase.from("pdv_customers").insert(batch);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-customers"] });
      toast.success(`${parsedRows.length} cliente(s) importado(s) com sucesso!`);
      handleClose();
    },
    onError: (err: any) => {
      toast.error("Erro ao importar clientes: " + (err?.message || "erro desconhecido"));
    },
  });

  const handleClose = () => {
    setParsedRows([]);
    setValidationErrors([]);
    setStep("upload");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className={cn("max-w-2xl w-[95vw] max-h-[90vh] overflow-hidden flex flex-col", isDark && "bg-[#161b22] border-white/10")}>
        <DialogHeader>
          <DialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
            <FileSpreadsheet className="h-5 w-5" />
            Importar Clientes
          </DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-6">
            <div className={cn("p-4 rounded-xl text-center space-y-3", isDark ? "bg-[#111111]/60" : "bg-muted/50")}>
              <Upload className={cn("h-10 w-10 mx-auto", theme.textSecondary)} />
              <p className={cn("text-sm", theme.textSecondary)}>
                Faça o upload de uma planilha XLSX com os dados dos clientes.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                  className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Baixar Modelo
                </Button>
                <Button
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                  className={cn(theme.accentBg, "text-white hover:opacity-90")}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Selecionar Arquivo
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div className={cn("text-xs space-y-1", theme.textSecondary)}>
              <p className="font-semibold">Colunas esperadas:</p>
              <p>Nome/Fantasia*, Razão Social, CPF/CNPJ, Inscrição Estadual, Indicador IE, Endereço, Número, Bairro, Cidade, UF, CEP, Telefone/WhatsApp, Email, Status Financeiro, Plano / Serviço (lista suspensa), Dia de Vencimento, Usuário, Senha, MAC e Observações</p>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn("gap-1", isDark ? "bg-emerald-500/20 text-emerald-400 border-0" : "bg-emerald-100 text-emerald-700 border-0")}>
                <CheckCircle2 className="h-3 w-3" />
                {parsedRows.length} válido(s)
              </Badge>
              {validationErrors.length > 0 && (
                <Badge variant="destructive" className="gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {validationErrors.length} com erro
                </Badge>
              )}
            </div>

            {validationErrors.length > 0 && (
              <div className={cn("p-3 rounded-xl text-xs space-y-1 max-h-24 overflow-y-auto", isDark ? "bg-red-500/10 text-red-400" : "bg-red-50 text-red-600")}>
                {validationErrors.map((v, i) => (
                  <p key={i}>Linha {v.row}: {v.errors.join(", ")}</p>
                ))}
              </div>
            )}

            {parsedRows.length > 0 && (
              <ScrollArea className="flex-1 min-h-0 max-h-[45vh]">
                <div className="space-y-2 pr-2">
                  {parsedRows.slice(0, 50).map((r, i) => (
                    <div
                      key={i}
                      className={cn(
                        "p-3 rounded-lg border text-xs",
                        isDark ? "bg-[#111111]/40 border-white/10" : "bg-muted/30 border-border"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <span className={cn("font-semibold text-sm truncate", theme.textPrimary)}>
                          {r.nome}
                        </span>
                        {r.status_import && (
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            {r.status_import}
                          </Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
                        {r.razao && (
                          <Detail label="Razão" value={r.razao} isDark={isDark} theme={theme} />
                        )}
                        {r.cpf_cnpj && (
                          <Detail label="CNPJ" value={r.cpf_cnpj} isDark={isDark} theme={theme} />
                        )}
                        {r.endereco_uf && (
                          <Detail label="UF" value={r.endereco_uf} isDark={isDark} theme={theme} />
                        )}
                        {r.endereco_cidade && (
                          <Detail label="Cidade" value={r.endereco_cidade} isDark={isDark} theme={theme} />
                        )}
                        {r.responsavel && (
                          <Detail label="Responsável" value={r.responsavel} isDark={isDark} theme={theme} />
                        )}
                        {r.email && (
                          <Detail label="Email" value={r.email} isDark={isDark} theme={theme} />
                        )}
                        {r.telefone && (
                          <Detail label="Telefone" value={r.telefone} isDark={isDark} theme={theme} />
                        )}
                        {r.categoria && (
                          <Detail label="Categoria" value={r.categoria} isDark={isDark} theme={theme} />
                        )}
                        {r.plano_servico && (
                          <Detail label="Plano" value={r.plano_servico} isDark={isDark} theme={theme} />
                        )}
                        {r.dia_vencimento && (
                          <Detail label="Dia Venc." value={r.dia_vencimento} isDark={isDark} theme={theme} />
                        )}
                        {r.usuario_acesso && (
                          <Detail label="Usuário" value={r.usuario_acesso} isDark={isDark} theme={theme} />
                        )}
                        {r.mac_dispositivo && (
                          <Detail label="MAC" value={r.mac_dispositivo} isDark={isDark} theme={theme} />
                        )}
                      </div>
                    </div>
                  ))}
                  {parsedRows.length > 50 && (
                    <p className={cn("text-center text-xs py-2", theme.textSecondary)}>
                      ... e mais {parsedRows.length - 50} clientes
                    </p>
                  )}
                </div>
              </ScrollArea>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
              <Button
                variant="outline"
                onClick={() => setStep("upload")}
                className={cn(isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}
              >
                Voltar
              </Button>
              <Button
                onClick={() => importMutation.mutate(parsedRows)}
                disabled={parsedRows.length === 0 || importMutation.isPending}
                className={cn(theme.accentBg, "text-white hover:opacity-90")}
              >
                {importMutation.isPending ? "Importando..." : `Importar ${parsedRows.length} cliente(s)`}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

function Detail({ label, value, isDark, theme }: { label: string; value: string; isDark: boolean; theme: Record<string, string> }) {
  return (
    <div className="truncate">
      <span className={cn("opacity-60", theme.textSecondary)}>{label}: </span>
      <span className={theme.textPrimary}>{value}</span>
    </div>
  );
}

export default CustomerImportDialog;
