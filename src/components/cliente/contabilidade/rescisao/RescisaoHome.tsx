import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { 
  Plus, 
  Search, 
  Calculator, 
  FileText, 
  Trash2, 
  Eye, 
  MoreVertical,
  ArrowRight
} from "lucide-react";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import RescisaoWizard from "./RescisaoWizard";
import RescisaoDetails from "./RescisaoDetails";
import { toast } from "sonner";
import { TerminationPDF } from "@/lib/rescisao/termination-pdf";

interface Props {
  companyId: string;
}

export default function RescisaoHome({ companyId }: Props) {
  const { isDark, theme } = useClientThemeClasses();
  const [search, setSearch] = useState("");
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [selectedTerminationId, setSelectedTerminationId] = useState<string | null>(null);

  const { data: terminations, isLoading, refetch } = useQuery({
    queryKey: ["labor_terminations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("labor_terminations")
        .select(`
          *,
          company:companies(*),
          items:labor_termination_items(*)
        `)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const statusColors: Record<string, string> = {
    rascunho: "bg-slate-500",
    calculado: "bg-blue-500",
    finalizado: "bg-emerald-600",
    cancelado: "bg-red-500",
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este cálculo?")) return;
    const { error } = await supabase.from("labor_terminations").delete().eq("id", id);
    if (error) {
      toast.error("Erro ao excluir: " + error.message);
    } else {
      toast.success("Excluído com sucesso");
      refetch();
    }
  };

  const handlePrint = (t: any) => {
    const result = {
      verbas: (t.items || []).filter((i: any) => i.tipo === 'provento'),
      descontos: (t.items || []).filter((i: any) => i.tipo === 'desconto'),
      resumo: {
        totalProventos: t.valor_proventos,
        totalDescontos: t.valor_descontos,
        valorLiquido: t.valor_liquido,
        fgtsDevido: (t.items || []).find((i: any) => i.descricao.includes('FGTS'))?.valor || 0,
        multaFgts: (t.items || []).find((i: any) => i.descricao.includes('Multa'))?.valor || 0,
      }
    };
    TerminationPDF.generate(result as any, {
      employee_name: t.employee_name,
      employee_cpf: t.employee_cpf,
      dataAdmissao: t.data_admissao,
      dataDesligamento: t.data_desligamento,
      salarioBase: t.salario_base,
      tipoRescisao: t.tipo_rescisao,
    }, t.company);
  };

  if (selectedTerminationId) {
    return <RescisaoDetails terminationId={selectedTerminationId} onBack={() => {
      setSelectedTerminationId(null);
      refetch();
    }} />;
  }

  if (isWizardOpen) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setIsWizardOpen(false)}>
            <ArrowRight className="h-4 w-4 rotate-180" />
          </Button>
          <h1 className={cn("text-2xl font-bold tracking-tight", theme.textPrimary)}>
            Novo Cálculo de Rescisão
          </h1>
        </div>
        <RescisaoWizard onComplete={() => {
          setIsWizardOpen(false);
          refetch();
        }} companyId={companyId} />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className={cn("text-2xl font-bold tracking-tight", theme.textPrimary)}>
            Cálculo de Rescisão
          </h1>
          <p className={cn("text-sm", theme.textSecondary)}>
            Gestão e conferência de verbas rescisórias trabalhistas.
          </p>
        </div>
        <Button 
          onClick={() => setIsWizardOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white gap-2 shadow-lg shadow-blue-500/20"
        >
          <Plus className="h-4 w-4" /> Novo Cálculo
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className={cn("border-none shadow-md", isDark ? "bg-[#111c35] border-white/5" : "bg-white")}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground flex items-center justify-between">
              Rescisões no Mês
              <Calculator className="h-4 w-4 text-blue-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{terminations?.length || 0}</div>
            <p className="text-[10px] text-muted-foreground mt-1">Total acumulado</p>
          </CardContent>
        </Card>
        
        <Card className={cn("border-none shadow-md", isDark ? "bg-[#111c35] border-white/5" : "bg-white")}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground flex items-center justify-between">
              Total Líquido
              <Calculator className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                terminations?.reduce((acc, t) => acc + (t.valor_liquido || 0), 0) || 0
              )}
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Acumulado do período</p>
          </CardContent>
        </Card>

        <Card className={cn("border-none shadow-md", isDark ? "bg-[#111c35] border-white/5" : "bg-white")}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground flex items-center justify-between">
              Proventos Totais
              <Calculator className="h-4 w-4 text-orange-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                terminations?.reduce((acc, t) => acc + (t.valor_proventos || 0), 0) || 0
              )}
            </div>
          </CardContent>
        </Card>

        <Card className={cn("border-none shadow-md", isDark ? "bg-[#111c35] border-white/5" : "bg-white")}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground flex items-center justify-between">
              Descontos Totais
              <Calculator className="h-4 w-4 text-red-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                terminations?.reduce((acc, t) => acc + (t.valor_descontos || 0), 0) || 0
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className={cn("border-none shadow-xl", isDark ? "bg-[#0b1221]" : "bg-white")}>
        <div className="p-4 border-b border-white/5 flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Pesquisar funcionário..." 
              className={cn("pl-9 border-none", isDark ? "bg-white/5 text-white" : "bg-slate-100")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className={cn("hover:bg-transparent border-white/5")}>
                <TableHead className="text-[10px] uppercase font-bold text-muted-foreground">Funcionário</TableHead>
                <TableHead className="text-[10px] uppercase font-bold text-muted-foreground">Tipo de Rescisão</TableHead>
                <TableHead className="text-[10px] uppercase font-bold text-muted-foreground">Data Desligamento</TableHead>
                <TableHead className="text-[10px] uppercase font-bold text-muted-foreground text-right">Valor Líquido</TableHead>
                <TableHead className="text-[10px] uppercase font-bold text-muted-foreground">Status</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    Carregando cálculos...
                  </TableCell>
                </TableRow>
              ) : terminations?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    Nenhum cálculo realizado.
                  </TableCell>
                </TableRow>
              ) : (
                terminations?.filter(t => 
                  t.employee_name?.toLowerCase().includes(search.toLowerCase()) || 
                  t.employee_cpf?.includes(search)
                ).map((t) => (
                  <TableRow key={t.id} className={cn("border-white/5 hover:bg-white/5 transition-colors")}>
                    <TableCell>
                      <div className="font-bold text-sm">{t.employee_name || "N/A"}</div>
                      <div className="text-[10px] text-muted-foreground">{t.employee_cpf || "000.000.000-00"}</div>
                    </TableCell>
                    <TableCell className="capitalize text-xs">
                      {t.tipo_rescisao?.replace(/_/g, " ")}
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.data_desligamento ? format(new Date(t.data_desligamento), "dd/MM/yyyy") : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-sm">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(t.valor_liquido || 0)}
                    </TableCell>
                    <TableCell>
                      <Badge className={cn("text-[9px] font-bold px-1.5 py-0", statusColors[t.status || 'rascunho'])}>
                        {t.status || 'rascunho'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/10">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className={cn(isDark ? "bg-[#111c35] border-white/10 text-white" : "bg-white")}>
                          <DropdownMenuItem className="gap-2 cursor-pointer text-xs" onClick={() => setSelectedTerminationId(t.id)}>
                            <Eye className="h-3.5 w-3.5" /> Visualizar
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 cursor-pointer text-xs" onClick={() => handlePrint(t)}>
                            <FileText className="h-3.5 w-3.5" /> Gerar PDF
                          </DropdownMenuItem>
                          <DropdownMenuItem className="gap-2 cursor-pointer text-xs text-red-500 focus:text-red-500" onClick={() => handleDelete(t.id)}>
                            <Trash2 className="h-3.5 w-3.5" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
