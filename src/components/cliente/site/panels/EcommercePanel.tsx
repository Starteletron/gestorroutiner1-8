import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import StoreAccessManager from "@/components/cliente/StoreAccessManager";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { extractTrustConfig } from "@/lib/trust-levels";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Globe, Save, Loader2, ExternalLink, Store, Palette, Phone, Clock,
  Image as ImageIcon, Eye, Plus, X, Upload, Mail, Users, Package, Star, GitBranch,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

interface StoreConfig {
  id: string;
  company_id: string;
  slug: string;
  ativo: boolean;
  nome_loja: string;
  descricao: string;
  logo_url: string | null;
  banner_url: string | null;
  banner_images: string[] | null;
  cor_primaria: string;
  cor_secundaria: string;
  whatsapp: string | null;
  telefone: string | null;
  instagram: string | null;
  facebook: string | null;
  horario_funcionamento: string | null;
  categorias_visiveis: string[] | null;
}

const TABS = [
  { id: "geral", label: "Geral", icon: Globe, desc: "Status e URL da loja" },
  { id: "identidade", label: "Identidade", icon: Store, desc: "Nome, logo e descrição" },
  { id: "sobre", label: "Sobre Nós", icon: Users, desc: "Equipe e localização" },
  { id: "produtos", label: "Produtos", icon: Package, desc: "Visibilidade e destaques" },
  { id: "banners", label: "Banners", icon: ImageIcon, desc: "Carrossel de imagens" },
  { id: "aparencia", label: "Aparência", icon: Palette, desc: "Cores e exibição" },
  { id: "contato", label: "Contato", icon: Phone, desc: "Redes e horários" },
  { id: "filiais", label: "Filiais", icon: GitBranch, desc: "Produtos de filiais" },
  { id: "acesso", label: "Acesso", icon: Users, desc: "Gestão de acessos" },
] as const;

type TabId = typeof TABS[number]["id"];

const EcommercePanel = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("geral");

  // Form state
  const [slug, setSlug] = useState("");
  const [ativo, setAtivo] = useState(false);
  const [nomeLoja, setNomeLoja] = useState("");
  const [descricao, setDescricao] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerImages, setBannerImages] = useState<string[]>([]);
  const [corPrimaria, setCorPrimaria] = useState("#0ea5e9");
  const [corSecundaria, setCorSecundaria] = useState("#0f172a");
  const [whatsapp, setWhatsapp] = useState("");
  const [telefone, setTelefone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [facebook, setFacebook] = useState("");
  const [horario, setHorario] = useState("");
  const [sobreNos, setSobreNos] = useState("");
  const [emailPedidos, setEmailPedidos] = useState("");
  const [produtosDestaqueIds, setProdutosDestaqueIds] = useState<string[]>([]);
  const [produtosVisiveisIds, setProdutosVisiveisIds] = useState<string[] | null>(null);
  const [filiaisVisiveisIds, setFiliaisVisiveisIds] = useState<string[]>([]);
  const [produtosVisiveisSearch, setProdutosVisiveisSearch] = usePersistentFilter("EcommercePanel:produtosVisiveisSearch", "");
  const [kitsDestaqueIds, setKitsDestaqueIds] = useState<string[]>([]);
  const [kitsVisiveisIds, setKitsVisiveisIds] = useState<string[] | null>(null);
  const [kitsVisiveisSearch, setKitsVisiveisSearch] = usePersistentFilter("EcommercePanel:kitsVisiveisSearch", "");
  const [newBannerUrl, setNewBannerUrl] = useState("");
  const [equipe, setEquipe] = useState<{ nome: string; cargo: string; foto_url: string }[]>([]);
  const [ceos, setCeos] = useState<{ nome: string; cargo: string; foto_url: string; descricao: string }[]>([]);
  const [localizacao, setLocalizacao] = useState<{ endereco: string; cidade: string; uf: string; cep: string; mapa_url: string; foto_url: string }>({ endereco: "", cidade: "", uf: "", cep: "", mapa_url: "", foto_url: "" });
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [videoDestaqueUrl, setVideoDestaqueUrl] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [instagramAccessToken, setInstagramAccessToken] = useState("");
  const [instagramUserId, setInstagramUserId] = useState("");
  const [displayOptions, setDisplayOptions] = useState({
    mostrar_preco: true,
    mostrar_preco_apenas_logado: false,
    mostrar_descricao: true,
    mostrar_estoque: true,
    mostrar_sku: false,
    mostrar_parcelas: true,
    mostrar_botao_comprar: true,
    mostrar_badge_esgotado: true,
    mostrar_aba_kits: true,
    mostrar_filiais_no_site: false,
  });

  const companyId = selectedCompany?.id;

  const { data: storeConfig, isLoading } = useQuery({
    queryKey: ["store-config", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_store_config")
        .select("*")
        .eq("company_id", companyId!)
        .maybeSingle();
      if (error) throw error;
      return data as StoreConfig | null;
    },
    enabled: !!companyId,
  });

  const { data: instagramCreds } = useQuery({
    queryKey: ["store-ig-creds", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_store_instagram_credentials")
        .select("instagram_access_token, instagram_user_id")
        .eq("company_id", companyId!)
        .maybeSingle();
      if (error) throw error;
      return (data as { instagram_access_token: string | null; instagram_user_id: string | null } | null);
    },
    enabled: !!companyId,
  });

  const { data: companyBranches = [] } = useQuery({
    queryKey: ["site-company-branches", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data: branchesData, error } = await supabase
        .rpc("get_company_branches", { p_company_id: companyId });

      if (error) {
        console.error("ClienteSite: Error fetching branches via RPC:", error);
        const { data: allCompanies } = await supabase
          .from("companies")
          .select("id, nome_fantasia, razao_social, matriz_id");
        
        const currentCompany = allCompanies?.find(c => c.id === companyId);
        if (!currentCompany) return [];
        const rootMatrizId = currentCompany.matriz_id || currentCompany.id;

        return (allCompanies || [])
          .filter(c => c.id !== companyId && (c.id === rootMatrizId || c.matriz_id === rootMatrizId || c.matriz_id === companyId))
          .map(c => ({ id: c.id, name: c.nome_fantasia || c.razao_social || "Sem nome" }));
      }

      return (branchesData || [])
        .filter((c: any) => c.id !== companyId)
        .map((c: any) => ({
          id: c.id,
          name: c.nome_fantasia || c.razao_social || "Sem nome"
        }));
    },
    enabled: !!companyId,
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ["store-products-list", companyId, companyBranches],
    queryFn: async () => {
      if (!companyId) return [];
      
      const companyIds = [companyId, ...companyBranches.map(b => b.id)];
      
      const pageSize = 1000;
      let from = 0;
      let allData: any[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("products")
          .select("id, name, image_url, price, company_id")
          .in("company_id", companyIds)
          .eq("active", true)
          .order("name")
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allData = allData.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return allData;
    },
    enabled: !!companyId,
  });

  const { data: allKits = [] } = useQuery({
    queryKey: ["store-kits-list", companyId, companyBranches],
    queryFn: async () => {
      if (!companyId) return [];
      const companyIds = [companyId, ...companyBranches.map(b => b.id)];
      const { data, error } = await supabase
        .from("product_kits")
        .select("id, name, image_url, price, company_id")
        .in("company_id", companyIds)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  useEffect(() => {
    if (storeConfig) {
      setSlug(storeConfig.slug);
      setAtivo(storeConfig.ativo);
      setNomeLoja(storeConfig.nome_loja);
      setDescricao(storeConfig.descricao || "");
      setLogoUrl(storeConfig.logo_url || "");
      setBannerUrl(storeConfig.banner_url || "");
      setBannerImages((storeConfig as any).banner_images || []);
      setVideoDestaqueUrl((storeConfig as any).video_destaque_url || "");
      if ((storeConfig as any).product_display_options) {
        setDisplayOptions((prev) => ({ ...prev, ...(storeConfig as any).product_display_options }));
      }
      setCorPrimaria(storeConfig.cor_primaria);
      setCorSecundaria(storeConfig.cor_secundaria);
      setWhatsapp(storeConfig.whatsapp || "");
      setTelefone(storeConfig.telefone || "");
      setInstagram(storeConfig.instagram || "");
      setFacebook(storeConfig.facebook || "");
      setHorario(storeConfig.horario_funcionamento || "");
      setSobreNos((storeConfig as any).sobre_nos || "");
      setEmailPedidos((storeConfig as any).email_pedidos || "");
      setProdutosDestaqueIds((storeConfig as any).produtos_destaque_ids || []);
      setProdutosVisiveisIds((storeConfig as any).produtos_visiveis_ids || null);
      setFiliaisVisiveisIds((storeConfig as any).filiais_visiveis_ids || []);
      setKitsDestaqueIds((storeConfig as any).kits_destaque_ids || []);
      setKitsVisiveisIds((storeConfig as any).kits_visiveis_ids || null);
      setEquipe((storeConfig as any).sobre_nos_equipe || []);
      setCeos((storeConfig as any).sobre_nos_ceos || []);
      setLocalizacao((storeConfig as any).sobre_nos_localizacao || { endereco: "", cidade: "", uf: "", cep: "", mapa_url: "", foto_url: "" });
    } else if (selectedCompany && !isLoading) {
      const defaultSlug = (selectedCompany.nome_fantasia || selectedCompany.razao_social)
        .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      setSlug(defaultSlug);
      setNomeLoja(selectedCompany.nome_fantasia || selectedCompany.razao_social);
    }
  }, [storeConfig, selectedCompany, isLoading]);

  useEffect(() => {
    if (instagramCreds) {
      setInstagramAccessToken(instagramCreds.instagram_access_token || "");
      setInstagramUserId(instagramCreds.instagram_user_id || "");
    }
  }, [instagramCreds]);

  const handleBannerImageUpload = async (file: File) => {
    if (!companyId) return;
    setUploadingBanner(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${companyId}/banners/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, file, { upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
      setBannerImages((prev) => [...prev, data.publicUrl]);
      const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(file.name);
      toast.success(isVideo ? "Vídeo adicionado ao banner!" : "Imagem adicionada ao banner!");
    } catch (error: any) {
      toast.error(error.message || "Erro ao enviar arquivo.");
    } finally {
      setUploadingBanner(false);
    }
  };

  const addBannerByUrl = () => {
    const url = newBannerUrl.trim();
    if (!url || !url.startsWith("http")) { toast.error("Insira uma URL válida."); return; }
    setBannerImages((prev) => [...prev, url]);
    setNewBannerUrl("");
  };

  const removeBannerImage = (index: number) => setBannerImages((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async () => {
    if (!companyId) return;
    if (!slug.trim()) { toast.error("O slug da loja é obrigatório."); return; }
    if (!nomeLoja.trim()) { toast.error("O nome da loja é obrigatório."); return; }
    setSaving(true);
    const payload: any = {
      company_id: companyId,
      slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, ""),
      ativo, nome_loja: nomeLoja, descricao: descricao || null,
      logo_url: logoUrl || null, banner_url: bannerUrl || null,
      banner_images: bannerImages.length > 0 ? bannerImages : [],
      video_destaque_url: videoDestaqueUrl || null,
      product_display_options: displayOptions,
      cor_primaria: corPrimaria, cor_secundaria: corSecundaria,
      whatsapp: whatsapp || null, telefone: telefone || null,
      instagram: instagram || null, facebook: facebook || null,
      horario_funcionamento: horario || null, sobre_nos: sobreNos || null,
      produtos_destaque_ids: produtosDestaqueIds.length > 0 ? produtosDestaqueIds : [],
      produtos_visiveis_ids: produtosVisiveisIds && produtosVisiveisIds.length > 0 ? produtosVisiveisIds : null,
      kits_destaque_ids: kitsDestaqueIds.length > 0 ? kitsDestaqueIds : [],
      kits_visiveis_ids: kitsVisiveisIds && kitsVisiveisIds.length > 0 ? kitsVisiveisIds : null,
      filiais_visiveis_ids: filiaisVisiveisIds,
      sobre_nos_equipe: equipe.length > 0 ? equipe : [],
      sobre_nos_ceos: ceos.length > 0 ? ceos : [],
      sobre_nos_localizacao: (localizacao.endereco || localizacao.cidade) ? localizacao : {},
      email_pedidos: emailPedidos || null,
    };
    try {
      if (storeConfig) {
        const { error } = await supabase.from("company_store_config").update(payload).eq("id", storeConfig.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("company_store_config").insert(payload);
        if (error) throw error;
      }
      const { error: igError } = await (supabase as any)
        .from("company_store_instagram_credentials")
        .upsert({
          company_id: companyId,
          instagram_access_token: instagramAccessToken || null,
          instagram_user_id: instagramUserId || null,
        }, { onConflict: "company_id" });
      if (igError) throw igError;
      toast.success("Configurações do site salvas!");
      queryClient.invalidateQueries({ queryKey: ["store-config", companyId] });
      queryClient.invalidateQueries({ queryKey: ["store-ig-creds", companyId] });
    } catch (error: any) {
      if (error.message?.includes("company_store_config_slug_unique")) {
        toast.error("Este slug já está em uso. Escolha outro.");
      } else {
        toast.error(error.message || "Erro ao salvar configurações.");
      }
    } finally {
      setSaving(false);
    }
  };

  const isPreviewEnvironment = window.location.hostname.includes("lovable.app") || window.location.hostname.includes("lovableproject.com") || window.location.hostname === "localhost";
  const siteOrigin = isPreviewEnvironment ? "https://gestorroutiner.com" : window.location.origin;
  const storeUrl = `${siteOrigin}/loja/${slug}`;


  const inputCls = cn(isDark && "bg-white/5 border-white/15 text-white");
  const cardCls = cn(isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200");

  const SectionHeader = ({ title, desc }: { title: string; desc: string }) => (
    <div className="mb-2">
      <h3 className={cn("text-base font-bold", theme.textPrimary)}>{title}</h3>
      <p className={cn("text-xs", theme.textSecondary)}>{desc}</p>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case "geral":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.siteStatus || "Status do Site"} desc="Configure o status e URL da sua loja virtual." />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className={cn(theme.textPrimary)}>{t.siteActive}</Label>
                  <p className={cn("text-xs", theme.textSecondary)}>{t.siteActiveDesc}</p>
                </div>
                <Switch checked={ativo} onCheckedChange={setAtivo} />
              </div>
              <div className="space-y-1.5">
                <Label className={cn(theme.textPrimary)}>{t.storeSlug}</Label>
                <div className="flex items-center gap-2">
                  <span className={cn("text-xs whitespace-nowrap", theme.textSecondary)}>{siteOrigin}/loja/</span>
                  <Input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="minha-loja" className={cn("max-w-[200px]", inputCls)} />
                </div>
              </div>
              {ativo && slug && (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30">Online</Badge>
                  <a href={storeUrl} target="_blank" rel="noopener" className="text-xs text-sky-400 hover:underline">{storeUrl}</a>
                </div>
              )}
            </div>
            {/* Email para Pedidos */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <div className="flex items-center gap-2">
                <Mail className={cn("h-4 w-4", theme.textSecondary)} />
                <Label className={cn("font-medium", theme.textPrimary)}>Email para Pedidos</Label>
              </div>
              <p className={cn("text-xs", theme.textSecondary)}>Notificações de novos pedidos serão enviadas para estes emails</p>
              {(() => {
                const emails = emailPedidos ? emailPedidos.split(",").map(e => e.trim()) : [];
                const nonEmptyEmails = emails.filter(Boolean);
                return (
                  <div className="space-y-2">
                    {emails.map((email, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input type="email" value={email} onChange={(e) => { const updated = [...emails]; updated[idx] = e.target.value; setEmailPedidos(updated.join(",")); }} placeholder="email@empresa.com" className={cn("flex-1", inputCls)} />
                        <Button type="button" variant="ghost" size="icon" className={cn("h-9 w-9 shrink-0", isDark ? "text-red-400 hover:bg-red-500/10" : "text-red-500 hover:bg-red-50")} onClick={() => { const updated = emails.filter((_, i) => i !== idx); setEmailPedidos(updated.filter(Boolean).join(",")); }}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" className={cn("gap-1.5 w-full border-dashed", isDark ? "border-white/20 text-slate-400 bg-transparent hover:bg-white/5" : "border-slate-300 text-slate-500")} onClick={() => setEmailPedidos([...nonEmptyEmails, ""].join(","))}>
                      <Plus className="h-3.5 w-3.5" />Adicionar email
                    </Button>
                  </div>
                );
              })()}
            </div>
          </div>
        );

      case "identidade":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.storeIdentity || "Identidade da Loja"} desc="Nome, descrição e logo da sua loja." />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <div className="space-y-1.5">
                <Label className={cn(theme.textPrimary)}>{t.storeName} *</Label>
                <Input value={nomeLoja} onChange={(e) => setNomeLoja(e.target.value)} placeholder="Minha Loja" className={inputCls} />
              </div>
              <div className="space-y-1.5">
                <Label className={cn(theme.textPrimary)}>{t.storeDescription}</Label>
                <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={t.storeDescPlaceholder} rows={3} className={inputCls} />
              </div>
              <div className="space-y-1.5">
                <Label className={cn(theme.textPrimary)}>{t.logoUrl}</Label>
                <Input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." className={inputCls} />
              </div>
            </div>
          </div>
        );

      case "sobre":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.aboutUs || "Sobre Nós"} desc={t.aboutUsDesc || "Informações sobre a empresa."} />
            <div className={cn("p-4 rounded-xl border space-y-6", cardCls)}>
              <Textarea value={sobreNos} onChange={(e) => setSobreNos(e.target.value)} placeholder={t.aboutUsPlaceholder} rows={5} className={inputCls} />
              <Separator className={cn(isDark && "bg-white/10")} />
              {/* CEOs */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className={cn("text-sm font-semibold", theme.textPrimary)}>{t.ceosDirectors}</Label>
                  <Button variant="outline" size="sm" onClick={() => setCeos(prev => [...prev, { nome: "", cargo: "CEO", foto_url: "", descricao: "" }])} className={cn("h-7 text-xs", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                    <Plus className="h-3 w-3 mr-1" />{t.add}
                  </Button>
                </div>
                {ceos.map((ceo, i) => (
                  <div key={i} className={cn("p-3 rounded-lg border space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50")}>
                    <div className="flex items-center justify-between">
                      <span className={cn("text-xs font-medium", theme.textSecondary)}>CEO {i + 1}</span>
                      <button onClick={() => setCeos(prev => prev.filter((_, idx) => idx !== i))} className="text-red-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input value={ceo.nome} onChange={e => setCeos(prev => prev.map((c, idx) => idx === i ? { ...c, nome: e.target.value } : c))} placeholder={t.name} className={cn("h-8 text-xs", inputCls)} />
                      <Input value={ceo.cargo} onChange={e => setCeos(prev => prev.map((c, idx) => idx === i ? { ...c, cargo: e.target.value } : c))} placeholder={t.position} className={cn("h-8 text-xs", inputCls)} />
                    </div>
                    <Input value={ceo.foto_url} onChange={e => setCeos(prev => prev.map((c, idx) => idx === i ? { ...c, foto_url: e.target.value } : c))} placeholder={t.photoUrl} className={cn("h-8 text-xs", inputCls)} />
                    <Textarea value={ceo.descricao} onChange={e => setCeos(prev => prev.map((c, idx) => idx === i ? { ...c, descricao: e.target.value } : c))} placeholder={t.briefDesc} rows={2} className={cn("text-xs", inputCls)} />
                  </div>
                ))}
              </div>
              <Separator className={cn(isDark && "bg-white/10")} />
              {/* Equipe */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className={cn("text-sm font-semibold", theme.textPrimary)}>{t.team}</Label>
                  <Button variant="outline" size="sm" onClick={() => setEquipe(prev => [...prev, { nome: "", cargo: "", foto_url: "" }])} className={cn("h-7 text-xs", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                    <Plus className="h-3 w-3 mr-1" />{t.add}
                  </Button>
                </div>
                {equipe.map((m, i) => (
                  <div key={i} className={cn("p-3 rounded-lg border space-y-2", isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50")}>
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className={cn(theme.textPrimary)}>Exibir preço apenas para logados</Label>
                      <p className={cn("text-xs", theme.textSecondary)}>Se ativado, o preço só será visível após o login do cliente.</p>
                    </div>
                    <Switch
                      checked={displayOptions.mostrar_preco_apenas_logado}
                      onCheckedChange={(val) => setDisplayOptions(prev => ({ ...prev, mostrar_preco_apenas_logado: val }))}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                      <span className={cn("text-xs font-medium", theme.textSecondary)}>{t.member} {i + 1}</span>
                      <button onClick={() => setEquipe(prev => prev.filter((_, idx) => idx !== i))} className="text-red-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input value={m.nome} onChange={e => setEquipe(prev => prev.map((member, idx) => idx === i ? { ...member, nome: e.target.value } : member))} placeholder={t.name} className={cn("h-8 text-xs", inputCls)} />
                      <Input value={m.cargo} onChange={e => setEquipe(prev => prev.map((member, idx) => idx === i ? { ...member, cargo: e.target.value } : member))} placeholder={t.position} className={cn("h-8 text-xs", inputCls)} />
                    </div>
                    <Input value={m.foto_url} onChange={e => setEquipe(prev => prev.map((member, idx) => idx === i ? { ...member, foto_url: e.target.value } : member))} placeholder={t.photoUrl} className={cn("h-8 text-xs", inputCls)} />
                  </div>
                ))}
              </div>
              <Separator className={cn(isDark && "bg-white/10")} />
              {/* Localização */}
              <div className="space-y-3">
                <Label className={cn("text-sm font-semibold", theme.textPrimary)}>{t.location}</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input value={localizacao.endereco} onChange={e => setLocalizacao(prev => ({ ...prev, endereco: e.target.value }))} placeholder={t.address} className={cn("h-8 text-xs", inputCls)} />
                  <Input value={localizacao.cidade} onChange={e => setLocalizacao(prev => ({ ...prev, cidade: e.target.value }))} placeholder={t.city} className={cn("h-8 text-xs", inputCls)} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Input value={localizacao.uf} onChange={e => setLocalizacao(prev => ({ ...prev, uf: e.target.value }))} placeholder={t.state} className={cn("h-8 text-xs", inputCls)} />
                  <Input value={localizacao.cep} onChange={e => setLocalizacao(prev => ({ ...prev, cep: e.target.value }))} placeholder={t.zipCode} className={cn("h-8 text-xs", inputCls)} />
                  <Input value={localizacao.foto_url} onChange={e => setLocalizacao(prev => ({ ...prev, foto_url: e.target.value }))} placeholder={t.photoUrl} className={cn("h-8 text-xs", inputCls)} />
                </div>
                <Input value={localizacao.mapa_url} onChange={e => setLocalizacao(prev => ({ ...prev, mapa_url: e.target.value }))} placeholder={t.googleMapsLink} className={cn("h-8 text-xs", inputCls)} />
              </div>
            </div>
          </div>
        );

      case "produtos":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.visibleProducts || "Produtos"} desc="Configure a visibilidade e destaques de produtos e kits." />
            {/* Produtos Visíveis */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <div className="flex items-center gap-2">
                <Eye className={cn("h-4 w-4", theme.textSecondary)} />
                <Label className={cn("font-medium", theme.textPrimary)}>{t.visibleProducts}</Label>
              </div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.visibleProductsDesc}</p>
              <div className="flex items-center gap-2">
                <Switch checked={produtosVisiveisIds !== null} onCheckedChange={(checked) => setProdutosVisiveisIds(checked ? allProducts.map((p: any) => p.id) : null)} />
                <Label className={cn("text-sm", theme.textPrimary)}>
                  {produtosVisiveisIds !== null ? `${t.manualSelection} (${produtosVisiveisIds.length} ${t.products.toLowerCase()})` : t.allActiveProducts}
                </Label>
              </div>
              {produtosVisiveisIds !== null && (
                <>
                  <Input value={produtosVisiveisSearch} onChange={(e) => setProdutosVisiveisSearch(e.target.value)} placeholder={t.searchProduct} className={cn("h-8 text-sm", inputCls)} />
                  <div className="max-h-[250px] overflow-y-auto border rounded-lg divide-y" style={{ borderColor: isDark ? "rgba(255,255,255,0.1)" : undefined }}>
                    {allProducts.filter((p: any) => !produtosVisiveisSearch || p.name.toLowerCase().includes(produtosVisiveisSearch.toLowerCase())).map((p: any) => {
                      const isSelected = produtosVisiveisIds.includes(p.id);
                      return (
                        <button key={p.id} onClick={() => setProdutosVisiveisIds(prev => isSelected ? prev!.filter(id => id !== p.id) : [...(prev || []), p.id])} className={cn("w-full flex items-center gap-3 px-3 py-2 text-left transition-colors text-sm", isSelected ? isDark ? "bg-white/10 text-white" : "bg-sky-50 text-slate-800" : isDark ? "text-white/50 hover:bg-white/5" : "text-slate-400 hover:bg-slate-50")}>
                          <div className={cn("w-5 h-5 rounded border-2 flex items-center justify-center shrink-0", isSelected ? "border-sky-500 bg-sky-500" : isDark ? "border-white/20" : "border-slate-300")}>{isSelected && <span className="text-white text-xs font-bold">✓</span>}</div>
                          {p.image_url ? <img src={p.image_url} alt="" className="w-8 h-8 rounded object-cover shrink-0" /> : <div className="w-8 h-8 rounded bg-slate-100 shrink-0" />}
                          <span className="truncate flex-1">{p.name}</span>
                          {p.price > 0 && <span className={cn("text-xs shrink-0", theme.textSecondary)}>R$ {Number(p.price).toFixed(2)}</span>}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setProdutosVisiveisIds(allProducts.map((p: any) => p.id))} className={cn("text-xs h-7", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>{t.selectAll}</Button>
                    <Button variant="outline" size="sm" onClick={() => setProdutosVisiveisIds([])} className={cn("text-xs h-7", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>{t.clearSelection}</Button>
                  </div>
                </>
              )}
            </div>
            {/* Produtos Destaque */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <div className="flex items-center gap-2">
                <Star className={cn("h-4 w-4", theme.textSecondary)} />
                <Label className={cn("font-medium", theme.textPrimary)}>{t.featuredProducts}</Label>
              </div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.featuredProductsDesc}</p>
              {produtosDestaqueIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {produtosDestaqueIds.map((pid) => {
                    const prod = allProducts.find((p: any) => p.id === pid);
                    return (
                      <Badge key={pid} variant="secondary" className={cn("flex items-center gap-1.5 py-1 px-2.5", isDark && "bg-white/10 text-white")}>
                        {prod?.name || pid.slice(0, 8)}
                        <button onClick={() => setProdutosDestaqueIds(prev => prev.filter(id => id !== pid))} className="ml-1 hover:text-red-400"><X className="h-3 w-3" /></button>
                      </Badge>
                    );
                  })}
                </div>
              )}
              <div className="max-h-[200px] overflow-y-auto border rounded-lg divide-y" style={{ borderColor: isDark ? "rgba(255,255,255,0.1)" : undefined }}>
                {allProducts.filter((p: any) => !produtosDestaqueIds.includes(p.id)).map((p: any) => (
                  <button key={p.id} onClick={() => setProdutosDestaqueIds(prev => [...prev, p.id])} className={cn("w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-white/5 transition-colors text-sm", isDark ? "text-white/80" : "text-slate-700")}>
                    {p.image_url ? <img src={p.image_url} alt="" className="w-8 h-8 rounded object-cover shrink-0" /> : <div className="w-8 h-8 rounded bg-slate-100 shrink-0" />}
                    <span className="truncate flex-1">{p.name}</span>
                    <Plus className="h-4 w-4 shrink-0 opacity-40" />
                  </button>
                ))}
                {allProducts.filter((p: any) => !produtosDestaqueIds.includes(p.id)).length === 0 && (
                  <p className={cn("text-xs text-center py-4", theme.textSecondary)}>{t.allProductsAdded}</p>
                )}
              </div>
            </div>
            {/* Kits Visíveis */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <div className="flex items-center gap-2">
                <Eye className={cn("h-4 w-4", theme.textSecondary)} />
                <Label className={cn("font-medium", theme.textPrimary)}>{t.visibleKits}</Label>
              </div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.visibleKitsDesc}</p>
              <div className="flex items-center gap-2">
                <Switch checked={kitsVisiveisIds !== null} onCheckedChange={(checked) => setKitsVisiveisIds(checked ? allKits.map((k: any) => k.id) : null)} />
                <Label className={cn("text-sm", theme.textPrimary)}>
                  {kitsVisiveisIds !== null ? `${t.manualSelection} (${kitsVisiveisIds.length} kits)` : t.allActiveKits}
                </Label>
              </div>
              {kitsVisiveisIds !== null && (
                <>
                  <Input placeholder={t.searchKit} value={kitsVisiveisSearch} onChange={(e) => setKitsVisiveisSearch(e.target.value)} className={cn("h-8 text-sm", inputCls)} />
                  <div className="max-h-[200px] overflow-y-auto border rounded-lg divide-y" style={{ borderColor: isDark ? "rgba(255,255,255,0.1)" : undefined }}>
                    {allKits.filter((k: any) => !kitsVisiveisSearch || k.name.toLowerCase().includes(kitsVisiveisSearch.toLowerCase())).map((k: any) => {
                      const isSelected = kitsVisiveisIds.includes(k.id);
                      return (
                        <button key={k.id} onClick={() => setKitsVisiveisIds(prev => isSelected ? prev!.filter(id => id !== k.id) : [...(prev || []), k.id])} className={cn("w-full flex items-center gap-3 px-3 py-2 text-left transition-colors text-sm", isSelected ? isDark ? "bg-white/10 text-white" : "bg-primary/10 text-primary" : isDark ? "text-white/60 hover:bg-white/5" : "text-slate-500 hover:bg-slate-50")}>
                          {k.image_url ? <img src={k.image_url} alt="" className="w-8 h-8 rounded object-cover shrink-0" /> : <div className="w-8 h-8 rounded bg-slate-100 shrink-0" />}
                          <span className="truncate flex-1">{k.name}</span>
                          {isSelected && <span className="text-xs font-medium opacity-60">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setKitsVisiveisIds(allKits.map((k: any) => k.id))} className={cn("text-xs h-7", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>{t.selectAll}</Button>
                    <Button variant="outline" size="sm" onClick={() => setKitsVisiveisIds([])} className={cn("text-xs h-7", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>{t.clearSelection}</Button>
                  </div>
                </>
              )}
            </div>
            {/* Kits Destaque */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <div className="flex items-center gap-2">
                <Star className={cn("h-4 w-4", theme.textSecondary)} />
                <Label className={cn("font-medium", theme.textPrimary)}>{t.featuredKits}</Label>
              </div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.featuredKitsDesc}</p>
              {kitsDestaqueIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {kitsDestaqueIds.map((kid) => {
                    const kit = allKits.find((k: any) => k.id === kid);
                    return (
                      <Badge key={kid} variant="secondary" className={cn("flex items-center gap-1.5 py-1 px-2.5", isDark && "bg-white/10 text-white")}>
                        {kit?.name || kid.slice(0, 8)}
                        <button onClick={() => setKitsDestaqueIds(prev => prev.filter(id => id !== kid))} className="ml-1 hover:text-red-400"><X className="h-3 w-3" /></button>
                      </Badge>
                    );
                  })}
                </div>
              )}
              <div className="max-h-[200px] overflow-y-auto border rounded-lg divide-y" style={{ borderColor: isDark ? "rgba(255,255,255,0.1)" : undefined }}>
                {allKits.filter((k: any) => !kitsDestaqueIds.includes(k.id)).map((k: any) => (
                  <button key={k.id} onClick={() => setKitsDestaqueIds(prev => [...prev, k.id])} className={cn("w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-white/5 transition-colors text-sm", isDark ? "text-white/80" : "text-slate-700")}>
                    {k.image_url ? <img src={k.image_url} alt="" className="w-8 h-8 rounded object-cover shrink-0" /> : <div className="w-8 h-8 rounded bg-slate-100 shrink-0" />}
                    <span className="truncate flex-1">{k.name}</span>
                    <Plus className="h-4 w-4 shrink-0 opacity-40" />
                  </button>
                ))}
                {allKits.filter((k: any) => !kitsDestaqueIds.includes(k.id)).length === 0 && (
                  <p className={cn("text-xs text-center py-4", theme.textSecondary)}>{t.allKitsAdded}</p>
                )}
              </div>
            </div>
          </div>
        );

      case "banners":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.carouselBanners || "Banners"} desc="Imagens e vídeos do carrossel na página inicial." />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              {bannerImages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {bannerImages.map((url, index) => {
                    const isVideo = /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url) || url.includes("video");
                    return (
                      <div key={index} className="relative group rounded-lg overflow-hidden border border-white/10 aspect-[2/1]">
                        {isVideo ? (
                          <video src={url} muted loop playsInline className="w-full h-full object-cover" />
                        ) : (
                          <img src={url} alt={`Banner ${index + 1}`} className="w-full h-full object-cover" />
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors" />
                        <button onClick={() => removeBannerImage(index)} className="absolute top-1.5 right-1.5 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600">
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/60 text-white flex items-center gap-1">
                          {isVideo ? "🎬" : "🖼️"} {index + 1}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <label className={cn("flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed cursor-pointer transition-colors text-sm font-medium", isDark ? "border-white/20 text-white/70 hover:bg-white/5" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>
                <Upload className="h-4 w-4" />{uploadingBanner ? t.uploading : "Upload imagem ou vídeo"}
                <input type="file" accept="image/*,video/mp4,video/webm,video/ogg" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) handleBannerImageUpload(file); e.target.value = ""; }} disabled={uploadingBanner} />
              </label>
              <div className="flex gap-2">
                <Input value={newBannerUrl} onChange={(e) => setNewBannerUrl(e.target.value)} placeholder="Cole a URL de imagem ou vídeo" className={cn("flex-1", inputCls)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addBannerByUrl(); } }} />
                <Button variant="outline" size="sm" onClick={addBannerByUrl} disabled={!newBannerUrl.trim()} className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
                  <Plus className="h-4 w-4 mr-1" />{t.add}
                </Button>
              </div>
              <p className={cn("text-[10px] text-center", theme.textSecondary)}>Formatos aceitos: JPG, PNG, WebP, MP4, WebM</p>
              {bannerImages.length === 0 && <p className={cn("text-xs text-center py-4", theme.textSecondary)}>{t.noBanners}</p>}
            </div>

            {/* Video Destaque */}
            <Separator className={cn(isDark && "bg-white/10")} />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <div className="flex items-center gap-2">
                <span className="text-lg">🎬</span>
                <div>
                  <Label className={cn("font-medium", theme.textPrimary)}>Vídeo de Destaque</Label>
                  <p className={cn("text-xs", theme.textSecondary)}>Vídeo exibido na parte inicial do site, entre as seções de produtos.</p>
                </div>
              </div>
              {videoDestaqueUrl && (
                <div className="relative rounded-lg overflow-hidden border border-white/10 aspect-video max-w-md">
                  <video src={videoDestaqueUrl} muted loop playsInline controls className="w-full h-full object-cover" />
                  <button onClick={() => setVideoDestaqueUrl("")} className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <label className={cn("flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed cursor-pointer transition-colors text-sm font-medium", isDark ? "border-white/20 text-white/70 hover:bg-white/5" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>
                <Upload className="h-4 w-4" />{uploadingVideo ? "Enviando..." : "Upload vídeo de destaque"}
                <input type="file" accept="video/mp4,video/webm,video/ogg" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file || !companyId) return;
                  setUploadingVideo(true);
                  try {
                    const ext = file.name.split(".").pop() || "mp4";
                    const filePath = `${companyId}/videos/${crypto.randomUUID()}.${ext}`;
                    const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, file, { upsert: false });
                    if (uploadError) throw uploadError;
                    const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
                    setVideoDestaqueUrl(data.publicUrl);
                    toast.success("Vídeo de destaque adicionado!");
                  } catch (error: any) {
                    toast.error(error.message || "Erro ao enviar vídeo.");
                  } finally {
                    setUploadingVideo(false);
                  }
                  e.target.value = "";
                }} disabled={uploadingVideo} />
              </label>
              <div className="flex gap-2">
                <Input value={videoDestaqueUrl} onChange={(e) => setVideoDestaqueUrl(e.target.value)} placeholder="Ou cole a URL do vídeo" className={cn("flex-1", inputCls)} />
              </div>
            </div>
          </div>
        );

      case "aparencia":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.colors || "Aparência"} desc="Cores e opções de exibição dos produtos." />
            {/* Colors */}
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <Label className={cn("font-medium", theme.textPrimary)}>{t.colors}</Label>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className={cn("text-xs", theme.textSecondary)}>{t.primaryColor}</Label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={corPrimaria} onChange={(e) => setCorPrimaria(e.target.value)} className="w-10 h-10 rounded-lg border-0 cursor-pointer" />
                    <Input value={corPrimaria} onChange={(e) => setCorPrimaria(e.target.value)} className={cn("max-w-[120px]", inputCls)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className={cn("text-xs", theme.textSecondary)}>{t.backgroundColor}</Label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={corSecundaria} onChange={(e) => setCorSecundaria(e.target.value)} className="w-10 h-10 rounded-lg border-0 cursor-pointer" />
                    <Input value={corSecundaria} onChange={(e) => setCorSecundaria(e.target.value)} className={cn("max-w-[120px]", inputCls)} />
                  </div>
                </div>
              </div>
            </div>
            {/* Display Options */}
            <div className={cn("p-4 rounded-xl border space-y-3", cardCls)}>
              <Label className={cn("font-medium", theme.textPrimary)}>{t.productDisplayOptions}</Label>
              <p className={cn("text-xs", theme.textSecondary)}>{t.productDisplayDesc}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: "mostrar_preco" as const, label: t.showPrice },
                  { key: "mostrar_descricao" as const, label: t.showDescription },
                  { key: "mostrar_estoque" as const, label: t.showAvailability },
                  { key: "mostrar_sku" as const, label: t.showSku },
                  { key: "mostrar_parcelas" as const, label: t.showInstallments },
                  { key: "mostrar_botao_comprar" as const, label: t.showBuyButton },
                  { key: "mostrar_badge_esgotado" as const, label: t.showSoldOutBadge },
                  { key: "mostrar_aba_kits" as const, label: t.showKitsTab },
                ].map(({ key, label }) => (
                  <div key={key} className={cn("flex items-center justify-between py-2 px-3 rounded-lg border", isDark ? "border-white/10" : "border-slate-200")}>
                    <Label className={cn("text-sm cursor-pointer", theme.textPrimary)}>{label}</Label>
                    <Switch checked={displayOptions[key]} onCheckedChange={(checked) => setDisplayOptions(prev => ({ ...prev, [key]: checked }))} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case "contato":
        return (
          <div className="space-y-4">
            <SectionHeader title={t.contactSocial || "Contato"} desc="Informações de contato e redes sociais." />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className={cn(theme.textPrimary)}>{t.whatsappNumber}</Label>
                  <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="5511999999999" className={inputCls} />
                  <p className={cn("text-[10px]", theme.textSecondary)}>{t.fullNumberHint}</p>
                </div>
                <div className="space-y-1.5">
                  <Label className={cn(theme.textPrimary)}>{t.phoneNumber}</Label>
                  <Input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(00) 0000-0000" className={inputCls} />
                </div>
              </div>
              <Separator className={cn(isDark && "bg-white/10")} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className={cn(theme.textPrimary)}>Instagram</Label>
                  <Input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@minha_loja" className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <Label className={cn(theme.textPrimary)}>Facebook</Label>
                  <Input value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="https://facebook.com/minha-loja" className={inputCls} />
              </div>
              <Separator className={cn(isDark && "bg-white/10")} />
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="outline" className="text-[10px]">Instagram Feed API</Badge>
                </div>
                <p className={cn("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>
                  Para exibir posts do Instagram automaticamente na loja, configure o token de acesso da Graph API do Instagram.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className={cn(theme.textPrimary)}>Instagram User ID</Label>
                    <Input value={instagramUserId} onChange={(e) => setInstagramUserId(e.target.value)} placeholder="Ex: 17841405793187218" className={inputCls} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn(theme.textPrimary)}>Access Token</Label>
                    <Input value={instagramAccessToken} onChange={(e) => setInstagramAccessToken(e.target.value)} placeholder="Token de acesso do Instagram" className={inputCls} type="password" />
                  </div>
                </div>
              </div>
              </div>
              <div className="space-y-1.5">
                <Label className={cn("flex items-center gap-2", theme.textPrimary)}>
                  <Clock className="h-3.5 w-3.5" />{t.businessHours}
                </Label>
                <Input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder={t.businessHoursPlaceholder} className={inputCls} />
              </div>
            </div>
          </div>
        );

      case "filiais":
        return (
          <div className="space-y-4">
            <SectionHeader title="Produtos de Filiais" desc="Selecione quais filiais terão seus produtos visíveis neste site." />
            <div className={cn("p-4 rounded-xl border space-y-4", cardCls)}>
              <div className="space-y-1.5">
                <Label className={cn(theme.textPrimary)}>Filiais com Estoque Compartilhado no Site</Label>
                <p className={cn("text-[11px] mb-3", theme.textSecondary)}>
                  Os produtos das filiais selecionadas abaixo aparecerão no seu catálogo online.
                </p>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {companyBranches.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic col-span-2">Nenhuma filial vinculada encontrada.</p>
                  ) : companyBranches.map((branch: any) => (
                    <div 
                      key={branch.id} 
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-lg border transition-all",
                        filiaisVisiveisIds.includes(branch.id)
                          ? isDark ? "bg-[#1e3a5f]/20 border-[#5b9bd5]/30" : "bg-blue-50/50 border-blue-200"
                          : isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-slate-200"
                      )}
                    >
                      <Checkbox
                        id={`branch-${branch.id}`}
                        checked={filiaisVisiveisIds.includes(branch.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setFiliaisVisiveisIds([...filiaisVisiveisIds, branch.id]);
                          } else {
                            setFiliaisVisiveisIds(filiaisVisiveisIds.filter(id => id !== branch.id));
                          }
                        }}
                      />
                      <Label htmlFor={`branch-${branch.id}`} className={cn("text-xs font-medium cursor-pointer flex-1", theme.textPrimary)}>
                        {branch.name}
                      </Label>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-white/10 mt-2">
                  <div className="space-y-0.5">
                    <Label className={cn("text-xs", theme.textPrimary)}>Exibir filiais no site</Label>
                    <p className={cn("text-[10px]", theme.textSecondary)}>Permite ao cliente trocar de unidade no site</p>
                  </div>
                  <Switch 
                    checked={displayOptions.mostrar_filiais_no_site} 
                    onCheckedChange={(checked) => setDisplayOptions(prev => ({ ...prev, mostrar_filiais_no_site: checked }))} 
                  />
                </div>
              </div>
            </div>
          </div>
        );

      case "acesso":
        return (
          <div className="space-y-4">
            <SectionHeader title="Gestão de Acessos" desc="Gerencie quem pode acessar a loja." />
            {companyId && (
              <StoreAccessManager companyId={companyId} isDark={isDark} theme={theme} trustConfig={extractTrustConfig(selectedCompany?.configuracoes)} />
            )}
          </div>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl shrink-0", isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10")}>
            <Globe className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
          </div>
          <div>
            <h2 className={cn("text-lg font-bold", theme.textPrimary)}>{t.mySite}</h2>
            <p className={cn("text-xs", theme.textSecondary)}>{t.mySiteDesc}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {ativo && slug && (
            <Button variant="outline" size="sm" onClick={() => window.open(storeUrl, "_blank")} className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
              <Eye className="h-4 w-4 mr-1" />{t.preview}<ExternalLink className="h-3 w-3 ml-1" />
            </Button>
          )}
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
            {t.save}
          </Button>
        </div>
      </div>

      {/* Layout: Sidebar Tabs + Content */}
      <div className="flex flex-col gap-4 xl:flex-row">
        {/* Sidebar / Tab Navigation */}
        <div className="shrink-0 xl:w-64">
          <nav className={cn(
            "grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-3 xl:flex xl:flex-col",
            isDark ? "bg-[#0f1923] border-white/10" : "bg-white border-slate-200"
          )}>
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex min-h-[82px] flex-col items-start justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-all sm:min-h-[92px] xl:min-h-0 xl:flex-row xl:items-center xl:justify-start",
                    isActive
                      ? isDark
                        ? "border-[#5b9bd5]/40 bg-[#1e3a5f]/50 text-[#5b9bd5]"
                        : "border-[#1e3a5f]/20 bg-[#1e3a5f]/8 text-[#1e3a5f]"
                      : isDark
                        ? "border-white/5 text-slate-400 hover:bg-white/[0.03] hover:text-slate-300"
                        : "border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  )}
                >
                  <div className="flex items-center gap-2 xl:min-w-0">
                    <Icon className={cn("h-4 w-4 shrink-0", isActive ? isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]" : "")} />
                    <div className="min-w-0">
                      <span className={cn("block text-sm font-medium leading-tight", isActive && "font-semibold")}>{tab.label}</span>
                    </div>
                  </div>
                  <p className={cn(
                    "line-clamp-2 text-[11px] leading-tight",
                    isActive
                      ? isDark ? "text-[#5b9bd5]/70" : "text-[#1e3a5f]/70"
                      : isDark ? "text-slate-500" : "text-slate-400",
                    "xl:hidden"
                  )}>
                    {tab.desc}
                  </p>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0">
          <Card className={cn("border", isDark ? "bg-[#0a1220] border-white/10" : "bg-white border-slate-200")}>
            <CardContent className="p-4 sm:p-6">
              {renderContent()}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default EcommercePanel;
