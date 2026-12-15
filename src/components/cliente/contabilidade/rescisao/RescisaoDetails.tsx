import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Info, Printer, ArrowLeft, Trash2 } from "lucide-react";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { TerminationPDF } from "@/lib/rescisao/termination-pdf";
import { format } from "date-fns";
import { toast } from "sonner";

export default function RescisaoDetails({ terminationId, onBack }: { terminationId: string, onBack: () => void }) {
  const { isDark } = useClientThemeClasses();

  const { data: termination, isLoading, refetch } = useQuery({
    queryKey: ['termination', terminationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('labor_terminations')
        .select(`
          *,
          company:companies(*),
          items:labor_termination_items(*)
        `)
        .eq('id', terminationId)
        .single();
      
      if (error) throw error;
      return data;
    },
    enabled: !!terminationId
  });

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const handlePrint = () => {
    if (!termination) return;

    const result = {
      verbas: (termination.items || []).filter((i: any) => i.tipo === 'provento'),
      descontos: (termination.items || []).filter((i: any) => i.tipo === 'desconto'),
      resumo: {
        totalProventos: termination.valor_proventos,
        totalDescontos: termination.valor_descontos,
        valorLiquido: termination.valor_liquido,
        fgtsDevido: (termination.items || []).find((i: any) => i.descricao.includes('FGTS'))?.valor || 0,
        multaFgts: (termination.items || []).find((i: any) => i.descricao.includes('Multa'))?.valor || 0,
      }
    };

    const employeeData = {
      employee_name: termination.employee_name,
      employee_cpf: termination.employee_cpf,
      dataAdmissao: termination.data_admissao,
      dataDesligamento: termination.data_desligamento,
      salarioBase: termination.salario_base,
      tipoRescisao: termination.tipo_rescisao,
    };

    TerminationPDF.generate(result as any, employeeData, termination.company);
  };

  const handleDelete = async () => {
    if (!confirm("Tem certeza que deseja excluir este cálculo?")) return;

    const { error } = await supabase
      .from('labor_terminations')
      .delete()
      .eq('id', terminationId);

    if (error) {
      toast.error("Erro ao excluir: " + error.message);
    } else {
      toast.success("Cálculo excluído com sucesso");
      onBack();
    }
  };

  if (isLoading) return <div className="p-8 text-center">Carregando detalhes...</div>;
  if (!termination) return <div className="p-8 text-center text-red-500">Cálculo não encontrado</div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-10 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} className="gap-2">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" className="text-red-500 hover:text-red-600 border-red-200 hover:bg-red-50" onClick={handleDelete}>
            <Trash2 className="h-4 w-4 mr-2" /> Excluir
          </Button>
          <Button className="bg-blue-600 hover:bg-blue-700" onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-2" /> Imprimir Demonstrativo
          </Button>
        </div>
      </div>

      <Card className={isDark ? "bg-[#0b1221] border-none" : "bg-white"}>
        <div className="p-6 border-b border-muted/20">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">{termination.employee_name}</h2>
              <p className="text-muted-foreground">CPF: {termination.employee_cpf}</p>
            </div>
            <Badge className="bg-emerald-600 px-3 py-1">Finalizado</Badge>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-8">
            <div>
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Admissão</p>
              <p className="font-semibold">{format(new Date(termination.data_admissao), 'dd/MM/yyyy')}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Desligamento</p>
              <p className="font-semibold">{format(new Date(termination.data_desligamento), 'dd/MM/yyyy')}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Salário Base</p>
              <p className="font-semibold">{formatCurrency(termination.salario_base)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Tipo Rescisão</p>
              <p className="font-semibold capitalize text-sm">{termination.tipo_rescisao.replace(/_/g, ' ')}</p>
            </div>
          </div>
        </div>

        <div className="p-6 bg-slate-500/5 grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-4 bg-emerald-500/5 border-emerald-500/10">
            <p className="text-xs uppercase font-bold text-muted-foreground">Total Proventos</p>
            <p className="text-2xl font-bold text-emerald-500">{formatCurrency(termination.valor_proventos)}</p>
          </Card>
          <Card className="p-4 bg-red-500/5 border-red-500/10">
            <p className="text-xs uppercase font-bold text-muted-foreground">Total Descontos</p>
            <p className="text-2xl font-bold text-red-500">{formatCurrency(termination.valor_descontos)}</p>
          </Card>
          <Card className="p-4 bg-blue-500/5 border-blue-500/10 ring-2 ring-blue-500/20">
            <p className="text-xs uppercase font-bold text-muted-foreground">Valor Líquido</p>
            <p className="text-2xl font-bold text-blue-600">{formatCurrency(termination.valor_liquido)}</p>
          </Card>
        </div>

        <div className="p-6">
          <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground mb-4">Detalhamento de Verbas</h3>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Verba / Descrição</TableHead>
                  <TableHead>Base</TableHead>
                  <TableHead>Ref.</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {termination.items?.map((item: any, i: number) => (
                  <TableRow key={item.id} className={item.tipo === 'desconto' ? 'bg-red-500/5' : ''}>
                    <TableCell className="font-medium">{item.descricao}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{formatCurrency(item.base)}</TableCell>
                    <TableCell className="text-xs">{item.quantidade}</TableCell>
                    <TableCell className={cn("text-right font-mono", item.tipo === 'desconto' ? 'text-red-500' : '')}>
                      {item.tipo === 'desconto' && '-'} {formatCurrency(item.valor)}
                    </TableCell>
                    <TableCell>
                      {item.memoria && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6">
                                <Info className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="w-64 p-3">
                              <div className="space-y-2">
                                <p className="font-bold text-xs uppercase">Memória de Cálculo</p>
                                {Array.isArray(item.memoria) && item.memoria.map((m: any, mi: number) => (
                                  <div key={mi} className="text-[10px] flex justify-between gap-4">
                                    <span className="text-muted-foreground">{m.label}:</span>
                                    <span className="font-mono">{m.formula || formatCurrency(m.value)}</span>
                                  </div>
                                ))}
                                <div className="pt-1 mt-1 border-t flex justify-between text-xs font-bold">
                                  <span>Resultado:</span>
                                  <span>{formatCurrency(item.valor)}</span>
                                </div>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </Card>
    </div>
  );
}

function cn(...classes: any[]) {
  return classes.filter(Boolean).join(' ');
}
