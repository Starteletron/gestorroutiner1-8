import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Settings, Save, Loader2 } from "lucide-react";

interface PlanoConfigCardProps {
  companyId: string;
  empresa: any;
  activeCount?: number;
}

const PLANO_DEFAULTS: Record<string, { limite: number; socios: number }> = {
  mei: { limite: 2, socios: 1 },
  essencial: { limite: 5, socios: 2 },
  profissional: { limite: 10, socios: 3 },
  personalizado: { limite: 10, socios: 2 },
};

export function PlanoConfigCard({ companyId, empresa, activeCount = 0 }: PlanoConfigCardProps) {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);

  const [planoNome, setPlanoNome] = useState(empresa?.plano_nome || "essencial");
  const [valorPlano, setValorPlano] = useState(empresa?.valor_plano?.toString() || "");
  const [sociosInclusos, setSociosInclusos] = useState(empresa?.socios_inclusos?.toString() || "1");
  const [funcionariosContratados, setFuncionariosContratados] = useState(empresa?.funcionarios_contratados?.toString() || "0");
  const [limiteUsuarios, setLimiteUsuarios] = useState(empresa?.limite_usuarios_cliente?.toString() || "2");

  const usagePercent = (activeCount / parseInt(limiteUsuarios || "1")) * 100;

  useEffect(() => {
    const defaults = PLANO_DEFAULTS[planoNome] || PLANO_DEFAULTS.essencial;
    if (planoNome !== "personalizado") {
      setLimiteUsuarios(defaults.limite.toString());
      setSociosInclusos(defaults.socios.toString());
    }
  }, [planoNome]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update({
          plano_nome: planoNome,
          valor_plano: valorPlano ? parseFloat(valorPlano) : null,
          socios_inclusos: parseInt(sociosInclusos) || 1,
          funcionarios_contratados: parseInt(funcionariosContratados) || 0,
          limite_usuarios_cliente: parseInt(limiteUsuarios) || 2,
        })
        .eq("id", companyId);

      if (error) throw error;
      toast.success("Configurações salvas!");
      queryClient.invalidateQueries({ queryKey: ["company", companyId] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings className="h-5 w-5" />
          Configuração do Plano
        </CardTitle>
        <CardDescription>
          Configure o plano contratado e os limites de acesso
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label>Plano</Label>
            <Select value={planoNome} onValueChange={setPlanoNome}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="mei">MEI</SelectItem>
                <SelectItem value="essencial">Essencial</SelectItem>
                <SelectItem value="profissional">Profissional</SelectItem>
                <SelectItem value="personalizado">Personalizado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Valor Mensal (R$)</Label>
            <Input
              type="number"
              step="0.01"
              value={valorPlano}
              onChange={(e) => setValorPlano(e.target.value)}
              placeholder="Ex: 500.00"
            />
          </div>

          <div className="space-y-2">
            <Label>Sócios Inclusos</Label>
            <Input
              type="number"
              min="1"
              value={sociosInclusos}
              onChange={(e) => setSociosInclusos(e.target.value)}
              disabled={planoNome !== "personalizado"}
            />
          </div>

          <div className="space-y-2">
            <Label>Funcionários Contratados</Label>
            <Input
              type="number"
              min="0"
              value={funcionariosContratados}
              onChange={(e) => setFuncionariosContratados(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Limite Total de Usuários</Label>
            <Input
              type="number"
              min="1"
              value={limiteUsuarios}
              onChange={(e) => setLimiteUsuarios(e.target.value)}
              disabled={planoNome !== "personalizado"}
            />
            <p className="text-xs text-muted-foreground">
              Sócios + Colaboradores que podem ter acesso ao portal
            </p>
          </div>

          <div className="space-y-2">
            <Label>Uso Atual</Label>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>{activeCount} de {limiteUsuarios} acessos ativos</span>
                <span className={usagePercent >= 100 ? "text-destructive" : usagePercent >= 80 ? "text-yellow-600" : "text-muted-foreground"}>
                  {Math.round(usagePercent)}%
                </span>
              </div>
              <Progress value={Math.min(usagePercent, 100)} className="h-2" />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={isSaving} className="btn-gold">
            {isSaving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar Configurações
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
