import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Plus, Trash2, Pencil, ChevronDown, X, Check } from "lucide-react";
import { useLavaJatoAddons, useLavaJatoCrud } from "@/hooks/useLavaJato";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface FormState {
  id?: string;
  nome: string;
  preco: string;
  descricao: string;
  ativo: boolean;
}

const EMPTY: FormState = { nome: "", preco: "", descricao: "", ativo: true };

export default function LavaJatoAddonsCard({ companyId }: { companyId?: string }) {
  const [open, setOpen] = useState(false);
  const { data: addons = [] } = useLavaJatoAddons(companyId);
  const { save, remove } = useLavaJatoCrud("lavajato_addons", companyId, "lavajato-addons");
  const [form, setForm] = useState<FormState | null>(null);

  const ativos = (addons as any[]).filter((a) => a.ativo).length;

  const submit = () => {
    if (!form) return;
    const nome = form.nome.trim();
    if (!nome) return toast.error("Informe o nome do adicional.");
    const preco = Number(String(form.preco).replace(",", ".")) || 0;
    save.mutate(
      {
        ...(form.id ? { id: form.id } : {}),
        nome,
        preco,
        descricao: form.descricao.trim() || null,
        ativo: form.ativo,
      },
      { onSuccess: () => setForm(null) },
    );
  };

  return (
    <Card>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="pb-3 cursor-pointer select-none">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" /> Adicionais
                  <Badge variant="secondary" className="text-[10px]">{ativos} ativos</Badge>
                </CardTitle>
                <CardDescription>
                  Itens extras cobrados junto da lavagem (ex.: lavagem de motor, passar cera). Cada um tem seu valor.
                </CardDescription>
              </div>
              <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} />
            </div>
          </CardHeader>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {(addons as any[]).length === 0 && (
                <p className="text-sm text-muted-foreground sm:col-span-2">Nenhum adicional cadastrado ainda.</p>
              )}
              {(addons as any[]).map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-lg border p-2.5">
                  <Switch
                    checked={!!a.ativo}
                    onCheckedChange={(v) => save.mutate({ id: a.id, ativo: v })}
                  />
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm font-medium truncate", !a.ativo && "text-muted-foreground")}>{a.nome}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {brl(a.preco)}{a.descricao ? ` · ${a.descricao}` : ""}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() =>
                      setForm({
                        id: a.id,
                        nome: a.nome,
                        preco: String(a.preco ?? ""),
                        descricao: a.descricao || "",
                        ativo: a.ativo !== false,
                      })
                    }
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => remove.mutate(a.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>

            {form ? (
              <div className="rounded-lg border p-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Nome do adicional</Label>
                    <Input
                      value={form.nome}
                      onChange={(e) => setForm({ ...form, nome: e.target.value })}
                      placeholder="Ex.: Lavagem de motor"
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Valor</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.preco}
                      onChange={(e) => setForm({ ...form, preco: e.target.value })}
                      placeholder="0,00"
                      className="h-9"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Descrição (opcional)</Label>
                  <Input
                    value={form.descricao}
                    onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                    placeholder="Ex.: inclui desengraxante e secagem"
                    className="h-9"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />
                  <Label className="text-sm">Disponível no app e na fila</Label>
                </div>
                <div className="flex gap-2">
                  <Button onClick={submit} disabled={save.isPending} className="gap-1.5">
                    <Check className="h-4 w-4" /> {form.id ? "Salvar alterações" : "Adicionar"}
                  </Button>
                  <Button variant="ghost" onClick={() => setForm(null)} className="gap-1.5">
                    <X className="h-4 w-4" /> Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setForm({ ...EMPTY })} className="gap-1.5">
                <Plus className="h-4 w-4" /> Novo adicional
              </Button>
            )}

            <p className="text-xs text-muted-foreground">
              Os adicionais ativos aparecem para seleção na nova lavagem e no app, somando ao total do pedido.
            </p>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
