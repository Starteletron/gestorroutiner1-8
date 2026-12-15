import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, Loader2, ListTree } from "lucide-react";
import { toast } from "sonner";

interface Subtask {
  id: string;
  obligation_id: string;
  nome: string;
  descricao?: string;
  ordem: number;
  required: boolean;
}

interface SubtasksManagerDialogProps {
  obligationId: string | null;
  obligationName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SubtasksManagerDialog({
  obligationId,
  obligationName,
  open,
  onOpenChange,
}: SubtasksManagerDialogProps) {
  const queryClient = useQueryClient();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSubtask, setEditingSubtask] = useState<Subtask | null>(null);
  const [formData, setFormData] = useState({
    nome: "",
    descricao: "",
    ordem: 0,
    required: true,
  });

  const { data: subtasks, isLoading } = useQuery({
    queryKey: ["obligation-subtasks", obligationId],
    queryFn: async () => {
      if (!obligationId) return [];
      const { data, error } = await supabase
        .from("obligation_subtasks")
        .select("*")
        .eq("obligation_id", obligationId)
        .order("ordem", { ascending: true });
      if (error) throw error;
      return (data as any[]).map(item => ({
        ...item,
        required: item.required ?? true
      })) as Subtask[];
    },
    enabled: !!obligationId && open,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: any) => {
      if (editingSubtask) {
        const { error } = await supabase
          .from("obligation_subtasks")
          .update(data)
          .eq("id", editingSubtask.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("obligation_subtasks")
          .insert([{ ...data, obligation_id: obligationId }]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["obligation-subtasks", obligationId] });
      toast.success(editingSubtask ? "Subobrigação atualizada" : "Subobrigação criada");
      setIsFormOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast.error("Erro ao salvar: " + error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("obligation_subtasks")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["obligation-subtasks", obligationId] });
      toast.success("Subobrigação removida");
    },
    onError: (error: any) => {
      toast.error("Erro ao remover: " + error.message);
    },
  });

  const resetForm = () => {
    setFormData({
      nome: "",
      descricao: "",
      ordem: subtasks ? subtasks.length : 0,
      required: true,
    });
    setEditingSubtask(null);
  };

  const handleEdit = (subtask: Subtask) => {
    setEditingSubtask(subtask);
    setFormData({
      nome: subtask.nome,
      descricao: subtask.descricao || "",
      ordem: subtask.ordem,
      required: subtask.required,
    });
    setIsFormOpen(true);
  };

  const handleSave = () => {
    if (!formData.nome) {
      toast.error("O nome é obrigatório");
      return;
    }
    saveMutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Subobrigações: {obligationName}</DialogTitle>
          <DialogDescription>
            Defina as tarefas detalhadas que compõem esta obrigação.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="flex justify-between items-center mb-4">
            <h4 className="text-sm font-medium">Lista de Subobrigações</h4>
            <Button size="sm" onClick={() => { resetForm(); setIsFormOpen(true); }}>
              <Plus className="h-4 w-4 mr-2" />
              Nova Subobrigação
            </Button>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : subtasks && subtasks.length > 0 ? (
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">Ordem</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Obrigatória</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {subtasks.map((sub) => (
                    <TableRow key={sub.id}>
                      <TableCell>{sub.ordem}</TableCell>
                      <TableCell>
                        <div className="font-medium">{sub.nome}</div>
                        {sub.descricao && (
                          <div className="text-xs text-muted-foreground">{sub.descricao}</div>
                        )}
                      </TableCell>
                      <TableCell>{sub.required ? "Sim" : "Não"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(sub)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            onClick={() => {
                              if(confirm("Excluir esta subobrigação?")) {
                                deleteMutation.mutate(sub.id);
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground border rounded-md border-dashed">
              Nenhuma subobrigação configurada
            </div>
          )}
        </div>

        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingSubtask ? "Editar" : "Nova"} Subobrigação</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="nome">Nome</Label>
                <Input
                  id="nome"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  placeholder="Ex: Guia Transmitida"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="descricao">Descrição (Opcional)</Label>
                <Input
                  id="descricao"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="ordem">Ordem de exibição</Label>
                  <Input
                    id="ordem"
                    type="number"
                    value={formData.ordem}
                    onChange={(e) => setFormData({ ...formData, ordem: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="flex items-center space-x-2 pt-8">
                  <Checkbox
                    id="required"
                    checked={formData.required}
                    onCheckedChange={(checked) => setFormData({ ...formData, required: checked === true })}
                  />
                  <Label htmlFor="required">Obrigatória para conclusão</Label>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsFormOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
