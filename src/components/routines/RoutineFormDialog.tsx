import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RoutineSubtasksEditor } from "./RoutineSubtasksEditor";
import { RoutineArea, RoutinePriority, RoutineSubtaskInput, useSaveRoutineTemplate, useSaveCompanyRoutine } from "@/hooks/useRoutines";

interface CommonProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: "template" | "company";
  companyId?: string;
  fixedArea?: RoutineArea;
  initial?: any | null;
}

export const RoutineFormDialog = ({ open, onOpenChange, mode, companyId, fixedArea, initial }: CommonProps) => {
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [area, setArea] = useState<RoutineArea>(fixedArea ?? "geral");
  const [categoria, setCategoria] = useState("");
  const [prioridade, setPrioridade] = useState<RoutinePriority>("media");
  const [subtasks, setSubtasks] = useState<RoutineSubtaskInput[]>([]);

  useEffect(() => {
    if (!open) return;
    setNome(initial?.nome ?? "");
    setDescricao(initial?.descricao ?? "");
    setArea(fixedArea ?? initial?.area ?? "geral");
    setCategoria(initial?.categoria ?? "");
    setPrioridade(initial?.prioridade ?? "media");
    const src = initial?.routine_template_subtasks ?? initial?.company_routine_subtasks ?? [];
    setSubtasks(
      src
        .sort((a: any, b: any) => a.ordem - b.ordem)
        .map((s: any, i: number) => ({
          titulo: s.titulo,
          descricao: s.descricao ?? "",
          ordem: i,
          obrigatoria: !!s.obrigatoria,
        }))
    );
  }, [open, initial, fixedArea]);

  const saveTemplate = useSaveRoutineTemplate();
  const saveCompanyRoutine = useSaveCompanyRoutine();

  const handleSave = async () => {
    if (!nome.trim()) return;
    const payload = {
      id: initial?.id,
      nome: nome.trim(),
      descricao: descricao || undefined,
      area,
      categoria: categoria || undefined,
      prioridade,
      subtasks: subtasks.filter(s => s.titulo.trim()).map((s, i) => ({ ...s, ordem: i })),
    };
    if (mode === "template") {
      await saveTemplate.mutateAsync(payload);
    } else if (companyId) {
      await saveCompanyRoutine.mutateAsync({ ...payload, company_id: companyId });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Editar rotina" : "Nova rotina"}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="geral">
          <TabsList>
            <TabsTrigger value="geral">Geral</TabsTrigger>
            <TabsTrigger value="subtasks">Subtarefas ({subtasks.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="geral" className="space-y-3">
            <div>
              <Label>Nome *</Label>
              <Input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex.: Fechamento mensal" />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea value={descricao} onChange={e => setDescricao(e.target.value)} rows={3} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Área</Label>
                <Select value={area} onValueChange={v => setArea(v as RoutineArea)} disabled={!!fixedArea}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="geral">Geral</SelectItem>
                    <SelectItem value="fiscal">Fiscal</SelectItem>
                    <SelectItem value="financeiro">Financeiro</SelectItem>
                    <SelectItem value="dp">DP</SelectItem>
                    <SelectItem value="contabil">Contábil</SelectItem>
                    <SelectItem value="processual">Processual</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Categoria</Label>
                <Input value={categoria} onChange={e => setCategoria(e.target.value)} />
              </div>
              <div>
                <Label>Prioridade</Label>
                <Select value={prioridade} onValueChange={v => setPrioridade(v as RoutinePriority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="baixa">Baixa</SelectItem>
                    <SelectItem value="media">Média</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                    <SelectItem value="urgente">Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="subtasks">
            <RoutineSubtasksEditor value={subtasks} onChange={setSubtasks} />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!nome.trim()}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
