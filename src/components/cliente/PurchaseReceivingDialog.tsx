import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Package, Camera, CheckCircle2, AlertTriangle, Truck, X, Hash, Plus, Trash2, FileSpreadsheet, Download } from "lucide-react";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface PurchaseReceivingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchase: any;
  onComplete: () => void;
}

interface ItemReceiving {
  purchase_item_id: string;
  product_id: string | null;
  product_name: string;
  quantidade_esperada: number;
  quantidade_recebida: number;
  condicao: "sem_avaria" | "com_avaria";
  avaria_descricao: string;
  avaria_fotos: File[];
  avaria_fotos_preview: string[];
  serial_numbers: string[];
}

const PurchaseReceivingDialog = ({ open, onOpenChange, purchase, onComplete }: PurchaseReceivingDialogProps) => {
  const { user } = useAuth();
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();

  const [transportadora, setTransportadora] = useState(purchase?.transportadora || "");
  const [dataRecebimento, setDataRecebimento] = useState(new Date().toISOString().slice(0, 16));
  const [itemsReceiving, setItemsReceiving] = useState<ItemReceiving[]>([]);
  const snFileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const handleImportSNs = (itemIndex: number, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        const serials: string[] = [];
        for (const row of rows) {
          if (!row || row.length === 0) continue;
          const val = String(row[0] ?? "").trim();
          if (!val || val.toLowerCase() === "serial" || val.toLowerCase() === "sn" || val.toLowerCase() === "numero_serie" || val.toLowerCase() === "número de série") continue;
          serials.push(val);
        }

        if (serials.length === 0) {
          toast.error("Nenhum número de série encontrado na planilha");
          return;
        }

        setItemsReceiving(prev => prev.map((item, i) => {
          if (i !== itemIndex) return item;
          const existing = item.serial_numbers.filter(s => s.trim());
          return { ...item, serial_numbers: [...existing, ...serials] };
        }));

        toast.success(`${serials.length} número(s) de série importado(s)`);
      } catch {
        toast.error("Erro ao ler a planilha. Verifique o formato.");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDownloadSNTemplate = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["numero_serie"],
      ["SN-EXEMPLO-001"],
      ["SN-EXEMPLO-002"],
    ]);
    ws["!cols"] = [{ wch: 25 }];
    XLSX.utils.book_append_sheet(wb, ws, "SNs");
    XLSX.writeFile(wb, "modelo_numeros_serie.xlsx");
  };

  const { data: purchaseItems } = useQuery({
    queryKey: ["purchase-items-receiving", purchase?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_items")
        .select("*")
        .eq("purchase_id", purchase.id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!purchase?.id && open,
  });

  useEffect(() => {
    if (purchaseItems && purchaseItems.length > 0 && itemsReceiving.length === 0) {
      setItemsReceiving(purchaseItems.map((item: any) => ({
        purchase_item_id: item.id,
        product_id: item.product_id,
        product_name: item.product_name,
        quantidade_esperada: Number(item.quantity),
        quantidade_recebida: Number(item.quantity),
        condicao: "sem_avaria" as const,
        avaria_descricao: "",
        avaria_fotos: [],
        avaria_fotos_preview: [],
        serial_numbers: [],
      })));
    }
  }, [purchaseItems]);

  const updateItem = (index: number, updates: Partial<ItemReceiving>) => {
    setItemsReceiving(prev => prev.map((item, i) => i === index ? { ...item, ...updates } : item));
  };

  const addSerialNumber = (index: number) => {
    setItemsReceiving(prev => prev.map((item, i) =>
      i === index ? { ...item, serial_numbers: [...item.serial_numbers, ""] } : item
    ));
  };

  const updateSerialNumber = (itemIndex: number, snIndex: number, value: string) => {
    setItemsReceiving(prev => prev.map((item, i) => {
      if (i !== itemIndex) return item;
      const updated = [...item.serial_numbers];
      updated[snIndex] = value;
      return { ...item, serial_numbers: updated };
    }));
  };

  const removeSerialNumber = (itemIndex: number, snIndex: number) => {
    setItemsReceiving(prev => prev.map((item, i) => {
      if (i !== itemIndex) return item;
      return { ...item, serial_numbers: item.serial_numbers.filter((_, si) => si !== snIndex) };
    }));
  };

  const addAllSerialSlots = (index: number) => {
    setItemsReceiving(prev => prev.map((item, i) => {
      if (i !== index) return item;
      const currentCount = item.serial_numbers.length;
      const needed = item.quantidade_recebida - currentCount;
      if (needed <= 0) return item;
      return { ...item, serial_numbers: [...item.serial_numbers, ...Array(needed).fill("")] };
    }));
  };

  const handlePhotoUpload = (index: number, files: FileList | null) => {
    if (!files) return;
    const newFiles = Array.from(files);
    const previews = newFiles.map(f => URL.createObjectURL(f));
    setItemsReceiving(prev => prev.map((item, i) => i === index ? {
      ...item,
      avaria_fotos: [...item.avaria_fotos, ...newFiles],
      avaria_fotos_preview: [...item.avaria_fotos_preview, ...previews],
    } : item));
  };

  const removePhoto = (itemIndex: number, photoIndex: number) => {
    setItemsReceiving(prev => prev.map((item, i) => {
      if (i !== itemIndex) return item;
      return {
        ...item,
        avaria_fotos: item.avaria_fotos.filter((_, pi) => pi !== photoIndex),
        avaria_fotos_preview: item.avaria_fotos_preview.filter((_, pi) => pi !== photoIndex),
      };
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!purchase?.id || !selectedCompany?.id) throw new Error("Dados inválidos");

      for (const item of itemsReceiving) {
        if (item.condicao === "com_avaria") {
          if (!item.avaria_descricao.trim()) throw new Error(`Descreva a avaria do produto "${item.product_name}"`);
          if (item.avaria_fotos.length === 0) throw new Error(`Adicione foto da avaria do produto "${item.product_name}"`);
        }
        // Validate SNs: no empty strings if added
        const filledSNs = item.serial_numbers.filter(sn => sn.trim());
        const emptySNs = item.serial_numbers.length - filledSNs.length;
        if (emptySNs > 0 && item.serial_numbers.length > 0) {
          throw new Error(`Preencha todos os números de série do produto "${item.product_name}" ou remova os campos vazios`);
        }
        // Check for duplicates within the item
        const uniqueSNs = new Set(filledSNs.map(s => s.trim().toUpperCase()));
        if (uniqueSNs.size !== filledSNs.length) {
          throw new Error(`Existem números de série duplicados no produto "${item.product_name}"`);
        }
      }

      // Upload photos and save receiving records
      for (const item of itemsReceiving) {
        let photoUrls: string[] = [];

        if (item.condicao === "com_avaria" && item.avaria_fotos.length > 0) {
          for (const file of item.avaria_fotos) {
            const ext = file.name.split(".").pop();
            const path = `${selectedCompany.id}/${purchase.id}/${crypto.randomUUID()}.${ext}`;
            const { error: uploadError } = await supabase.storage
              .from("damage-photos")
              .upload(path, file);
            if (uploadError) throw uploadError;
            const { data: urlData } = supabase.storage.from("damage-photos").getPublicUrl(path);
            photoUrls.push(urlData.publicUrl);
          }
        }

        // Auto-create product from NFe data if item wasn't linked to an existing product
        let productId = item.product_id;
        if (!productId) {
          const raw: any = purchaseItems?.find((pi: any) => pi.id === item.purchase_item_id);
          const { data: newProd, error: prodErr } = await supabase
            .from("products")
            .insert({
              company_id: selectedCompany.id,
              name: item.product_name,
              sku: raw?.sku || null,
              unit: raw?.unit || "un",
              cost: raw?.unit_cost || 0,
              price: raw?.unit_cost || 0,
              ncm: raw?.ncm || null,
              cfop: raw?.cfop || null,
              cest: raw?.cest || null,
              stock_quantity: 0,
              active: true,
            } as any)
            .select("id")
            .single();
          if (prodErr) throw new Error(`Erro ao criar produto "${item.product_name}": ${prodErr.message}`);
          productId = newProd.id;
          await supabase.from("purchase_items").update({ product_id: productId } as any).eq("id", item.purchase_item_id);
        }

        const { error } = await supabase.from("purchase_receiving").insert({
          purchase_id: purchase.id,
          purchase_item_id: item.purchase_item_id,
          product_id: productId,
          company_id: selectedCompany.id,
          quantidade_recebida: item.quantidade_recebida,
          fornecedor: purchase.supplier_name || null,
          transportadora: transportadora || null,
          data_recebimento: dataRecebimento,
          condicao: item.condicao,
          avaria_descricao: item.condicao === "com_avaria" ? item.avaria_descricao : null,
          avaria_fotos: photoUrls.length > 0 ? photoUrls : [],
          recebido_por: user?.id,
        } as any);
        if (error) throw error;

        // Insert serial numbers if provided
        const filledSNs = item.serial_numbers.filter(sn => sn.trim());
        if (filledSNs.length > 0 && productId) {
          const serialRows = filledSNs.map(sn => ({
            product_id: productId!,
            company_id: selectedCompany.id,
            serial_number: sn.trim(),
            status: "disponivel" as const,
          }));
          const { error: snError } = await supabase.from("product_serial_numbers").insert(serialRows);
          if (snError) throw new Error(`Erro ao salvar SNs de "${item.product_name}": ${snError.message}`);
        }
      }

      if (transportadora) {
        await supabase.from("purchases").update({ transportadora } as any).eq("id", purchase.id);
      }
    },
    onSuccess: () => {
      toast.success("Recebimento registrado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["purchase-receiving"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["product-serials"] });
      onComplete();
      onOpenChange(false);
    },
    onError: (err: any) => toast.error(err.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className={cn("max-w-2xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
            <Package className="h-5 w-5" />
            Registrar Recebimento
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {/* General info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className={theme.textSecondary}>Fornecedor</Label>
              <Input
                value={purchase?.supplier_name || ""}
                disabled
                className={cn("text-sm", theme.inputBg, theme.border, theme.textPrimary, "opacity-70")}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={theme.textSecondary}>
                <Truck className="h-3.5 w-3.5 inline mr-1" />
                Transportadora
              </Label>
              <Input
                value={transportadora}
                onChange={(e) => setTransportadora(e.target.value)}
                placeholder="Nome da transportadora"
                className={cn("text-sm", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className={theme.textSecondary}>Data e Hora do Recebimento</Label>
              <Input
                type="datetime-local"
                value={dataRecebimento}
                onChange={(e) => setDataRecebimento(e.target.value)}
                className={cn("text-sm", theme.inputBg, theme.border, theme.textPrimary)}
              />
            </div>
          </div>

          {/* Per-item receiving */}
          <div className="space-y-3">
            <h4 className={cn("text-sm font-semibold", theme.textPrimary)}>Itens Recebidos</h4>
            {itemsReceiving.map((item, index) => (
              <div
                key={item.purchase_item_id}
                className={cn(
                  "rounded-lg border p-3 space-y-3",
                  item.condicao === "com_avaria"
                    ? (isDark ? "border-amber-500/40 bg-amber-500/5" : "border-amber-200 bg-amber-50/50")
                    : (isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200")
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("text-sm font-medium truncate", theme.textPrimary)}>{item.product_name}</span>
                  {item.condicao === "sem_avaria" ? (
                    <Badge className="bg-emerald-500/20 text-emerald-500 text-[10px] border-0 shrink-0">
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Sem avaria
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-500/20 text-amber-500 text-[10px] border-0 shrink-0">
                      <AlertTriangle className="h-3 w-3 mr-1" /> Com avaria
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>Qtd Esperada</Label>
                    <Input value={item.quantidade_esperada} disabled className={cn("text-sm h-8", theme.inputBg, theme.border, theme.textPrimary, "opacity-70")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>Qtd Recebida</Label>
                    <Input
                      type="number"
                      min={0}
                      value={item.quantidade_recebida}
                      onChange={(e) => updateItem(index, { quantidade_recebida: Number(e.target.value) })}
                      className={cn("text-sm h-8", theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Condição do Produto</Label>
                  <Select
                    value={item.condicao}
                    onValueChange={(v) => updateItem(index, { condicao: v as any })}
                  >
                    <SelectTrigger className={cn("h-8 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                      <SelectItem value="sem_avaria" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                        ✅ Sem avaria
                      </SelectItem>
                      <SelectItem value="com_avaria" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                        ⚠️ Com avaria
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Serial Numbers Section */}
                {item.product_id && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className={cn("text-xs flex items-center gap-1", theme.textSecondary)}>
                        <Hash className="h-3 w-3" />
                        Números de Série (SN)
                      </Label>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn("h-6 text-[10px] px-2", theme.textSecondary)}
                          onClick={handleDownloadSNTemplate}
                          title="Baixar modelo de planilha"
                        >
                          <Download className="h-3 w-3 mr-1" />
                          Modelo
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn("h-6 text-[10px] px-2", theme.textSecondary)}
                          onClick={() => snFileInputRefs.current[index]?.click()}
                          title="Importar SNs via planilha"
                        >
                          <FileSpreadsheet className="h-3 w-3 mr-1" />
                          Importar
                        </Button>
                        <input
                          ref={(el) => { snFileInputRefs.current[index] = el; }}
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImportSNs(index, f);
                            e.target.value = "";
                          }}
                        />
                        {item.serial_numbers.length < item.quantidade_recebida && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={cn("h-6 text-[10px] px-2", theme.textSecondary)}
                            onClick={() => addAllSerialSlots(index)}
                          >
                            Adicionar todos ({item.quantidade_recebida - item.serial_numbers.length})
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn("h-6 px-1.5", theme.textSecondary)}
                          onClick={() => addSerialNumber(index)}
                          disabled={item.serial_numbers.length >= item.quantidade_recebida}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>

                    {item.serial_numbers.length > 0 && (
                      <div className="space-y-1.5">
                        {item.serial_numbers.map((sn, snIndex) => (
                          <div key={snIndex} className="flex items-center gap-1.5">
                            <span className={cn("text-[10px] w-5 text-right shrink-0", theme.textSecondary)}>
                              {snIndex + 1}.
                            </span>
                            <Input
                              value={sn}
                              onChange={(e) => updateSerialNumber(index, snIndex, e.target.value)}
                              placeholder={`SN ${snIndex + 1}`}
                              className={cn("text-sm h-7 flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-red-400 hover:text-red-300 shrink-0"
                              onClick={() => removeSerialNumber(index, snIndex)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    {item.serial_numbers.length === 0 && (
                      <p className={cn("text-[10px] italic", theme.textSecondary)}>
                        Opcional — clique em + para informar os SNs
                      </p>
                    )}
                  </div>
                )}

                {item.condicao === "com_avaria" && (
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1">
                      <Label className={cn("text-xs", theme.textSecondary)}>Descrição da Avaria *</Label>
                      <Textarea
                        value={item.avaria_descricao}
                        onChange={(e) => updateItem(index, { avaria_descricao: e.target.value })}
                        placeholder="Descreva o dano encontrado..."
                        className={cn("text-sm min-h-[60px]", theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className={cn("text-xs", theme.textSecondary)}>
                        <Camera className="h-3 w-3 inline mr-1" />
                        Fotos da Avaria *
                      </Label>
                      <div className="flex flex-wrap gap-2">
                        {item.avaria_fotos_preview.map((url, pi) => (
                          <div key={pi} className="relative w-16 h-16 rounded-lg overflow-hidden border border-white/10">
                            <img src={url} alt="" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => removePhoto(index, pi)}
                              className="absolute top-0 right-0 bg-black/60 rounded-bl p-0.5"
                            >
                              <X className="h-3 w-3 text-white" />
                            </button>
                          </div>
                        ))}
                        <label className={cn(
                          "w-16 h-16 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer transition-colors",
                          isDark ? "border-white/20 hover:border-white/40" : "border-slate-300 hover:border-slate-400"
                        )}>
                          <Camera className={cn("h-5 w-5", theme.textSecondary)} />
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => handlePhotoUpload(index, e.target.files)}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Auto-recorded info */}
          <div className={cn("text-xs p-2 rounded", isDark ? "bg-white/5" : "bg-slate-50", theme.textSecondary)}>
            Responsável pelo recebimento e data/hora serão registrados automaticamente pelo sistema.
          </div>

          <Button
            className={cn("w-full", theme.accentBg, "text-white hover:opacity-90")}
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || itemsReceiving.length === 0}
          >
            {saveMutation.isPending ? "Salvando..." : "Confirmar Recebimento"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PurchaseReceivingDialog;
