import { useState } from "react";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { 
  CalendarDays, 
  Plus, 
  Loader2, 
  Lock, 
  Unlock,
  ClipboardList,
  Trash2
} from "lucide-react";

interface Competence {
  id: string;
  ano_mes: string;
  status: string;
  aberta_em: string;
  fechada_em: string | null;
}

export function CompetenciaManager() {
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedAnoMes, setSelectedAnoMes] = useState(() => format(new Date(), "yyyy-MM"));

  const { data: competences, isLoading } = useQuery({
    queryKey: ["competences"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competences")
        .select("*")
        .order("ano_mes", { ascending: false });
      
      if (error) throw error;
      return data as Competence[];
    },
  });

  const createCompetenceMutation = useMutation({
    mutationFn: async (anoMes: string) => {
      // Check if competence already exists in the database (not just cache)
      const { data: existing } = await supabase
        .from("competences")
        .select("id")
        .eq("ano_mes", anoMes)
        .maybeSingle();
      
      if (existing) {
        throw new Error("Competência já existe para este período");
      }
      
      const { data, error } = await supabase
        .from("competences")
        .insert({ ano_mes: anoMes })
        .select()
        .single();
      
      if (error) {
        if (error.code === "23505") {
          throw new Error("Competência já existe para este período");
        }
        throw error;
      }
      return data;
    },
    onSuccess: async (competence) => {
      // Generate tasks for all companies with enabled obligations
      await generateTasksForCompetence(competence.id, competence.ano_mes);
      toast.success("Competência criada e tarefas geradas!");
      queryClient.invalidateQueries({ queryKey: ["competences"] });
      setDialogOpen(false);
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao criar competência");
    },
  });

  const generateTasksForCompetence = async (competenceId: string, anoMes: string) => {
    // Fetch all companies with their obligations
    const { data: companies } = await supabase
      .from("companies")
      .select("id, razao_social, configuracoes, cliente_desde")
      .eq("status", "ativo");

    if (!companies?.length) return;

    for (const company of companies) {
      // Não gerar tarefas de competências anteriores ao início do cliente
      if (!isClienteAtivoNaCompetencia((company as any).cliente_desde, anoMes)) continue;
      // Fetch enabled obligations for this company
      const { data: companyObligations } = await supabase
        .from("company_obligations")
        .select(`
          obligation_id,
          prazo_especifico,
          obligation_catalog (
            id,
            nome,
            departamento,
            periodicidade,
            vencimento_padrao,
            descricao
          )
        `)
        .eq("company_id", company.id)
        .eq("habilitada", true);

      if (!companyObligations?.length) continue;

      // Filter obligations by periodicity
      const [year, month] = anoMes.split("-").map(Number);
      const isAnnual = month === 1; // Only generate annual tasks in January
      const isTrimestral = [3, 6, 9, 12].includes(month);
      const isSemestral = [6, 12].includes(month);

      const tasksToCreate = companyObligations
        .filter(co => {
          const obligation = co.obligation_catalog as any;
          if (!obligation) return false;

          const config = company.configuracoes as Record<string, boolean> | null;
          const moduleKey = `${obligation.departamento}_habilitado`;
          if (config?.[moduleKey] === false) return false;
          
          switch (obligation.periodicidade) {
            case "mensal": return true;
            case "trimestral": return isTrimestral;
            case "semestral": return isSemestral;
            case "anual": return isAnnual;
            case "eventual": return false; // Don't auto-create eventual tasks
            default: return true;
          }
        })
        .map(co => {
          const obligation = co.obligation_catalog as any;
          const dueDay = co.prazo_especifico || obligation.vencimento_padrao || 15;
          const dueDate = new Date(year, month - 1, Math.min(dueDay, 28));
          
          return {
            competence_id: competenceId,
            company_id: company.id,
            obligation_id: obligation.id,
            departamento: obligation.departamento,
            titulo: `${obligation.nome} - ${company.razao_social}`,
            descricao: obligation.descricao,
            prazo: format(dueDate, "yyyy-MM-dd"),
            status: "novo",
          };
        });

      if (tasksToCreate.length > 0) {
        await supabase.from("competence_tasks").insert(tasksToCreate);
      }
    }
  };

  const handleCreate = async () => {
    if (!selectedAnoMes) {
      toast.error("Selecione um período");
      return;
    }
    setIsCreating(true);
    await createCompetenceMutation.mutateAsync(selectedAnoMes);
    setIsCreating(false);
  };

  const deleteCompetenceMutation = useMutation({
    mutationFn: async (competenceId: string) => {
      // First, delete all tasks associated with this competence
      const { error: tasksError } = await supabase
        .from("competence_tasks")
        .delete()
        .eq("competence_id", competenceId);
      
      if (tasksError) throw tasksError;

      // Then delete the competence itself
      const { error } = await supabase
        .from("competences")
        .delete()
        .eq("id", competenceId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Competência excluída com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["competences"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao excluir competência");
    },
  });

  const handleDelete = async (competenceId: string) => {
    setDeletingId(competenceId);
    await deleteCompetenceMutation.mutateAsync(competenceId);
    setDeletingId(null);
  };

  const formatAnoMes = (anoMes: string) => {
    try {
      const date = parse(anoMes, "yyyy-MM", new Date());
      return format(date, "MMMM 'de' yyyy", { locale: ptBR });
    } catch {
      return anoMes;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" />
            Competências
          </CardTitle>
          <CardDescription>
            Gerencie as competências mensais e as tarefas geradas
          </CardDescription>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="btn-gold" disabled={isCreating}>
              {isCreating ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Plus className="h-4 w-4 mr-2" />
              )}
              Nova Competência
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Criar Nova Competência</DialogTitle>
              <DialogDescription>
                Selecione o período e gere automaticamente as tarefas para as empresas ativas.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Label htmlFor="anoMes">Período (Mês/Ano)</Label>
              <Input
                id="anoMes"
                type="month"
                value={selectedAnoMes}
                onChange={(e) => setSelectedAnoMes(e.target.value)}
                className="mt-2"
              />
              {competences?.find(c => c.ano_mes === selectedAnoMes) && (
                <p className="text-sm text-destructive mt-2">
                  Já existe uma competência para este período
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                onClick={handleCreate} 
                className="btn-gold"
                disabled={isCreating || !!competences?.find(c => c.ano_mes === selectedAnoMes)}
              >
                {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Criar Competência
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Competência</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aberta em</TableHead>
                <TableHead>Fechada em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {competences && competences.length > 0 ? (
                competences.map((comp) => (
                  <TableRow key={comp.id}>
                    <TableCell className="font-medium capitalize">
                      {formatAnoMes(comp.ano_mes)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={comp.status === "aberta" ? "default" : "secondary"}>
                        {comp.status === "aberta" ? (
                          <><Unlock className="h-3 w-3 mr-1" /> Aberta</>
                        ) : (
                          <><Lock className="h-3 w-3 mr-1" /> Fechada</>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {format(new Date(comp.aberta_em), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell>
                      {comp.fechada_em 
                        ? format(new Date(comp.fechada_em), "dd/MM/yyyy HH:mm")
                        : "-"
                      }
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="ghost" size="sm">
                        <ClipboardList className="h-4 w-4 mr-2" />
                        Ver Tarefas
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-destructive hover:text-destructive"
                            disabled={deletingId === comp.id}
                          >
                            {deletingId === comp.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir Competência</AlertDialogTitle>
                            <AlertDialogDescription>
                              Tem certeza que deseja excluir a competência de{" "}
                              <strong className="capitalize">{formatAnoMes(comp.ano_mes)}</strong>?
                              <br /><br />
                              <span className="text-destructive font-medium">
                                Atenção: Todas as tarefas associadas a esta competência também serão excluídas.
                              </span>
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction 
                              onClick={() => handleDelete(comp.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Excluir
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    Nenhuma competência criada. Clique em "Nova Competência" para começar.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
