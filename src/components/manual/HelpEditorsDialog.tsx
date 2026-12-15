import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HelpEditorsDialog({ open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [selected, setSelected] = useState<string>("");

  const { data: internos = [] } = useQuery({
    queryKey: ["help-internal-profiles"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("user_type", "internal")
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: editors = [], isLoading } = useQuery({
    queryKey: ["help-editors-list"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("help_editors").select("id, user_id, created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const grant = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from("help_editors")
        .insert({ user_id: userId, granted_by: user?.id ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      setSelected("");
      queryClient.invalidateQueries({ queryKey: ["help-editors-list"] });
      queryClient.invalidateQueries({ queryKey: ["help-editor"] });
      toast.success("Permissão concedida");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao conceder permissão"),
  });

  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("help_editors").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["help-editors-list"] });
      queryClient.invalidateQueries({ queryKey: ["help-editor"] });
      toast.success("Permissão removida");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao remover permissão"),
  });

  const nameOf = (userId: string) => {
    const p = internos.find((i: any) => i.id === userId);
    return p?.full_name || p?.email || userId;
  };

  const disponiveis = internos.filter((p: any) => !editors.some((e: any) => e.user_id === p.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editores da Central de Ajuda</DialogTitle>
          <DialogDescription>
            Colaboradores internos autorizados a criar e editar tutoriais. Sócios e super admins já têm acesso.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione um colaborador" />
            </SelectTrigger>
            <SelectContent>
              {disponiveis.map((p: any) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.full_name || p.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => selected && grant.mutate(selected)} disabled={!selected || grant.isPending}>
            <UserPlus className="h-4 w-4 mr-1.5" /> Liberar
          </Button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {isLoading ? (
            <div className="py-6 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : editors.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Nenhum editor adicional cadastrado.
            </p>
          ) : (
            editors.map((e: any) => (
              <div key={e.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                <span className="text-sm">{nameOf(e.user_id)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  onClick={() => revoke.mutate(e.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
