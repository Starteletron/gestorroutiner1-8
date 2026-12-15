import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LavaJatoOrder } from "@/hooks/useLavaJato";
import { useLavaJatoOperations } from "@/hooks/useLavaJatoOperations";
import { resolveStorageUrl } from "@/lib/storage-urls";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Camera, Plus, Trash2, Loader2 } from "lucide-react";

export default function LavaJatoInspectionDialog({ order, open, onClose, readonly = false }: { order: LavaJatoOrder; open: boolean; onClose: () => void; readonly?: boolean }) {
  const ops = useLavaJatoOperations(order.company_id);
  const [itens, setItens] = useState<Array<{ id: string; descricao: string; checked: boolean }>>([]);
  const [description, setDescription] = useState("");
  const [km, setKm] = useState("");
  const [fuel, setFuel] = useState("");
  useEffect(() => {
    if (!open) return;
    setItens(Array.isArray(order.checklist?.itens) ? order.checklist.itens : []);
    setKm(order.quilometragem != null ? String(order.quilometragem) : "");
    setFuel(order.combustivel || "");
    setDescription("");
  }, [open, order.id]);
  return <Dialog open={open} onOpenChange={(v) => !v && onClose()}><DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
    <DialogHeader><DialogTitle>Vistoria e fotos</DialogTitle><DialogDescription>{order.placa || order.cliente_nome} · Fotos visíveis apenas para pessoas com acesso a esta empresa.</DialogDescription></DialogHeader>
    <div className="grid grid-cols-2 gap-3"><div><Label htmlFor="inspection-km">Quilometragem</Label><Input id="inspection-km" inputMode="numeric" value={km} disabled={readonly} onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))} /></div><div><Label htmlFor="inspection-fuel">Combustível</Label><Input id="inspection-fuel" value={fuel} disabled={readonly} placeholder="Ex.: 1/2 tanque" onChange={(e) => setFuel(e.target.value)} /></div></div>
    <div className="space-y-2"><h3 className="font-semibold text-sm">Checklist de entrada</h3>{!itens.length && <p className="text-xs text-muted-foreground">Nenhum item de vistoria registrado.</p>}{itens.map((i) => <div key={i.id} className="flex items-center gap-2 rounded-lg border p-2"><Checkbox id={`check-${i.id}`} checked={i.checked === true} disabled={readonly} onCheckedChange={(v) => setItens((old) => old.map((x) => x.id === i.id ? { ...x, checked: v === true } : x))} /><Label htmlFor={`check-${i.id}`} className="flex-1 break-words text-sm">{i.descricao}</Label>{!readonly && <Button size="icon" variant="ghost" aria-label={`Remover item ${i.descricao}`} onClick={() => setItens((old) => old.filter((x) => x.id !== i.id))}><Trash2 className="h-4 w-4" /></Button>}</div>)}</div>
    {!readonly && <><div className="flex gap-2"><Input aria-label="Novo item de vistoria" placeholder="Ex.: risco no para-choque" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} /><Button variant="outline" disabled={!description.trim()} onClick={() => { setItens((old) => [...old, { id: crypto.randomUUID(), descricao: description.trim(), checked: false }]); setDescription(""); }}><Plus className="mr-1 h-4 w-4" />Adicionar item</Button></div><Button disabled={ops.saveInspection.isPending} onClick={() => ops.saveInspection.mutate({ orderId: order.id, checklist: { itens }, quilometragem: km ? Number(km) : null, combustivel: fuel.trim() || null })}>{ops.saveInspection.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar vistoria</Button></>}
    {(["antes", "depois"] as const).map((phase) => <section key={phase} className="space-y-2 border-t pt-3"><h3 className="text-sm font-semibold">Fotos {phase === "antes" ? "antes da lavagem" : "depois da lavagem"}</h3><div className="grid grid-cols-3 gap-2">{(order[phase === "antes" ? "fotos_antes" : "fotos_depois"] || []).map((path) => <PrivatePhoto key={path} path={path} />)}</div>{!readonly && <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs hover:bg-accent"><Camera className="h-4 w-4" />{ops.uploadPhoto.isPending ? "Salvando foto..." : `Adicionar foto ${phase === "antes" ? "antes" : "depois"}`}<input aria-label={`Foto ${phase}`} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" capture="environment" className="sr-only" disabled={ops.uploadPhoto.isPending} onChange={(e) => { const file = e.target.files?.[0]; if (file) ops.uploadPhoto.mutate({ order, phase, file }); e.target.value = ""; }} /></label>}</section>)}
    <Button variant="outline" onClick={onClose}>Fechar vistoria</Button>
  </DialogContent></Dialog>;
}
function PrivatePhoto({ path }: { path: string }) {
  const { data: url, isLoading } = useQuery({ queryKey: ["lavajato-photo", path], queryFn: () => resolveStorageUrl(path), staleTime: 5 * 60 * 1000 });
  return url && /^https?:\/\//.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Foto da vistoria do veículo" className="aspect-square w-full rounded-lg object-cover" /></a> : <div className="flex aspect-square items-center justify-center rounded-lg bg-muted p-2 text-center text-xs text-muted-foreground">{isLoading ? "Carregando..." : "Foto indisponível"}</div>;
}
