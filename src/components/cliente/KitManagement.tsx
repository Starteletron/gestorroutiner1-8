import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { extractTrustConfig, getTrustLevelDisplay } from "@/lib/trust-levels";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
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
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  Search,
  Copy,
  Package,
  Pencil,
  Trash2,
  Link2,
  Unlink,
  Box,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  X,
  ShoppingBag,
  DollarSign,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

// ======================== Types ========================

interface KitTemplate {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  price: number;
  price_bronze: number;
  price_prata: number;
  price_ouro: number;
  fixed_discount_percentage: number;
  active: boolean;
  company_id: string;
  image_url: string | null;
  product_kit_items?: KitItem[];
}

interface KitItem {
  id: string;
  kit_id: string;
  product_id: string;
  quantity: number;
  deduct_stock?: boolean;
  products?: { id: string; name: string; stock_quantity: number } | null;
}

interface KitInstance {
  id: string;
  kit_id: string;
  company_id: string;
  name: string | null;
  status: string;
  assembled_at: string;
  notes: string | null;
  product_kits?: { name: string; product_kit_items?: { id: string; product_id: string; quantity: number; deduct_stock?: boolean; products?: { id: string; name: string } | null }[] } | null;
}

// ======================== Sub-tabs ========================

type KitSubTab = "modelos" | "montados";

const KitManagement = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const companyId = selectedCompany?.id;

  const [subTab, setSubTab] = useState<KitSubTab>("modelos");

  return (
    <div className="space-y-4">
      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as KitSubTab)}>
        <TabsList className="bg-transparent h-auto p-0 gap-1">
          <TabsTrigger value="modelos" className={cn(
            "relative rounded-none py-2.5 px-3 data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
          )}>
            <Box className="h-4 w-4 mr-1" /> {t.kitModels}
            {subTab === "modelos" && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
          </TabsTrigger>
          <TabsTrigger value="montados" className={cn(
            "relative rounded-none py-2.5 px-3 data-[state=active]:shadow-none data-[state=active]:bg-transparent",
            isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-[#1e3a5f]"
          )}>
            <Package className="h-4 w-4 mr-1" /> {t.assembled}
            {subTab === "montados" && <span className={cn("absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="modelos">
          <KitTemplatesSection companyId={companyId} />
        </TabsContent>
        <TabsContent value="montados">
          <AssembledKitsSection companyId={companyId} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

// ======================== Kit Templates Section ========================

const KitTemplatesSection = ({ companyId }: { companyId?: string }) => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingKit, setEditingKit] = useState<KitTemplate | null>(null);
  const [deleteKit, setDeleteKit] = useState<KitTemplate | null>(null);
  const [expandedKit, setExpandedKit] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState(0);
  const [priceBronze, setPriceBronze] = useState(0);
  const [pricePrata, setPricePrata] = useState(0);
  const [priceOuro, setPriceOuro] = useState(0);
  const [fixedDiscount, setFixedDiscount] = useState(0);
  const [kitItems, setKitItems] = useState<{ product_id: string; quantity: number; deduct_stock?: boolean }[]>([]);
  const [mainImage, setMainImage] = useState<string | null>(null);
  const [extraImages, setExtraImages] = useState<{ image_url: string }[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);

  const { data: kits, isLoading } = useQuery({
    queryKey: ["product-kits", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("product_kits")
        .select("*, product_kit_items(*, products(id, name, stock_quantity))")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return data as KitTemplate[];
    },
    enabled: !!companyId,
  });

  const { data: products } = useQuery({
    queryKey: ["pdv-products-for-kits", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, stock_quantity")
        .eq("company_id", companyId)
        .eq("active", true)
        .eq("is_service", false)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!companyId) throw new Error(t.selectCompany);
      if (!name.trim()) throw new Error(t.nameRequired);
      if (kitItems.length === 0) throw new Error(t.addAtLeastOneItem);

      let kitId: string;

      if (editingKit) {
        const { error } = await supabase.from("product_kits").update({ name, description: description || null, sku: sku || null, price, price_bronze: priceBronze, price_prata: pricePrata, price_ouro: priceOuro, fixed_discount_percentage: fixedDiscount, image_url: mainImage } as any).eq("id", editingKit.id);
        if (error) throw error;
        kitId = editingKit.id;
        await supabase.from("product_kit_items").delete().eq("kit_id", editingKit.id);
        const { error: itemsError } = await supabase.from("product_kit_items").insert(
          kitItems.map((item) => ({ kit_id: editingKit.id, product_id: item.product_id, quantity: item.quantity, deduct_stock: item.deduct_stock !== false }))
        );
        if (itemsError) throw itemsError;
      } else {
        const { data: newKit, error } = await supabase.from("product_kits").insert({ company_id: companyId, name, description: description || null, sku: sku || null, price, price_bronze: priceBronze, price_prata: pricePrata, price_ouro: priceOuro, fixed_discount_percentage: fixedDiscount, image_url: mainImage } as any).select("id").single();
        if (error) throw error;
        kitId = newKit.id;
        const { error: itemsError } = await supabase.from("product_kit_items").insert(
          kitItems.map((item) => ({ kit_id: newKit.id, product_id: item.product_id, quantity: item.quantity, deduct_stock: item.deduct_stock !== false }))
        );
        if (itemsError) throw itemsError;
      }

      // Sync extra images
      await supabase.from("kit_images").delete().eq("kit_id", kitId);
      if (extraImages.length > 0) {
        await supabase.from("kit_images").insert(
          extraImages.map((img, i) => ({ kit_id: kitId, company_id: companyId, image_url: img.image_url, sort_order: i }))
        );
      }
    },
    onSuccess: () => {
      toast({ title: editingKit ? t.kitUpdated : t.kitCreated });
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["product-kits"] });
    },
    onError: (e) => toast({ title: t.kitCreated.replace("criado com sucesso!", ""), description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("product_kits").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t.kitDeleted });
      setDeleteKit(null);
      queryClient.invalidateQueries({ queryKey: ["product-kits"] });
    },
    onError: (e) => toast({ title: t.delete, description: e.message, variant: "destructive" }),
  });

  const resetForm = () => {
    setDialogOpen(false);
    setEditingKit(null);
    setName("");
    setDescription("");
    setSku("");
    setPrice(0);
    setPriceBronze(0);
    setPricePrata(0);
    setPriceOuro(0);
    setFixedDiscount(0);
    setKitItems([]);
    setMainImage(null);
    setExtraImages([]);
  };

  const openEdit = async (kit: KitTemplate) => {
    setEditingKit(kit);
    setName(kit.name);
    setDescription(kit.description || "");
    setSku(kit.sku || "");
    setPrice(kit.price);
    setPriceBronze(kit.price_bronze || 0);
    setPricePrata(kit.price_prata || 0);
    setPriceOuro(kit.price_ouro || 0);
    setFixedDiscount(Number(kit.fixed_discount_percentage) || 0);
    setMainImage(kit.image_url || null);
    setKitItems(kit.product_kit_items?.map((i) => ({ product_id: i.product_id, quantity: i.quantity, deduct_stock: (i as any).deduct_stock !== false })) || []);
    // Fetch extra images
    const { data: imgs } = await supabase.from("kit_images").select("image_url").eq("kit_id", kit.id).order("sort_order");
    setExtraImages(imgs || []);
    setDialogOpen(true);
  };

  const duplicateKit = (kit: KitTemplate) => {
    setEditingKit(null);
    setName(`${kit.name} (${t.copy})`);
    setDescription(kit.description || "");
    setSku(kit.sku ? `${kit.sku}-COPIA` : "");
    setPrice(kit.price);
    setPriceBronze(kit.price_bronze || 0);
    setPricePrata(kit.price_prata || 0);
    setPriceOuro(kit.price_ouro || 0);
    setFixedDiscount(Number(kit.fixed_discount_percentage) || 0);
    setMainImage(kit.image_url || null);
    setKitItems(kit.product_kit_items?.map((i) => ({ product_id: i.product_id, quantity: i.quantity, deduct_stock: (i as any).deduct_stock !== false })) || []);
    setExtraImages([]);
    setDialogOpen(true);
  };

  const handleImageUpload = async (file: File, isMain: boolean) => {
    if (!companyId) return;
    setUploadingImage(true);
    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${companyId}/kits/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(filePath);
      if (isMain) {
        setMainImage(urlData.publicUrl);
      } else {
        setExtraImages((prev) => [...prev, { image_url: urlData.publicUrl }]);
      }
    } catch (e: any) {
      toast({ title: "Erro ao enviar imagem", description: e.message, variant: "destructive" });
    } finally {
      setUploadingImage(false);
    }
  };

  const addItem = () => {
    setKitItems([...kitItems, { product_id: "", quantity: 1, deduct_stock: true }]);
  };

  const removeItem = (index: number) => {
    setKitItems(kitItems.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: "product_id" | "quantity" | "deduct_stock", value: string | number | boolean) => {
    const updated = [...kitItems];
    (updated[index] as any)[field] = value;
    setKitItems(updated);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>{t.kitModelsList}</h3>
        <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) resetForm(); else setDialogOpen(true); }}>
          <DialogTrigger asChild>
            <Button className={cn(theme.accentBg, "text-white hover:opacity-90")} size="sm">
              <Plus className="h-4 w-4 mr-1" /> {t.newKit}
            </Button>
          </DialogTrigger>
          <DialogContent className={cn("max-w-4xl p-0 gap-0", isDark && "bg-[#161b22] border-white/10")}>
            <DialogHeader className={cn("flex flex-row items-center justify-between gap-2 px-6 py-4 border-b", isDark ? "border-white/10" : "border-slate-200")}>
              <div>
                <DialogTitle className={theme.textPrimary}>{editingKit ? t.editKit : t.newKit}</DialogTitle>
                <p className={cn("text-xs mt-0.5", theme.textSecondary)}>Configure preços, fotos e produtos que compõem o kit.</p>
              </div>
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} size="sm" className={cn(theme.accentBg, "text-white shrink-0")}>
                {saveMutation.isPending ? t.saving : editingKit ? t.updateKit : t.createKit}
              </Button>
            </DialogHeader>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-0 max-h-[75vh] overflow-y-auto">
              {/* LEFT — Basic info + Pricing */}
              <div className={cn("lg:col-span-3 p-6 space-y-5 lg:border-r", isDark ? "lg:border-white/10" : "lg:border-slate-200")}>
                <section className="space-y-3">
                  <h4 className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Informações Básicas</h4>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2 space-y-1">
                      <Label className={cn("text-xs", theme.textSecondary)}>{t.name} *</Label>
                      <Input value={name} onChange={(e) => setName(e.target.value)} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                    <div className="space-y-1">
                      <Label className={cn("text-xs", theme.textSecondary)}>SKU</Label>
                      <Input value={sku} onChange={(e) => setSku(e.target.value)} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>{t.description}</Label>
                    <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                  </div>
                </section>

                <section className="space-y-3">
                  <h4 className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Preços</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className={cn("text-xs", theme.textSecondary)}>{t.kitPrice} (R$)</Label>
                      <Input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} className={cn(theme.inputBg, theme.border, theme.textPrimary)} placeholder="0.00" />
                    </div>
                    <div className="space-y-1">
                      <Label className={cn("text-xs flex items-center gap-1", theme.textSecondary)}>
                        Desconto Fixo (%)
                      </Label>
                      <Input type="number" min="0" max="100" step="0.1" value={fixedDiscount} onChange={(e) => setFixedDiscount(Number(e.target.value))} className={cn(theme.inputBg, theme.border, theme.textPrimary)} placeholder="Ex: 10" />
                    </div>
                  </div>
                  {fixedDiscount > 0 && price > 0 && (
                    <p className={cn("text-[11px]", theme.textSecondary)}>
                      Preço com desconto: <span className={cn("font-semibold", theme.textPrimary)}>R$ {(price * (1 - fixedDiscount / 100)).toFixed(2)}</span>
                    </p>
                  )}

                  <div className={cn(
                    "space-y-3 rounded-lg border p-3",
                    isDark ? "bg-[#111111]/50 border-white/10" : "bg-slate-50 border-slate-200"
                  )}>
                    <Label className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                      <DollarSign className="h-4 w-4" />
                      Preços por Nível de Cliente
                    </Label>
                    <p className={cn("text-xs", theme.textSecondary)}>
                      Defina preços diferenciados para cada nível de confiança do cliente.
                    </p>
                    <div className="grid grid-cols-3 gap-3">
                      {(["bronze", "prata", "ouro"] as const).map((key) => {
                        const lvl = getTrustLevelDisplay(key, extractTrustConfig(selectedCompany?.configuracoes));
                        const val = key === "bronze" ? priceBronze : key === "prata" ? pricePrata : priceOuro;
                        const setter = key === "bronze" ? setPriceBronze : key === "prata" ? setPricePrata : setPriceOuro;
                        return (
                          <div key={key} className="space-y-1.5">
                            <Label className={cn("text-xs flex items-center gap-1", isDark ? lvl.textDark : lvl.textLight)}>{lvl.emoji} {lvl.label}</Label>
                            <Input type="number" min="0" step="0.01" value={val} onChange={(e) => setter(Number(e.target.value))} className={cn(theme.inputBg, theme.border, theme.textPrimary)} placeholder="0.00" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                <section className="space-y-2">
                  <h4 className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>Fotos do Kit</h4>
                  <div className="grid grid-cols-5 gap-2">
                    <div className="relative">
                      {mainImage ? (
                        <div className="relative aspect-square rounded-lg overflow-hidden border border-slate-200">
                          <img src={mainImage} alt="Principal" className="w-full h-full object-cover" />
                          <button type="button" onClick={() => setMainImage(null)} className="absolute top-0.5 right-0.5 bg-red-500 text-white rounded-full p-0.5">
                            <X className="h-3 w-3" />
                          </button>
                          <span className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[9px] text-center py-0.5">Principal</span>
                        </div>
                      ) : (
                        <label className={cn("flex flex-col items-center justify-center aspect-square rounded-lg border-2 border-dashed cursor-pointer hover:opacity-80", isDark ? "border-white/20" : "border-slate-300")}>
                          <ImagePlus className={cn("h-5 w-5", theme.textSecondary)} />
                          <span className={cn("text-[9px] mt-1", theme.textSecondary)}>Principal</span>
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload(f, true); }} />
                        </label>
                      )}
                    </div>
                    {extraImages.map((img, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200">
                        <img src={img.image_url} alt={`Foto ${idx + 2}`} className="w-full h-full object-cover" />
                        <button type="button" onClick={() => setExtraImages((prev) => prev.filter((_, i) => i !== idx))} className="absolute top-0.5 right-0.5 bg-red-500 text-white rounded-full p-0.5">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {extraImages.length < 8 && (
                      <label className={cn("flex flex-col items-center justify-center aspect-square rounded-lg border-2 border-dashed cursor-pointer hover:opacity-80", isDark ? "border-white/20" : "border-slate-300")}>
                        <ImagePlus className={cn("h-5 w-5", theme.textSecondary)} />
                        <span className={cn("text-[9px] mt-1", theme.textSecondary)}>Mais fotos</span>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload(f, false); }} />
                      </label>
                    )}
                  </div>
                  {uploadingImage && <p className={cn("text-xs", theme.textSecondary)}>Enviando imagem...</p>}
                </section>
              </div>

              {/* RIGHT — Products in kit */}
              <div className="lg:col-span-2 p-6 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className={cn("text-xs font-semibold uppercase tracking-wide", theme.textSecondary)}>{t.kitProducts}</h4>
                    <p className={cn("text-[11px] mt-0.5", theme.textSecondary)}>{kitItems.length} item(s) configurado(s)</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={addItem} className={cn(isDark && "border-white/15 text-white hover:bg-[#1e3050]")}>
                    <Plus className="h-3 w-3 mr-1" /> {t.product}
                  </Button>
                </div>
                <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                  {kitItems.map((item, index) => (
                    <div key={index} className={cn("rounded-lg border p-2 space-y-2", isDark ? "border-white/10 bg-[#0d1520]" : "border-slate-200 bg-white")}>
                      <Select value={item.product_id} onValueChange={(v) => updateItem(index, "product_id", v)}>
                        <SelectTrigger className={cn("text-xs", theme.inputBg, theme.border, theme.textPrimary)}>
                          <SelectValue placeholder={t.selectProduct} />
                        </SelectTrigger>
                        <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                          {products?.map((p) => (
                            <SelectItem key={p.id} value={p.id} className={cn("text-xs", isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>
                              {p.name} (Est: {p.stock_quantity ?? 0})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex gap-2 items-end">
                        <div className="flex-1 space-y-0.5">
                          <Label className={cn("text-[10px]", theme.textSecondary)}>Quantidade</Label>
                          <Input type="number" min={1} value={item.quantity} onChange={(e) => updateItem(index, "quantity", Number(e.target.value))} className={cn("text-xs", theme.inputBg, theme.border, theme.textPrimary)} />
                        </div>
                        <label className={cn("flex items-center gap-1.5 text-[10px] pb-2 cursor-pointer", theme.textSecondary)} title="Se marcado, este produto é debitado do estoque na baixa do kit">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-primary"
                            checked={item.deduct_stock !== false}
                            onChange={(e) => updateItem(index, "deduct_stock", e.target.checked)}
                          />
                          Baixar estoque
                        </label>
                        <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(index)} className="text-red-500 hover:text-red-700 px-2">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {kitItems.length === 0 && (
                    <div className={cn("rounded-lg border-2 border-dashed text-center py-8", isDark ? "border-white/10" : "border-slate-200")}>
                      <Package className={cn("h-6 w-6 mx-auto mb-2", theme.textSecondary)} />
                      <p className={cn("text-xs", theme.textSecondary)}>{t.noProductAdded}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className={cn("text-sm", theme.textSecondary)}>{t.loading}</p>
      ) : !kits?.length ? (
        <Card className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
          <CardContent className="py-8 text-center">
            <Box className={cn("h-8 w-8 mx-auto mb-2", theme.textSecondary)} />
            <p className={cn("text-sm", theme.textSecondary)}>{t.noKitModels}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {kits.map((kit) => (
            <Card key={kit.id} className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 cursor-pointer flex-1" onClick={() => setExpandedKit(expandedKit === kit.id ? null : kit.id)}>
                    {expandedKit === kit.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    <div>
                      <p className={cn("text-sm font-medium", theme.textPrimary)}>{kit.name}</p>
                      <p className={cn("text-xs", theme.textSecondary)}>
                        {kit.product_kit_items?.length || 0} {t.products} · R$ {Number(kit.price).toFixed(2)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => duplicateKit(kit)} className={cn("px-2", isDark && "text-blue-400 hover:text-blue-300 hover:bg-blue-400/10")} title={t.copyModel}><Copy className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(kit)} className={cn("px-2", isDark && "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-400/10")}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteKit(kit)} className={cn("px-2", isDark ? "text-red-400 hover:text-red-300 hover:bg-red-400/10" : "text-red-500 hover:text-red-600")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
                {expandedKit === kit.id && kit.product_kit_items && (
                  <div className={cn("mt-2 pt-2 border-t text-xs space-y-1", isDark ? "border-white/10" : "border-slate-200")}>
                    {kit.product_kit_items.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span className={theme.textSecondary}>{item.products?.name || t.product}</span>
                        <span className={theme.textPrimary}>
                          x{item.quantity}{item.deduct_stock === false ? " · sem baixa" : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={!!deleteKit} onOpenChange={(o) => !o && setDeleteKit(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>{t.deleteKitConfirm}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteKitWarning}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/15 text-white")}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteKit && deleteMutation.mutate(deleteKit.id)} className="bg-red-600 hover:bg-red-700">{t.delete}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

// ======================== Assembled Kits Section ========================

const AssembledKitsSection = ({ companyId }: { companyId?: string }) => {
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [assembleDialogOpen, setAssembleDialogOpen] = useState(false);
  const [expandedInstance, setExpandedInstance] = useState<string | null>(null);
  const [disassembleId, setDisassembleId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("KitManagement:searchTerm", "");
  const [editingInstance, setEditingInstance] = useState<KitInstance | null>(null);
  const [editName, setEditName] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [batchSelectedIds, setBatchSelectedIds] = useState<Set<string>>(new Set());
  const [batchDisassembleOpen, setBatchDisassembleOpen] = useState(false);

  // Assemble form
  const [selectedKitId, setSelectedKitId] = useState("");
  const [instanceName, setInstanceName] = useState("");
  const [instanceNotes, setInstanceNotes] = useState("");
  const [productSNs, setProductSNs] = useState<Record<string, string[]>>({});

  const { data: kitTemplates } = useQuery({
    queryKey: ["product-kits", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase.from("product_kits").select("*, product_kit_items(*, products(id, name, stock_quantity))").eq("company_id", companyId).eq("active", true).order("name");
      if (error) throw error;
      return data as KitTemplate[];
    },
    enabled: !!companyId,
  });

  const selectedKit = kitTemplates?.find((k) => k.id === selectedKitId);

  const { data: availableSerials } = useQuery({
    queryKey: ["available-serials-for-kits", companyId, selectedKitId],
    queryFn: async () => {
      if (!companyId || !selectedKit?.product_kit_items) return [];
      const productIds = selectedKit.product_kit_items
        .filter((i) => i.deduct_stock !== false)
        .map((i) => i.product_id);
      if (productIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, product_id, status")
        .eq("company_id", companyId)
        .eq("status", "disponivel")
        .in("product_id", productIds)
        .order("serial_number");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId && !!selectedKit?.product_kit_items?.length,
  });

  // Fetch unresolved damages to exclude from effective stock for non-SN products
  const { data: unresolvedDamages } = useQuery({
    queryKey: ["kit-unresolved-damages", companyId, selectedKitId],
    queryFn: async () => {
      if (!companyId || !selectedKit?.product_kit_items) return [];
      const productIds = selectedKit.product_kit_items
        .filter((i) => i.deduct_stock !== false)
        .map((i) => i.product_id);
      if (productIds.length === 0) return [];
      const { data, error } = await supabase
        .from("product_damages")
        .select("product_id, quantity")
        .eq("company_id", companyId)
        .neq("status", "resolvido")
        .in("product_id", productIds);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && !!selectedKit?.product_kit_items?.length,
  });

  const { data: instances, isLoading } = useQuery({
    queryKey: ["kit-instances", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("kit_instances")
        .select("*, product_kits(name, product_kit_items(*, products(id, name))), kit_instance_serials(product_id, product_serial_numbers(serial_number))")
        .eq("company_id", companyId)
        .neq("status", "desmontado")
        .order("assembled_at", { ascending: false });
      if (error) throw error;
      return data as KitInstance[];
    },
    enabled: !!companyId,
  });

  const assembleMutation = useMutation({
    mutationFn: async () => {
      if (!companyId || !selectedKitId || !selectedKit) throw new Error(t.selectProduct);

      const { data: instance, error: instanceError } = await supabase
        .from("kit_instances")
        .insert({
          kit_id: selectedKitId,
          company_id: companyId,
          name: instanceName || null,
          notes: instanceNotes || null,
          assembled_by: user?.id,
        })
        .select("id")
        .single();
      if (instanceError) throw instanceError;

      for (const item of selectedKit.product_kit_items || []) {
        if (item.deduct_stock === false) continue;
        const { error: stockError } = await supabase.from("stock_movements").insert({
          company_id: companyId,
          product_id: item.product_id,
          type: "saida",
          quantity: -item.quantity,
          notes: `${t.kitAssemblyNote}: ${selectedKit.name}`,
          created_by: user?.id,
        });
        if (stockError) console.error("Stock movement error:", stockError);

        const selectedSNs = productSNs[item.product_id] || [];
        for (const snId of selectedSNs) {
          if (!snId) continue;
          await supabase
            .from("product_serial_numbers")
            .update({ status: "em_kit" })
            .eq("id", snId);
          await supabase.from("kit_instance_serials").insert({
            kit_instance_id: instance.id,
            product_id: item.product_id,
            serial_number_id: snId,
          });
        }
      }
    },
    onSuccess: () => {
      toast({ title: t.kitAssembled });
      resetAssembleForm();
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["available-serials-for-kits"] });
      queryClient.invalidateQueries({ queryKey: ["product-kits"] });
    },
    onError: (e) => toast({ title: t.assembleKit, description: e.message, variant: "destructive" }),
  });

  const disassembleMutation = useMutation({
    mutationFn: async (instanceId: string) => {
      if (!companyId) throw new Error(t.selectCompany);

      const instance = instances?.find((i) => i.id === instanceId);
      const kitItems = (instance?.product_kits as any)?.product_kit_items || [];

      for (const item of kitItems) {
        if (item.deduct_stock === false) continue;
        await supabase.from("stock_movements").insert({
          company_id: companyId,
          product_id: item.product_id,
          type: "entrada",
          quantity: item.quantity,
          notes: `${t.kitDisassemblyNote}: ${instance?.product_kits?.name || "Kit"}`,
          created_by: user?.id,
        });
      }

      // Update serial numbers linked to this kit instance back to 'disponivel'
      const { data: kitSerials } = await supabase
        .from("kit_instance_serials")
        .select("serial_number_id")
        .eq("kit_instance_id", instanceId);

      if (kitSerials && kitSerials.length > 0) {
        const serialIds = kitSerials.map((s: any) => s.serial_number_id);
        await supabase
          .from("product_serial_numbers")
          .update({ status: "disponivel", updated_at: new Date().toISOString() })
          .in("id", serialIds);
      }

      const { error: updateError } = await supabase.from("kit_instances").update({ status: "desmontado", disassembled_at: new Date().toISOString() }).eq("id", instanceId);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      toast({ title: t.kitDisassembled2 });
      setDisassembleId(null);
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["product-kits"] });
    },
    onError: (e) => toast({ title: t.disassemble, description: e.message, variant: "destructive" }),
  });

  const batchDisassembleMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!companyId) throw new Error("Sem empresa");
      for (const instanceId of ids) {
        const instance = instances?.find((i) => i.id === instanceId);
        if (!instance || instance.status !== "montado") continue;
        const kitItems = (instance.product_kits as any)?.product_kit_items || [];
        for (const item of kitItems) {
          if (item.deduct_stock === false) continue;
          await supabase.from("stock_movements").insert({
            company_id: companyId,
            product_id: item.product_id,
            type: "entrada",
            quantity: item.quantity,
            notes: `${t.kitDisassemblyNote}: ${instance.product_kits?.name || "Kit"}`,
            created_by: user?.id,
          });
        }
        const { data: kitSerials } = await supabase
          .from("kit_instance_serials")
          .select("serial_number_id")
          .eq("kit_instance_id", instanceId);
        if (kitSerials && kitSerials.length > 0) {
          const serialIds = kitSerials.map((s: any) => s.serial_number_id);
          await supabase
            .from("product_serial_numbers")
            .update({ status: "disponivel", updated_at: new Date().toISOString() })
            .in("id", serialIds);
        }
        await supabase.from("kit_instances").update({ status: "desmontado", disassembled_at: new Date().toISOString() }).eq("id", instanceId);
      }
    },
    onSuccess: () => {
      toast({ title: `${batchSelectedIds.size} kit(s) desmontado(s) com sucesso!` });
      setBatchSelectedIds(new Set());
      setBatchDisassembleOpen(false);
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      queryClient.invalidateQueries({ queryKey: ["product-kits"] });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const updateInstanceMutation = useMutation({
    mutationFn: async () => {
      if (!editingInstance) throw new Error("Nenhuma instância selecionada");
      const { error } = await supabase
        .from("kit_instances")
        .update({ name: editName || null, notes: editNotes || null })
        .eq("id", editingInstance.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Sucesso", description: "Kit atualizado com sucesso" });
      setEditingInstance(null);
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const openEditInstance = (inst: KitInstance) => {
    setEditingInstance(inst);
    setEditName(inst.name || "");
    setEditNotes(inst.notes || "");
  };

  const resetAssembleForm = () => {
    setAssembleDialogOpen(false);
    setSelectedKitId("");
    setInstanceName("");
    setInstanceNotes("");
    setProductSNs({});
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "montado": return isDark ? "bg-green-900/30 text-green-400" : "bg-green-100 text-green-800";
      case "desmontado": return isDark ? "bg-gray-700 text-gray-300" : "bg-gray-100 text-gray-600";
      case "vendido": return isDark ? "bg-blue-900/30 text-blue-400" : "bg-blue-100 text-blue-800";
      default: return "";
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "montado": return t.statusAssembled;
      case "desmontado": return t.statusDisassembled;
      case "vendido": return t.statusSold;
      default: return status;
    }
  };

  const mountedInstances = instances?.filter((i) => i.status === "montado") || [];
  
  // Group mounted instances by kit model
  const groupedInstances = useMemo(() => {
    const groups: Record<string, { kitName: string; instances: KitInstance[]; kitId: string }> = {};
    
    mountedInstances.forEach(inst => {
      const kitId = inst.kit_id;
      const kitName = inst.product_kits?.name || "Kit";
      if (!groups[kitId]) {
        groups[kitId] = { kitName, instances: [], kitId };
      }
      groups[kitId].instances.push(inst);
    });
    
    return Object.values(groups).sort((a, b) => a.kitName.localeCompare(b.kitName));
  }, [mountedInstances]);

  const filteredGroups = searchTerm.trim()
    ? groupedInstances.filter((group) => {
        const term = searchTerm.toLowerCase();
        return group.kitName.toLowerCase().includes(term) || 
               group.instances.some(inst => 
                 (inst.name || "").toLowerCase().includes(term) ||
                 ((inst as any).kit_instance_serials || []).some((s: any) =>
                   s.product_serial_numbers?.serial_number?.toLowerCase().includes(term)
                 )
               );
      })
    : groupedInstances;

  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const toggleBatchSelect = (id: string) => {
    setBatchSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleSelectAll = () => {
    if (batchSelectedIds.size === mountedInstances.length) {
      setBatchSelectedIds(new Set());
    } else {
      setBatchSelectedIds(new Set(mountedInstances.map((i) => i.id)));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>{t.assembledKits}</h3>
        <div className="flex flex-wrap gap-2">
          {batchSelectedIds.size > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBatchDisassembleOpen(true)}
              className="text-orange-500 border-orange-500/30 hover:bg-orange-500/10"
            >
              <Unlink className="h-3.5 w-3.5 mr-1" />
              Desmontar {batchSelectedIds.size} kit(s)
            </Button>
          )}
          {mountedInstances.length > 0 && (
            <Button variant="ghost" size="sm" onClick={toggleSelectAll} className={cn("text-xs h-8", theme.textSecondary)}>
              {batchSelectedIds.size === mountedInstances.length ? "Desmarcar todos" : "Selecionar todos"}
            </Button>
          )}
          <div className="relative">
            <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
            <Input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder={t.filterByNameOrSN} className={cn("pl-8 w-52 text-xs h-8", theme.inputBg, theme.border, theme.textPrimary)} />
          </div>
          <Dialog open={assembleDialogOpen} onOpenChange={(o) => { if (!o) resetAssembleForm(); else setAssembleDialogOpen(true); }}>
            <DialogTrigger asChild>
              <Button className={cn(theme.accentBg, "text-white hover:opacity-90")} size="sm">
                <Link2 className="h-4 w-4 mr-1" /> {t.assembleKit}
              </Button>
            </DialogTrigger>
            <DialogContent className={cn("max-w-lg max-h-[85vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
              <DialogHeader>
                <DialogTitle className={theme.textPrimary}>{t.assembleKit}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>{t.kitModel} *</Label>
                  <Select value={selectedKitId} onValueChange={setSelectedKitId}>
                    <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue placeholder={t.selectModel} />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                      {kitTemplates?.map((k) => (
                        <SelectItem key={k.id} value={k.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{k.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>{t.name} ({t.optional})</Label>
                  <Input value={instanceName} onChange={(e) => setInstanceName(e.target.value)} placeholder="Ex: Kit Drone #001" className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>

                {selectedKit && selectedKit.product_kit_items && (() => {
                  const getEffectiveStock = (item: KitItem) => {
                    const serialCount = availableSerials?.filter((s) => s.product_id === item.product_id).length ?? 0;
                    const dbStock = item.products?.stock_quantity ?? 0;
                    const damagedQty = (unresolvedDamages || [])
                      .filter((d: any) => d.product_id === item.product_id)
                      .reduce((sum: number, d: any) => sum + (d.quantity || 1), 0);
                    const base = serialCount > 0 ? serialCount : dbStock;
                    return Math.max(0, base - (serialCount > 0 ? 0 : damagedQty));
                  };
                  const insufficientItems = selectedKit.product_kit_items.filter(
                    (item) => item.deduct_stock !== false && getEffectiveStock(item) < item.quantity
                  );
                  const canAssemble = insufficientItems.length === 0;

                  return (
                    <>
                      {!canAssemble && (
                        <div className={cn("rounded-lg border p-3 space-y-1", isDark ? "border-red-500/30 bg-red-900/20" : "border-red-200 bg-red-50")}>
                          <p className={cn("text-xs font-semibold", isDark ? "text-red-400" : "text-red-700")}>
                            ⚠️ Não é possível montar este kit — produtos insuficientes:
                          </p>
                          {insufficientItems.map((item) => (
                            <p key={item.id} className={cn("text-xs", isDark ? "text-red-300" : "text-red-600")}>
                              • {item.products?.name}: precisa de {item.quantity}, disponível {getEffectiveStock(item)}
                            </p>
                          ))}
                        </div>
                      )}
                      <div className={cn("rounded-lg border p-3 space-y-3", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50")}>
                        <p className={cn("text-xs font-medium", theme.textPrimary)}>{t.kitProductsList}</p>
                        {selectedKit.product_kit_items.map((item) => {
                          const shouldDeduct = item.deduct_stock !== false;
                          const productSerials = availableSerials?.filter((s) => s.product_id === item.product_id) || [];
                          const selectedForThis = productSNs[item.product_id] || [];
                          const allSelectedSNIds = Object.values(productSNs).flat();
                          const effectiveStock = getEffectiveStock(item);
                          const hasEnough = !shouldDeduct || effectiveStock >= item.quantity;

                          return (
                            <div key={item.id} className="space-y-1.5">
                              <div className="flex justify-between text-xs">
                                <span className={cn(theme.textSecondary, !hasEnough && (isDark ? "text-red-400" : "text-red-600"))}>{item.products?.name}</span>
                                <span className={cn(theme.textPrimary, !hasEnough && (isDark ? "text-red-400 font-semibold" : "text-red-600 font-semibold"))}>
                                  x{item.quantity} {shouldDeduct ? `(Est: ${effectiveStock})` : "(sem baixa)"}
                                </span>
                              </div>
                              {shouldDeduct && Array.from({ length: item.quantity }).map((_, idx) => (
                                <Select
                                  key={`${item.product_id}-${idx}`}
                                  value={selectedForThis[idx] || "none"}
                                  onValueChange={(v) => {
                                    setProductSNs((prev) => {
                                      const arr = [...(prev[item.product_id] || [])];
                                      while (arr.length <= idx) arr.push("");
                                      arr[idx] = v === "none" ? "" : v;
                                      return { ...prev, [item.product_id]: arr };
                                    });
                                  }}
                                >
                                  <SelectTrigger className={cn("text-xs h-7", theme.inputBg, theme.border, theme.textPrimary)}>
                                    <SelectValue placeholder={`SN ${idx + 1} (${t.optional})`} />
                                  </SelectTrigger>
                                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                                    <SelectItem value="none" className={cn("text-xs", isDark && "text-white/50 focus:bg-[#1e3a5f] focus:text-white")}>
                                      {t.none}
                                    </SelectItem>
                                    {productSerials.map((sn) => {
                                      const isUsedElsewhere = allSelectedSNIds.includes(sn.id) && selectedForThis[idx] !== sn.id;
                                      return (
                                        <SelectItem
                                          key={sn.id}
                                          value={sn.id}
                                          disabled={isUsedElsewhere}
                                          className={cn("text-xs", isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}
                                        >
                                          {sn.serial_number}
                                        </SelectItem>
                                      );
                                    })}
                                  </SelectContent>
                                </Select>
                              ))}
                              {shouldDeduct && productSerials.length === 0 && (
                                <p className={cn("text-xs italic", theme.textSecondary)}>{t.noSNAvailable}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>{t.notes}</Label>
                  <Textarea value={instanceNotes} onChange={(e) => setInstanceNotes(e.target.value)} rows={2} className={cn(theme.inputBg, theme.border, theme.textPrimary)} />
                </div>

                <Button
                  onClick={() => assembleMutation.mutate()}
                  disabled={
                    assembleMutation.isPending ||
                    !selectedKitId ||
                    (selectedKit?.product_kit_items?.some((item) => {
                      if (item.deduct_stock === false) return false;
                      const serialCount = availableSerials?.filter((s) => s.product_id === item.product_id).length ?? 0;
                      const dbStock = item.products?.stock_quantity ?? 0;
                      const damagedQty = (unresolvedDamages || [])
                        .filter((d: any) => d.product_id === item.product_id)
                        .reduce((sum: number, d: any) => sum + (d.quantity || 1), 0);
                      const effectiveStock = serialCount > 0 ? serialCount : Math.max(0, dbStock - damagedQty);
                      return effectiveStock < item.quantity;
                    }) ?? false)
                  }
                  className={cn("w-full", theme.accentBg, "text-white")}
                >
                  {assembleMutation.isPending ? t.assembling : t.assembleKit}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <p className={cn("text-sm", theme.textSecondary)}>{t.loading}</p>
      ) : !filteredGroups?.length ? (
        <Card className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
          <CardContent className="py-8 text-center">
            <Package className={cn("h-8 w-8 mx-auto mb-2", theme.textSecondary)} />
            <p className={cn("text-sm", theme.textSecondary)}>{searchTerm ? t.noKitFound : t.noKitAssembled}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => (
            <div key={group.kitId} className="space-y-2">
              <div 
                className={cn(
                  "flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all",
                  isDark 
                    ? "bg-slate-800/50 hover:bg-slate-700/80 border border-slate-700/50" 
                    : "bg-white hover:bg-slate-50 border border-slate-200 shadow-sm"
                )}
                onClick={() => setExpandedGroup(expandedGroup === group.kitId ? null : group.kitId)}
              >
                <div className="flex items-center gap-2">
                  {expandedGroup === group.kitId ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  <span className={cn("font-bold text-sm", isDark ? "text-slate-100" : "text-slate-900")}>
                    {group.kitName} <Badge variant="secondary" className={cn("ml-2 font-medium", isDark ? "bg-slate-700 text-slate-200" : "bg-slate-100 text-slate-700")}>{group.instances.length} unidades</Badge>
                  </span>
                </div>
                <div className="flex -space-x-2">
                   {group.instances.slice(0, 3).map((_, i) => (
                     <div key={i} className={cn("w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white", isDark ? "border-slate-800 bg-slate-700" : "border-white bg-slate-200")}>
                       <Package className="h-3 w-3 text-slate-500" />
                     </div>
                   ))}
                   {group.instances.length > 3 && (
                     <div className={cn("w-6 h-6 rounded-full border-2 flex items-center justify-center text-[10px] font-bold", isDark ? "border-slate-800 bg-slate-600 text-white" : "border-white bg-slate-300 text-slate-700")}>
                       +{group.instances.length - 3}
                     </div>
                   )}
                </div>
              </div>

              {expandedGroup === group.kitId && (
                <div className="pl-4 space-y-2 border-l-2 ml-4 border-slate-300 dark:border-slate-700">
                  {group.instances.map((inst) => {
                    const kitItems = (inst.product_kits as any)?.product_kit_items || [];
                    return (
                      <Card key={inst.id} className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
                        <CardContent className="p-3">
                          <div className="flex items-center justify-between">
                            <Checkbox
                              checked={batchSelectedIds.has(inst.id)}
                              onCheckedChange={() => toggleBatchSelect(inst.id)}
                              className={cn("mr-2 shrink-0", isDark && "border-white/30 data-[state=checked]:bg-orange-500 data-[state=checked]:border-orange-500")}
                            />
                            <div className="flex items-center gap-2 cursor-pointer flex-1" onClick={() => setExpandedInstance(expandedInstance === inst.id ? null : inst.id)}>
                              {expandedInstance === inst.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              <div>
                                <p className={cn("text-sm font-medium", theme.textPrimary)}>
                                  {inst.name || inst.product_kits?.name || "Kit"}
                                </p>
                                <p className={cn("text-xs", theme.textSecondary)}>
                                  {format(new Date(inst.assembled_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} · {kitItems.length} {t.products}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className={cn("text-[10px]", statusColor(inst.status))}>
                                {statusLabel(inst.status)}
                              </Badge>
                              <Button variant="ghost" size="sm" onClick={() => openEditInstance(inst)} className="px-2" title={t.edit}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => {
                                setSelectedKitId(inst.kit_id);
                                setInstanceName(inst.name ? `${inst.name} (${t.copy})` : "");
                                setInstanceNotes(inst.notes || "");
                                setProductSNs({});
                                setAssembleDialogOpen(true);
                              }} className="px-2" title={t.copyModel}>
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setDisassembleId(inst.id)} className="px-2 text-orange-500" title={t.disassemble}>
                                <Unlink className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          {expandedInstance === inst.id && kitItems.length > 0 && (
                            <div className={cn("mt-2 pt-2 border-t text-xs space-y-1", isDark ? "border-white/10" : "border-slate-200")}>
                              {kitItems.map((item: any) => {
                                const serials = ((inst as any).kit_instance_serials || []) as any[];
                                const itemSN = serials.find((s: any) => s.product_id === item.product_id);
                                const snText = itemSN?.product_serial_numbers?.serial_number;
                                return (
                                  <div key={item.id} className="flex justify-between">
                                    <span className={theme.textSecondary}>
                                      {item.products?.name || t.product}
                                      {snText && <span className={cn("ml-1 font-medium", theme.textPrimary)}>(SN: {snText})</span>}
                                    </span>
                                    <span className={theme.textPrimary}>x{item.quantity}</span>
                                  </div>
                                );
                              })}
                              {inst.notes && <p className={cn("mt-1 italic", theme.textSecondary)}>{t.obs}: {inst.notes}</p>}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}


      <Dialog open={!!editingInstance} onOpenChange={(o) => !o && setEditingInstance(null)}>
        <DialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>{t.edit} Kit</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className={theme.textSecondary}>Nome</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} className={cn(isDark && "bg-[#0d1b2a] border-white/15 text-white")} placeholder="Nome do kit montado" />
            </div>
            <div>
              <Label className={theme.textSecondary}>{t.obs}</Label>
              <Textarea value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className={cn(isDark && "bg-[#0d1b2a] border-white/15 text-white")} placeholder="Observações" rows={3} />
            </div>
            <Button onClick={() => updateInstanceMutation.mutate()} disabled={updateInstanceMutation.isPending} className={cn("w-full", theme.accentBg, "text-white")}>
              {updateInstanceMutation.isPending ? t.saving : t.save}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!disassembleId} onOpenChange={(o) => !o && setDisassembleId(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>{t.disassembleKit2}</AlertDialogTitle>
            <AlertDialogDescription>{t.disassembleWarning}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/15 text-white")}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => disassembleId && disassembleMutation.mutate(disassembleId)} className="bg-orange-600 hover:bg-orange-700">{t.disassembleAction}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={batchDisassembleOpen} onOpenChange={setBatchDisassembleOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Desmontar {batchSelectedIds.size} kit(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os {batchSelectedIds.size} kits selecionados serão desmontados e os produtos voltarão ao estoque individual. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "border-white/15 text-white")}>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => batchDisassembleMutation.mutate(Array.from(batchSelectedIds))}
              className="bg-orange-600 hover:bg-orange-700"
              disabled={batchDisassembleMutation.isPending}
            >
              {batchDisassembleMutation.isPending ? "Desmontando..." : `Desmontar ${batchSelectedIds.size} kit(s)`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default KitManagement;
