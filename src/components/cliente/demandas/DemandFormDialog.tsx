import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface DemandFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  members: Array<{ id: string; nome: string; funcao: string | null }>;
  demand?: any;
}

export default function DemandFormDialog({ open, onOpenChange, companyId, members, demand }: DemandFormDialogProps) {
  const { user } = useAuth();
  const { isDark } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [prioridade, setPrioridade] = useState("media");
  const [categoria, setCategoria] = useState("");
  const [prazo, setPrazo] = useState("");
  const [responsavelId, setResponsavelId] = useState("");

  const isEditing = !!demand;

  useEffect(() => {
    if (demand) {
      setTitulo(demand.titulo || "");
      setDescricao(demand.descricao || "");
      setPrioridade(demand.prioridade || "media");
      setCategoria(demand.categoria || "");
      setPrazo(demand.prazo ? demand.prazo.split("T")[0] : "");
      setResponsavelId(demand.responsavel_id || "");
    } else {
      setTitulo("");
      setDescricao("");
      setPrioridade("media");
      setCategoria("");
      setPrazo("");
      setResponsavelId("");
    }
  }, [demand, open]);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        company_id: companyId,
        titulo,
        descricao: descricao || null,
        prioridade,
        categoria: categoria || null,
        prazo: prazo ? new Date(prazo + "T23:59:59").toISOString() : null,
        responsavel_id: responsavelId || null,
        criado_por: user!.id,
      };

      if (isEditing) {
        const { criado_por, company_id, ...updatePayload } = payload;
        const { error } = await supabase.from("company_demands").update(updatePayload).eq("id", demand.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("company_demands").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-demands"] });
      toast.success(isEditing ? t.demandUpdated : t.demandCreated);
      onOpenChange(false);
    },
    onError: () => {
      toast.error(t.demandError);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-lg", isDark && "bg-[#0a0a0a] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle>{isEditing ? t.editDemand : t.newDemand}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>{t.demandTitle}</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={t.demandTitlePlaceholder} className={isDark ? "bg-white/5 border-white/10" : ""} />
          </div>

          <div>
            <Label>{t.description}</Label>
            <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={t.demandDescriptionPlaceholder} rows={3} className={isDark ? "bg-white/5 border-white/10" : ""} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t.priorityLabel}</Label>
              <Select value={prioridade} onValueChange={setPrioridade}>
                <SelectTrigger className={isDark ? "bg-white/5 border-white/10" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alta">{t.priorityHigh}</SelectItem>
                  <SelectItem value="media">{t.priorityMedium}</SelectItem>
                  <SelectItem value="baixa">{t.priorityLow}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t.category}</Label>
              <Input value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder={t.optional} className={isDark ? "bg-white/5 border-white/10" : ""} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t.demandAssignee}</Label>
              <Select value={responsavelId} onValueChange={setResponsavelId}>
                <SelectTrigger className={isDark ? "bg-white/5 border-white/10" : ""}>
                  <SelectValue placeholder={t.demandSelectMember} />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.nome} {m.funcao ? `(${m.funcao})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t.demandDeadline}</Label>
              <Input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={isDark ? "bg-white/5 border-white/10" : ""} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>{t.cancel}</Button>
            <Button onClick={() => mutation.mutate()} disabled={!titulo.trim() || mutation.isPending} className="bg-[#1e3a5f] hover:bg-[#2a4a6f] text-white">
              {mutation.isPending ? t.saving : isEditing ? t.save : t.demandCreate}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
