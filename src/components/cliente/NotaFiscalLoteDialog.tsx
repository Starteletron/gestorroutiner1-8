import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Loader2, 
  FileStack, 
  Building2, 
  CheckCircle2,
  AlertCircle,
  Search
} from "lucide-react";

interface Tomador {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  email?: string;
  telefone?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
}

interface NotaFiscalLoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface LoteItem {
  tomadorId: string;
  descricao_servico: string;
  valor_servico: string;
  observacoes: string;
}

const formatEndereco = (tomador: Tomador): string => {
  const parts: string[] = [];
  if (tomador.endereco_rua) {
    let rua = tomador.endereco_rua;
    if (tomador.endereco_numero) rua += `, ${tomador.endereco_numero}`;
    parts.push(rua);
  }
  if (tomador.endereco_bairro) parts.push(tomador.endereco_bairro);
  if (tomador.endereco_cidade) {
    let cidade = tomador.endereco_cidade;
    if (tomador.endereco_uf) cidade += `/${tomador.endereco_uf}`;
    parts.push(cidade);
  }
  if (tomador.endereco_cep) parts.push(`CEP: ${tomador.endereco_cep}`);
  
  return parts.join(" - ");
};

export function NotaFiscalLoteDialog({ open, onOpenChange }: NotaFiscalLoteDialogProps) {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedTomadores, setSelectedTomadores] = useState<string[]>([]);
  const [loteItems, setLoteItems] = useState<Record<string, LoteItem>>({});
  const [searchTerm, setSearchTerm] = usePersistentFilter("NotaFiscalLoteDialog:searchTerm", "");
  const [step, setStep] = useState<"select" | "details">("select");

  // Buscar tomadores cadastrados
  const { data: tomadores, isLoading } = useQuery({
    queryKey: ["tomadores", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("tomadores")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as Tomador[];
    },
    enabled: !!selectedCompany?.id && open,
  });

  // Filter tomadores by search term
  const filteredTomadores = tomadores?.filter((t) => {
    if (!searchTerm.trim()) return true;
    const search = searchTerm.toLowerCase();
    return (
      t.nome.toLowerCase().includes(search) ||
      t.cpf_cnpj.toLowerCase().includes(search) ||
      t.email?.toLowerCase().includes(search)
    );
  });

  // Reset when dialog opens
  useEffect(() => {
    if (open) {
      setSelectedTomadores([]);
      setLoteItems({});
      setSearchTerm("");
      setStep("select");
    }
  }, [open]);

  // Initialize lote items when tomadores are selected
  useEffect(() => {
    if (step === "details" && tomadores) {
      const newItems: Record<string, LoteItem> = {};
      selectedTomadores.forEach((id) => {
        const tomador = tomadores.find((t) => t.id === id);
        if (tomador) {
          newItems[id] = loteItems[id] || {
            tomadorId: id,
            descricao_servico: tomador.descricao_servico_padrao || "",
            valor_servico: tomador.valor_servico_padrao?.toString().replace(".", ",") || "",
            observacoes: "",
          };
        }
      });
      setLoteItems(newItems);
    }
  }, [step, selectedTomadores, tomadores]);

  const handleToggleTomador = (id: string) => {
    setSelectedTomadores((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (filteredTomadores) {
      const allIds = filteredTomadores.map((t) => t.id);
      const allSelected = allIds.every((id) => selectedTomadores.includes(id));
      if (allSelected) {
        setSelectedTomadores((prev) => prev.filter((id) => !allIds.includes(id)));
      } else {
        setSelectedTomadores((prev) => [...new Set([...prev, ...allIds])]);
      }
    }
  };

  const updateLoteItem = (id: string, field: keyof LoteItem, value: string) => {
    setLoteItems((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
    }));
  };

  const validateItems = (): boolean => {
    for (const id of selectedTomadores) {
      const item = loteItems[id];
      if (!item?.descricao_servico?.trim() || !item?.valor_servico?.trim()) {
        return false;
      }
    }
    return true;
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id || !user?.id) {
        throw new Error("Usuário não vinculado a uma empresa.");
      }

      const requests = selectedTomadores.map((id) => {
        const tomador = tomadores?.find((t) => t.id === id);
        const item = loteItems[id];
        
        if (!tomador || !item) throw new Error("Dados incompletos");

        const endereco = formatEndereco(tomador);

        const mensagemNota = `
=== SOLICITAÇÃO DE NOTA FISCAL DE SERVIÇO ===
(Solicitação em Lote)

📋 DADOS DO TOMADOR:
• Nome/Razão Social: ${tomador.nome}
• CPF/CNPJ: ${tomador.cpf_cnpj}
${endereco ? `• Endereço: ${endereco}` : ""}
${tomador.email ? `• E-mail: ${tomador.email}` : ""}
${tomador.telefone ? `• Telefone: ${tomador.telefone}` : ""}

💼 DADOS DO SERVIÇO:
• Descrição: ${item.descricao_servico}
• Valor: R$ ${item.valor_servico}

${item.observacoes ? `📝 OBSERVAÇÕES:\n${item.observacoes}` : ""}
        `.trim();

        return {
          company_id: selectedCompany.id,
          user_id: user.id,
          category: "nota_fiscal_servico",
          subject: `Solicitação de NFS-e - ${tomador.nome}`,
          message: mensagemNota,
          protocol: "",
        };
      });

      const { error } = await supabase.from("client_requests").insert(requests);
      if (error) throw error;

      return requests.length;
    },
    onSuccess: (count) => {
      toast({ title: `${count} solicitação(ões) de NFS-e criada(s) com sucesso!` });
      onOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
    },
    onError: (error) => {
      toast({
        title: "Erro ao criar solicitações",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = async () => {
    if (!validateItems()) {
      toast({
        title: "Preencha todos os campos obrigatórios",
        description: "Descrição e valor são obrigatórios para cada nota.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await createMutation.mutateAsync();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAllSelected = filteredTomadores?.length && 
    filteredTomadores.every((t) => selectedTomadores.includes(t.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(
        "max-w-2xl max-h-[90vh] overflow-hidden flex flex-col",
        isDark && "bg-[#161b22] border-white/10"
      )}>
        <DialogHeader>
          <DialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
            <FileStack className={cn("h-5 w-5", isDark ? "text-[#9b8a54]" : "text-primary")} />
            Solicitar NFS-e em Lote
            {selectedTomadores.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {selectedTomadores.length} selecionado(s)
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {step === "select" ? (
          <div className="flex flex-col flex-1 overflow-hidden space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar cliente..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={cn("pl-10", isDark && "bg-[#21262d] border-white/10 text-white placeholder:text-gray-500")}
              />
            </div>

            {/* Select all */}
            {filteredTomadores && filteredTomadores.length > 0 && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all"
                  checked={isAllSelected || false}
                  onCheckedChange={handleSelectAll}
                />
                <Label htmlFor="select-all" className={cn("text-sm cursor-pointer", theme.textPrimary)}>
                  Selecionar todos ({filteredTomadores.length})
                </Label>
              </div>
            )}

            {/* Tomadores list */}
            <ScrollArea className="flex-1 border rounded-md">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredTomadores && filteredTomadores.length > 0 ? (
                <div className="p-2 space-y-2">
                  {filteredTomadores.map((tomador) => {
                    const isSelected = selectedTomadores.includes(tomador.id);
                    return (
                      <Card
                        key={tomador.id}
                        className={cn(
                          "cursor-pointer transition-colors",
                          isSelected 
                            ? isDark 
                              ? "border-[#9b8a54] bg-[#9b8a54]/10" 
                              : "border-primary bg-primary/5"
                            : isDark
                              ? "bg-[#21262d] border-white/5 hover:bg-[#30363d]"
                              : "hover:bg-muted/50"
                        )}
                        onClick={() => handleToggleTomador(tomador.id)}
                      >
                        <CardContent className="p-3 flex items-center gap-3">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => handleToggleTomador(tomador.id)}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <div className={cn(
                            "p-2 rounded-lg shrink-0",
                            isDark ? "bg-[#9b8a54]/20" : "bg-primary/10"
                          )}>
                            <Building2 className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={cn("font-medium truncate", theme.textPrimary)}>{tomador.nome}</p>
                            <p className={cn("text-sm", theme.textSecondary)}>{tomador.cpf_cnpj}</p>
                            {tomador.valor_servico_padrao && (
                              <Badge variant="secondary" className="mt-1 text-xs">
                                Valor padrão: R$ {tomador.valor_servico_padrao.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                              </Badge>
                            )}
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <AlertCircle className="h-8 w-8 mb-2" />
                  <p>Nenhum cliente cadastrado</p>
                  <p className="text-sm">Cadastre clientes na aba "Meus Clientes"</p>
                </div>
              )}
            </ScrollArea>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                className="flex-1"
                disabled={selectedTomadores.length === 0}
                onClick={() => setStep("details")}
              >
                Continuar ({selectedTomadores.length})
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden space-y-4">
            <p className={cn("text-sm", theme.textSecondary)}>
              Preencha os dados do serviço para cada cliente selecionado:
            </p>

            <ScrollArea className="flex-1">
              <div className="space-y-4 pr-4">
                {selectedTomadores.map((id, index) => {
                  const tomador = tomadores?.find((t) => t.id === id);
                  const item = loteItems[id];
                  if (!tomador || !item) return null;

                  return (
                    <Card key={id} className={cn(isDark && "bg-[#21262d] border-white/5")}>
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{index + 1}</Badge>
                          <span className={cn("font-medium", theme.textPrimary)}>{tomador.nome}</span>
                          <span className={cn("text-sm", theme.textSecondary)}>
                            ({tomador.cpf_cnpj})
                          </span>
                        </div>

                        <div className="grid gap-3">
                          <div>
                            <Label className={cn("text-xs", theme.textPrimary)}>Descrição do Serviço *</Label>
                            <Textarea
                              placeholder="Descreva o serviço prestado..."
                              rows={2}
                              value={item.descricao_servico}
                              onChange={(e) => updateLoteItem(id, "descricao_servico", e.target.value)}
                              className={cn("mt-1", isDark && "bg-[#21262d] border-white/10 text-white")}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label className={cn("text-xs", theme.textPrimary)}>Valor (R$) *</Label>
                              <Input
                                placeholder="1.000,00"
                                value={item.valor_servico}
                                onChange={(e) => updateLoteItem(id, "valor_servico", e.target.value)}
                                className={cn("mt-1", isDark && "bg-[#21262d] border-white/10 text-white")}
                              />
                            </div>
                            <div>
                              <Label className={cn("text-xs", theme.textPrimary)}>Observações</Label>
                              <Input
                                placeholder="Opcional..."
                                value={item.observacoes}
                                onChange={(e) => updateLoteItem(id, "observacoes", e.target.value)}
                                className={cn("mt-1", isDark && "bg-[#21262d] border-white/10 text-white")}
                              />
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </ScrollArea>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep("select")}
              >
                Voltar
              </Button>
              <Button
                className={cn(
                  "flex-1",
                  isDark && "bg-[#9b8a54] hover:bg-[#8a7a4a] text-white"
                )}
                disabled={isSubmitting}
                onClick={handleSubmit}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  `Solicitar ${selectedTomadores.length} NFS-e`
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
