import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  { value: "alteracao_cadastral", label: "Alteração Cadastral" },
  { value: "segunda_via", label: "Segunda Via de Documento" },
  { value: "nota_fiscal_servico", label: "Nota Fiscal de Serviço" },
  { value: "recalculo_guia", label: "Recálculo de Guia" },
  { value: "duvida_fiscal", label: "Dúvida Fiscal" },
  { value: "duvida_dp", label: "Dúvida DP" },
  { value: "duvida_contabil", label: "Dúvida Contábil" },
  { value: "melhoria_sistema", label: "Melhoria do Sistema" },
  { value: "outros", label: "Outros" },
];

interface QuickRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateToFull?: () => void;
}

export function QuickRequestDialog({ 
  open, 
  onOpenChange,
  onNavigateToFull 
}: QuickRequestDialogProps) {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState("");

  const createMutation = useMutation({
    mutationFn: async (category: string) => {
      if (!selectedCompany?.id || !user?.id) {
        throw new Error("Usuário não vinculado a uma empresa.");
      }

      const categoryLabel = CATEGORIES.find(c => c.value === category)?.label || category;

      const { error } = await supabase.from("client_requests").insert([{
        company_id: selectedCompany.id,
        user_id: user.id,
        category: category,
        subject: categoryLabel,
        message: `Nova solicitação: ${categoryLabel}`,
        protocol: "",
      }]);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Solicitação criada com sucesso!" });
      onOpenChange(false);
      setSelectedCategory("");
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
      if (onNavigateToFull) {
        onNavigateToFull();
      }
    },
    onError: (error) => {
      toast({
        title: "Erro ao criar solicitação",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = () => {
    if (!selectedCategory) {
      toast({
        title: "Selecione um assunto",
        variant: "destructive",
      });
      return;
    }
    createMutation.mutate(selectedCategory);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(
        "sm:max-w-md rounded-3xl",
        isDark 
          ? "bg-[#161b22] border-white/10 text-white" 
          : "bg-card border-border text-foreground"
      )}>
        <DialogHeader className="flex flex-row items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "flex h-12 w-12 items-center justify-center rounded-lg",
              isDark ? "bg-[#9b8a54]/20" : "bg-primary/10"
            )}>
              <FileText className={cn("h-6 w-6", isDark ? "text-[#9b8a54]" : "text-primary")} />
            </div>
            <div>
              <DialogTitle className={cn("text-xl font-bold", theme.textPrimary)}>
                Solicitação de serviço
              </DialogTitle>
            </div>
          </div>
        </DialogHeader>
        
        <p className={cn("text-sm mt-2", theme.textSecondary)}>
          Selecione o assunto que deseja solicitar, e preencha os campos com as informações necessárias
        </p>

        <div className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className={cn("text-sm font-medium", theme.textPrimary)}>
              Assunto <span className="text-red-400">*</span>
            </label>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className={cn(
                "focus:ring-[#9b8a54]",
                isDark 
                  ? "bg-[#21262d] border-white/10 text-white" 
                  : "bg-background border-border text-foreground"
              )}>
                <SelectValue placeholder="Selecione uma opção" />
              </SelectTrigger>
              <SelectContent className={cn(
                isDark 
                  ? "bg-[#21262d] border-white/10" 
                  : "bg-popover border-border"
              )}>
                {CATEGORIES.map((cat) => (
                  <SelectItem 
                    key={cat.value} 
                    value={cat.value}
                    className={cn(
                      isDark 
                        ? "text-white hover:bg-[#30363d] focus:bg-[#30363d] focus:text-white" 
                        : "text-foreground"
                    )}
                  >
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className={cn(
                "flex-1",
                isDark 
                  ? "bg-transparent border-white/10 text-white hover:bg-[#21262d]" 
                  : "bg-transparent border-border text-foreground hover:bg-muted"
              )}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createMutation.isPending || !selectedCategory}
              className={cn(
                "flex-1",
                isDark 
                  ? "bg-[#9b8a54] hover:bg-[#8a7a4a] text-white" 
                  : "bg-primary hover:bg-primary/90 text-primary-foreground"
              )}
            >
              {createMutation.isPending ? "Enviando..." : "Enviar solicitação"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
