import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users, Save, Search, Mail, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface EmployeeEmail {
  id: string;
  nome: string;
  cargo: string | null;
  departamento: string | null;
  email: string | null;
  status: string | null;
}

const EmployeeEmailsConfig = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { canWrite } = useModuleWriteAccess();
  const canManage = canWrite("pdv_configuracoes") || canWrite("pdv") || canWrite("funcionarios");
  const queryClient = useQueryClient();
  const [search, setSearch] = usePersistentFilter("EmployeeEmailsConfig:search", "");
  const [editedEmails, setEditedEmails] = useState<Record<string, string>>({});

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["employee-emails-config", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, departamento, email, status")
        .eq("company_id", selectedCompany.id)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data as EmployeeEmail[];
    },
    enabled: !!selectedCompany?.id,
  });

  const filtered = employees.filter(e =>
    e.nome.toLowerCase().includes(search.toLowerCase()) ||
    (e.cargo && e.cargo.toLowerCase().includes(search.toLowerCase())) ||
    (e.departamento && e.departamento.toLowerCase().includes(search.toLowerCase()))
  );

  const hasChanges = Object.keys(editedEmails).length > 0;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const entries = Object.entries(editedEmails);
      if (entries.length === 0) return;
      
      for (const [empId, email] of entries) {
        const { error } = await supabase
          .from("employees")
          .update({ email: email.trim() || null })
          .eq("id", empId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setEditedEmails({});
      queryClient.invalidateQueries({ queryKey: ["employee-emails-config"] });
      toast.success("E-mails dos funcionários atualizados com sucesso!");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const getEmailValue = (emp: EmployeeEmail) => {
    if (emp.id in editedEmails) return editedEmails[emp.id];
    return emp.email || "";
  };

  const handleEmailChange = (empId: string, originalEmail: string | null, newValue: string) => {
    if (newValue === (originalEmail || "")) {
      setEditedEmails(prev => {
        const copy = { ...prev };
        delete copy[empId];
        return copy;
      });
    } else {
      setEditedEmails(prev => ({ ...prev, [empId]: newValue }));
    }
  };

  const configuredCount = employees.filter(e => e.email && e.email.trim()).length;

  return (
    <Card className={cn(
      "rounded-2xl",
      isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-200"
    )}>
      <CardHeader>
        <CardTitle className={cn("flex items-center gap-2 text-lg", theme.textPrimary)}>
          <Users className="h-5 w-5" />
          E-mails do RH
        </CardTitle>
        <CardDescription className={theme.textSecondary}>
          Configure o e-mail de cada funcionário ativo da empresa.
          <span className="ml-2">
            <Badge variant="secondary" className="text-[10px]">
              {configuredCount}/{employees.length} configurados
            </Badge>
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar funcionário..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className={cn("pl-9 h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>

        {/* Employee List */}
        <div className="max-h-[400px] overflow-y-auto rounded-lg pr-1">
          <div className="space-y-2">
            {isLoading ? (
              <p className={cn("text-center text-sm py-6", theme.textSecondary)}>Carregando...</p>
            ) : filtered.length === 0 ? (
              <p className={cn("text-center text-sm py-6", theme.textSecondary)}>
                {employees.length === 0 ? "Nenhum funcionário ativo cadastrado" : "Nenhum encontrado"}
              </p>
            ) : (
              filtered.map(emp => {
                const isEdited = emp.id in editedEmails;
                return (
                  <div
                    key={emp.id}
                    className={cn(
                      "flex flex-col gap-2 p-3 rounded-xl border sm:flex-row sm:items-center",
                      isDark ? "bg-[#111111]/70 border-white/10" : "bg-slate-50 border-slate-200",
                      isEdited && (isDark ? "ring-1 ring-[#5b9bd5]/30" : "ring-1 ring-[#1e3a5f]/20")
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className={cn("text-sm font-medium truncate", theme.textPrimary)}>{emp.nome}</p>
                        {emp.email && !isEdited && (
                          <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        )}
                      </div>
                      {(emp.cargo || emp.departamento) && (
                        <p className={cn("text-[11px] truncate", theme.textSecondary)}>
                          {[emp.cargo, emp.departamento].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="sm:w-64">
                      <div className="relative">
                        <Mail className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          type="email"
                          placeholder="email@exemplo.com"
                          value={getEmailValue(emp)}
                          onChange={e => handleEmailChange(emp.id, emp.email, e.target.value)}
                          disabled={!canManage}
                          className={cn("h-8 pl-8 text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Save */}
        {canManage && hasChanges && (
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className={cn(
              "gap-2 w-full sm:w-auto",
              "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white",
              "hover:from-[#1a3355] hover:to-[#254570]"
            )}
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Salvando..." : `Salvar ${Object.keys(editedEmails).length} alteração(ões)`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};

export default EmployeeEmailsConfig;
