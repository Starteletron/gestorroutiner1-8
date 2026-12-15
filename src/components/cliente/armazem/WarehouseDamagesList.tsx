import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Search, AlertTriangle, CheckCircle2 } from "lucide-react";

interface WarehouseDamagesListProps {
  damages: any[];
}

const WarehouseDamagesList = ({ damages }: WarehouseDamagesListProps) => {
  const { theme } = useClientThemeClasses();
  const [searchTerm, setSearchTerm] = usePersistentFilter("WarehouseDamagesList:searchTerm", "");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return damages;
    const term = searchTerm.toLowerCase();
    return damages.filter((d: any) =>
      d.products?.name?.toLowerCase().includes(term) ||
      d.motivo?.toLowerCase().includes(term)
    );
  }, [damages, searchTerm]);

  const handleResolveDamage = async (damageId: string) => {
    setResolvingId(damageId);
    try {
      const { error } = await supabase
        .from("product_damages")
        .update({ status: "resolvido" })
        .eq("id", damageId);
      if (error) throw error;
      toast.success("Avaria resolvida com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["warehouse-damages"] });
      queryClient.invalidateQueries({ queryKey: ["warehouse-branch-damages"] });
    } catch {
      toast.error("Erro ao resolver avaria");
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <>
      <div className="relative">
        <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
        <Input
          placeholder="Buscar por produto, motivo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <div className={cn("text-center py-12", theme.textSecondary)}>
          <AlertTriangle className="h-10 w-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm">Nenhuma avaria registrada</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((damage: any) => (
            <Card key={damage.id} className={cn("border-border/50", theme.cardBg)}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                    damage.status === "resolvido" ? "bg-emerald-500/20" : "bg-red-500/20"
                  )}>
                    {damage.status === "resolvido" 
                      ? <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      : <AlertTriangle className="h-5 w-5 text-red-400" />
                    }
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-semibold truncate", theme.textPrimary)}>{damage.products?.name || "Produto"}</p>
                    <p className={cn("text-xs truncate", theme.textSecondary)}>{damage.motivo || "Sem motivo"}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border",
                        damage.status === "resolvido" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"
                      )}>
                        {damage.status === "resolvido" ? "Resolvido" : damage.status === "em_analise" ? "Em Análise" : "Pendente"}
                      </Badge>
                      <p className={cn("text-[11px] mt-1", theme.textSecondary)}>
                        Qtd: {damage.quantidade || 1}
                      </p>
                    </div>
                    {damage.status !== "resolvido" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs gap-1 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10"
                        disabled={resolvingId === damage.id}
                        onClick={() => handleResolveDamage(damage.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Resolver
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
};

export default WarehouseDamagesList;
