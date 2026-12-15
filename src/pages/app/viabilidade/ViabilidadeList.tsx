import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Plus, 
  Search, 
  Filter, 
  Settings2, 
  MoreHorizontal,
  Eye,
  Play,
  Copy,
  FileText,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const ViabilidadeList = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = usePersistentFilter("ViabilidadeList:searchTerm", "");
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalyses();
  }, []);

  const loadAnalyses = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("viability_analyses")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setAnalyses(data || []);
    } catch (error: any) {
      console.error("Error loading analyses:", error);
      toast.error("Erro ao carregar análises");
    } finally {
      setLoading(false);
    }
  };

  const deleteAnalysis = async (id: string) => {
    try {
      const { error } = await supabase
        .from("viability_analyses")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
      toast.success("Análise excluída com sucesso");
      loadAnalyses();
    } catch (error) {
      toast.error("Erro ao excluir análise");
    }
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string, variant: "default" | "secondary" | "outline" | "destructive" }> = {
      rascunho: { label: "Rascunho", variant: "outline" },
      em_preenchimento: { label: "Preenchendo", variant: "secondary" },
      concluida: { label: "Concluída", variant: "default" },
    };
    const config = map[status] || { label: status, variant: "outline" };
    return <Badge variant={config.variant} className="font-normal text-[10px]">{config.label}</Badge>;
  };

  const getClassBadge = (cls: string) => {
    const map: Record<string, { label: string, color: string }> = {
      viavel: { label: "Viável", color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
      viavel_atencao: { label: "Viável com Atenção", color: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
      inviavel: { label: "Inviável", color: "bg-destructive/10 text-destructive border-destructive/20" },
      dados_insuficientes: { label: "Dados Insuficientes", color: "bg-muted text-muted-foreground border-border" },
    };
    const config = map[cls] || { label: "N/A", color: "bg-gray-50 text-gray-700" };
    return <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${config.color}`}>{config.label}</span>;
  };

  const filteredAnalyses = analyses.filter(a => 
    a.project_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.client_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1400px] mx-auto px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-foreground tracking-tight">Análise de Viabilidade de Negócio</h1>
          <p className="text-muted-foreground mt-1 text-sm font-light">
            Avalie o potencial de novos projetos e expansões empresariais de forma estratégica.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="sm" 
            className="h-9 gap-2 font-normal border-border/60"
            onClick={() => navigate("/app/viabilidade/config")}
          >
            <Settings2 className="h-4 w-4" />
            Configurações
          </Button>
          <Button size="sm" className="h-9 gap-2 font-medium px-5" onClick={() => navigate("/app/viabilidade/nova")}>
            <Plus className="h-4 w-4" />
            Nova análise
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border/40 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border/40 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-muted/30">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Pesquisar análise ou cliente..." 
              className="pl-9 h-9 border-border/60 bg-background"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Carregando análises...</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-medium text-xs py-4">Cliente / Projeto</TableHead>
                <TableHead className="font-medium text-xs">Atividade</TableHead>
                <TableHead className="font-medium text-xs text-right">Inv. Inicial</TableHead>
                <TableHead className="font-medium text-xs text-center">Classificação</TableHead>
                <TableHead className="font-medium text-xs text-center">Progresso</TableHead>
                <TableHead className="font-medium text-xs">Status</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAnalyses.length === 0 ? (
                <TableRow>
                  <td colSpan={7} className="text-center py-20 text-muted-foreground italic">
                    Nenhuma análise encontrada.
                  </td>
                </TableRow>
              ) : (
                filteredAnalyses.map((item) => (
                  <TableRow key={item.id} className="group hover:bg-primary/5 transition-colors border-border/40">
                    <TableCell className="py-4">
                      <div className="flex flex-col">
                        <span className="font-medium text-sm text-foreground">{item.client_name || "N/A"}</span>
                        <span className="text-[11px] text-muted-foreground">{item.project_name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm capitalize">{item.activity_type || "N/A"}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="text-sm font-medium">
                        {Number(item.available_capital || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      {getClassBadge(item.classification)}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-16 h-1 bg-muted rounded-full overflow-hidden">
                          <div className="bg-primary h-full" style={{ width: `${item.progress}%` }} />
                        </div>
                        <span className="text-[10px] text-muted-foreground">{Math.round(item.progress)}%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {getStatusBadge(item.status)}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem className="gap-2 text-xs" onClick={() => navigate(`/app/viabilidade/${item.id}`)}>
                            <Play className="h-4 w-4 text-muted-foreground" /> {item.status === 'concluida' ? 'Visualizar' : 'Continuar'}
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 text-xs">
                            <Copy className="h-4 w-4 text-muted-foreground" /> Duplicar
                          </DropdownMenuItem>
                          <div className="h-px bg-border my-1" />
                          <DropdownMenuItem className="gap-2 text-xs text-destructive hover:text-destructive" onClick={() => deleteAnalysis(item.id)}>
                            <Trash2 className="h-4 w-4" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
};

export default ViabilidadeList;