import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { TerminationEngine, TerminationInput, TerminationResult } from "@/lib/rescisao/termination-engine";
import { AlertCircle, CheckCircle2, ChevronRight, ChevronLeft, Save, Calculator, FileText, Info, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { TerminationPDF } from "@/lib/rescisao/termination-pdf";
import { useQuery } from "@tanstack/react-query";


export default function RescisaoWizard({ onComplete, companyId }: { onComplete: () => void, companyId: string }) {
  const { user } = useAuth();

  const { isDark, theme } = useClientThemeClasses();
  const [step, setStep] = useState(1);
  const [result, setResult] = useState<TerminationResult | null>(null);
  
  const { data: company } = useQuery({
    queryKey: ['company', companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from('companies').select('*').eq('id', companyId).single();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId
  });

  
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<TerminationInput>({
    defaultValues: { 
      tipoRescisao: 'dispensa_sem_justa_causa', 
      avisoPrevio: 'trabalhado',
      salarioBase: 0,
      mediaVariavel: 0,
      dependentes: 0,
      employee_name: '',
      employee_cpf: ''
    }
  });


  const tipoRescisao = watch("tipoRescisao");
  const possuiVariavel = (watch("mediaVariavel") || 0) > 0;



  const steps = [
    "Dados do Funcionário",
    "Tipo de Rescisão",
    "Informações do Contrato",
    "Férias (Vencidas e Proporcionais)",
    "13º Salário",
    "Saldo de Salário",
    "Aviso-Prévio",
    "FGTS",
    "Descontos",
    "Conferência Final"
  ];

  const onSubmit = async (data: TerminationInput) => {
    try {
      const res = TerminationEngine.calculate(data);
      setResult(res);
      setStep(10);
    } catch (error: any) {
      console.error("Erro no cálculo:", error);
      toast.error("Erro ao realizar o cálculo. Verifique os dados inseridos.");
    }
  };


  const nextStep = () => setStep(s => Math.min(s + 1, 10));
  const prevStep = () => setStep(s => Math.max(s - 1, 1));

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);


  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
          <span>Passo {step} de 10</span>
          <span>{steps[step - 1]}</span>
        </div>
        <div className="flex gap-1">
          {steps.map((_, i) => (
            <div 
              key={i} 
              className={cn(
                "h-1.5 flex-1 rounded-full transition-all duration-500", 
                step > i + 1 ? "bg-blue-600" : step === i + 1 ? "bg-blue-400" : "bg-slate-200"
              )} 
            />
          ))}
        </div>
      </div>

      <Card className={cn("p-6 border-none shadow-xl", isDark ? "bg-[#0b1221]" : "bg-white")}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Dados do Funcionário
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Nome Completo</Label>
                  <Input placeholder="Ex: João da Silva" {...register("employee_name", { required: true })} />
                </div>

                <div className="space-y-2">
                  <Label>CPF</Label>
                  <Input placeholder="000.000.000-00" {...register("employee_cpf")} />
                </div>

                <div className="space-y-2">
                  <Label>Data de Admissão</Label>
                  <Input type="date" {...register("dataAdmissao", { required: true })} />
                </div>
                <div className="space-y-2">
                  <Label>Matrícula</Label>
                  <Input placeholder="12345" />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Tipo de Rescisão
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Motivo do Desligamento</Label>
                  <Select 
                    defaultValue="dispensa_sem_justa_causa"
                    onValueChange={(v) => setValue("tipoRescisao", v as any)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dispensa_sem_justa_causa">Dispensa sem justa causa</SelectItem>
                      <SelectItem value="pedido_demissao">Pedido de demissão</SelectItem>
                      <SelectItem value="dispensa_justa_causa">Dispensa por justa causa</SelectItem>
                      <SelectItem value="acordo">Rescisão por acordo</SelectItem>
                      <SelectItem value="termino_experiencia">Término de experiência</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Data de Desligamento</Label>
                  <Input type="date" {...register("dataDesligamento", { required: true })} />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Informações do Contrato
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Salário Base (Mensal)</Label>
                  <Input type="number" step="0.01" {...register("salarioBase", { required: true, valueAsNumber: true })} />
                </div>
                <div className="space-y-2">
                  <Label>Dependentes para IRRF</Label>
                  <Input type="number" {...register("dependentes", { valueAsNumber: true })} />
                </div>
                <div className="space-y-2">
                  <Label>Média de Remuneração Variável (Últimos 12 meses)</Label>
                  <Input type="number" step="0.01" {...register("mediaVariavel", { valueAsNumber: true })} />
                  <p className="text-[10px] text-muted-foreground">Horas extras, comissões, adicionais, etc.</p>
                </div>
                <div className="space-y-2">
                  <Label>Aviso Prévio</Label>
                  <Select 
                    defaultValue="trabalhado"
                    onValueChange={(v) => setValue("avisoPrevio", v as any)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo de aviso" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="trabalhado">Trabalhado</SelectItem>
                      <SelectItem value="indenizado">Indenizado pelo Empregador</SelectItem>
                      <SelectItem value="nao_cumprido">Não Cumprido pelo Empregado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Férias
              </h2>
              <div className="p-4 rounded-lg bg-blue-500/5 border border-blue-500/10 mb-4">
                <p className="text-sm text-blue-500 flex items-center gap-2">
                  <Info className="h-4 w-4" /> O sistema calcula automaticamente as férias proporcionais baseadas nas datas.
                </p>
              </div>
              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="feriasVencidas" 
                    onCheckedChange={(checked) => setValue("feriasVencidas", checked as boolean)} 
                  />
                  <Label htmlFor="feriasVencidas" className="cursor-pointer">
                    Possui 1 (um) período de férias vencidas?
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground ml-6">
                  Se o funcionário completou o período aquisitivo e não gozou as férias até a data de desligamento.
                </p>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> 13º Salário
              </h2>
              <div className="p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                <p className="text-sm text-emerald-600 font-medium">Cálculo Automático</p>
                <p className="text-xs text-muted-foreground mt-1">
                  O sistema projeta os avos de 13º salário (proporcional e indenizado) com base na data de admissão e desligamento, respeitando a regra de 15 dias trabalhados no mês.
                </p>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Saldo de Salário
              </h2>
              <div className="p-4 rounded-lg bg-slate-500/5 border">
                <p className="text-sm font-medium">Dias Trabalhados no Mês do Desligamento</p>
                <p className="text-xs text-muted-foreground mt-1">
                  O saldo de salário será calculado automaticamente considerando os dias entre o primeiro dia do mês e a data de desligamento informada.
                </p>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Aviso-Prévio
              </h2>
              <div className="grid grid-cols-1 gap-4">
                <div className="p-4 rounded-lg bg-blue-500/5 border border-blue-500/20">
                  <h4 className="text-sm font-bold mb-2">Resumo da Configuração</h4>
                  <div className="text-xs space-y-1">
                    <p><strong>Tipo:</strong> {watch("avisoPrevio") === 'trabalhado' ? 'Trabalhado' : watch("avisoPrevio") === 'indenizado' ? 'Indenizado' : 'Não Cumprido'}</p>
                    <p>O sistema aplica a Lei 12.506/2011 (3 dias extras por ano trabalhado, até o limite de 60 dias extras).</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> FGTS
              </h2>
              <div className="p-4 rounded-lg bg-amber-500/5 border border-amber-500/20">
                <h4 className="text-sm font-bold text-amber-600 mb-2">Multa Rescisória</h4>
                <p className="text-xs text-muted-foreground">
                  Para o cálculo da multa de 40% (ou 20% em caso de acordo), o sistema calcula sobre o saldo informado.
                </p>
                <div className="mt-4 space-y-2">
                  <Label>Saldo para Fins Rescisórios (Extrato CEF)</Label>
                  <Input type="number" step="0.01" placeholder="R$ 0,00" />
                  <p className="text-[10px] text-muted-foreground italic">* O sistema usará este valor apenas para a multa. O FGTS do mês da rescisão é somado separadamente.</p>
                </div>
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-right-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-500" /> Outros Descontos
              </h2>
              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label>Adiantamento Salarial / Vales</Label>
                  <Input type="number" step="0.01" placeholder="R$ 0,00" />
                </div>
                <div className="space-y-2">
                  <Label>Empréstimo Consignado</Label>
                  <Input type="number" step="0.01" placeholder="R$ 0,00" />
                </div>
                <div className="space-y-2">
                  <Label>Outros Descontos Diversos</Label>
                  <Input type="number" step="0.01" placeholder="R$ 0,00" />
                </div>
              </div>
            </div>
          )}

          {step === 10 && result && (
            <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
              <div className="flex items-center justify-between border-b pb-4">
                <h2 className="text-xl font-bold">Resumo da Rescisão</h2>
                <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/20">
                  Cálculo CLT Realizado
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-4 bg-emerald-500/5 border-emerald-500/10">
                  <p className="text-xs uppercase font-bold text-muted-foreground">Total Proventos</p>
                  <p className="text-2xl font-bold text-emerald-500">{formatCurrency(result.resumo.totalProventos)}</p>
                </Card>
                <Card className="p-4 bg-red-500/5 border-red-500/10">
                  <p className="text-xs uppercase font-bold text-muted-foreground">Total Descontos</p>
                  <p className="text-2xl font-bold text-red-500">{formatCurrency(result.resumo.totalDescontos)}</p>
                </Card>
                <Card className="p-4 bg-blue-500/5 border-blue-500/10 ring-2 ring-blue-500/20">
                  <p className="text-xs uppercase font-bold text-muted-foreground">Valor Líquido</p>
                  <p className="text-2xl font-bold text-blue-600">{formatCurrency(result.resumo.valorLiquido)}</p>
                </Card>
              </div>

              <div className="space-y-4">
                <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">Detalhamento de Verbas</h3>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead>Verba / Descrição</TableHead>
                        <TableHead>Base</TableHead>
                        <TableHead>Ref.</TableHead>
                        <TableHead className="text-right">Proventos</TableHead>
                        <TableHead className="text-right">Descontos</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.verbas.map((v, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{v.descricao}</TableCell>
                          <TableCell className="text-muted-foreground text-xs">{formatCurrency(v.base)}</TableCell>
                          <TableCell className="text-xs">{v.quantidade}</TableCell>
                          <TableCell className="text-right font-mono">{formatCurrency(v.valor)}</TableCell>
                          <TableCell className="text-right text-muted-foreground">—</TableCell>
                          <TableCell>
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
                                    {v.memoria.map((m, mi) => (
                                      <div key={mi} className="text-[10px] flex justify-between gap-4">
                                        <span className="text-muted-foreground">{m.label}:</span>
                                        <span className="font-mono">{m.formula || formatCurrency(m.value)}</span>
                                      </div>
                                    ))}
                                    <div className="pt-1 mt-1 border-t flex justify-between text-xs font-bold">
                                      <span>Resultado:</span>
                                      <span>{formatCurrency(v.valor)}</span>
                                    </div>
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </TableCell>
                        </TableRow>
                      ))}
                      {result.descontos.map((d, i) => (
                        <TableRow key={i} className="bg-red-500/5">
                          <TableCell className="font-medium">{d.descricao}</TableCell>
                          <TableCell className="text-muted-foreground text-xs">{formatCurrency(d.base)}</TableCell>
                          <TableCell className="text-xs">{d.percentual}%</TableCell>
                          <TableCell className="text-right text-muted-foreground">—</TableCell>
                          <TableCell className="text-right font-mono text-red-500">{formatCurrency(d.valor)}</TableCell>
                          <TableCell></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                 <div className="p-4 rounded-lg bg-slate-500/5 border">
                    <h4 className="text-xs font-bold uppercase text-muted-foreground mb-2">FGTS e Multa</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>FGTS sobre Rescisão:</span>
                        <span className="font-mono">{formatCurrency(result.resumo.fgtsDevido)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Multa Rescisória (40%):</span>
                        <span className="font-mono">{formatCurrency(result.resumo.multaFgts)}</span>
                      </div>
                    </div>
                 </div>
                 <div className="p-4 rounded-lg bg-blue-500/5 border border-blue-500/20">
                    <h4 className="text-xs font-bold uppercase text-blue-500 mb-2">Orientações Contábeis</h4>
                    <p className="text-[11px] leading-relaxed">
                      Verifique se há férias vencidas ou em dobro no sistema de folha. 
                      Os valores de INSS e IRRF foram calculados de forma simplificada e devem ser conferidos com a tabela vigente no momento do fechamento.
                    </p>
                 </div>
              </div>
            </div>
          )}

          <div className="flex justify-between pt-6 border-t mt-8">
            <Button 
              type="button" 
              variant="outline" 
              disabled={step === 1} 
              onClick={prevStep}
              className="gap-2"
            >
              <ChevronLeft className="h-4 w-4" /> Voltar
            </Button>
            
            <div className="flex gap-2">
              {step === 10 ? (
                <>
                  <Button 
                    type="button" 
                    variant="outline" 
                    className="gap-2"
                    onClick={() => {
                      if (!result) return;
                      TerminationPDF.generate(result, watch(), company);
                    }}
                  >
                    <Printer className="h-4 w-4" /> Imprimir Demonstrativo
                  </Button>


                  <Button 
                    type="button"

                    className="bg-emerald-600 hover:bg-emerald-700 gap-2"
                    onClick={async () => {
                      if (!result) return;
                      
                      const data = watch();
                      
                      const { data: termination, error: termError } = await supabase
                        .from('labor_terminations')
                        .insert({
                          company_id: companyId,
                          employee_name: data.employee_name || 'N/A',
                          employee_cpf: data.employee_cpf || '000.000.000-00',

                          data_admissao: data.dataAdmissao,
                          data_desligamento: data.dataDesligamento,
                          tipo_rescisao: data.tipoRescisao,
                          salario_base: data.salarioBase,
                          media_variavel: data.mediaVariavel,
                          dependentes: data.dependentes,
                          aviso_previo: data.avisoPrevio,
                          valor_proventos: result.resumo.totalProventos,
                          valor_descontos: result.resumo.totalDescontos,
                          valor_liquido: result.resumo.valorLiquido,
                          status: 'finalizado'
                        })
                        .select()
                        .single();


                      if (termError) {
                        toast.error("Erro ao salvar rescisão: " + termError.message);
                        return;
                      }

                      // Salvar itens (verbas)
                      const items = result.verbas.map(v => ({
                        termination_id: termination.id,
                        tipo: v.tipo,
                        descricao: v.descricao,
                        base: v.base,
                        quantidade: v.quantidade,
                        valor: v.valor,
                        memoria: v.memoria as any
                      }));


                      const { error: itemsError } = await supabase
                        .from('labor_termination_items')
                        .insert(items);

                      if (itemsError) {
                        toast.error("Erro ao salvar itens: " + itemsError.message);
                        return;
                      }

                      toast.success("Cálculo de rescisão salvo com sucesso!");
                      onComplete();
                    }}
                  >
                    <Save className="h-4 w-4" /> Finalizar Cálculo
                  </Button>

                </>
              ) : step === 9 ? (
                <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 gap-2">
                  <Calculator className="h-4 w-4" /> Calcular Rescisão
                </Button>
              ) : (
                <Button type="button" onClick={nextStep} className="gap-2">
                  Próximo <ChevronRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
