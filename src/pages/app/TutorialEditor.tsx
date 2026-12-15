import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Eye,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TutorialStepBlock } from "@/components/manual/TutorialStepBlock";
import { TUTORIAL_CATEGORIES, type TutorialCategoryId } from "@/data/tutorials";
import {
  uploadHelpImage,
  useCanEditHelp,
  useDeleteHelpArticle,
  useHelpArticles,
  useSaveHelpArticle,
  type HelpArticleStepInput,
  type HelpStatus,
  type HelpVisibility,
} from "@/hooks/useHelpArticles";

const emptyStep = (): HelpArticleStepInput => ({
  title: "",
  body: "",
  bullets: [],
  tip: "",
  warning: "",
  image_url: "",
  image_alt: "",
});

const TutorialEditor = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { canEdit, loading: permLoading } = useCanEditHelp();
  const { data: articles = [], isLoading } = useHelpArticles();
  const save = useSaveHelpArticle();
  const remove = useDeleteHelpArticle();

  const existing = useMemo(() => articles.find((a) => a.slug === slug), [articles, slug]);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState<TutorialCategoryId>("dp");
  const [keywords, setKeywords] = useState("");
  const [readingMinutes, setReadingMinutes] = useState(3);
  const [status, setStatus] = useState<HelpStatus>("publicado");
  const [visibility, setVisibility] = useState<HelpVisibility>("ambos");
  const [steps, setSteps] = useState<HelpArticleStepInput[]>([emptyStep()]);
  const [uploading, setUploading] = useState<number | null>(null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setSummary(existing.summary);
    setCategory(existing.category);
    setKeywords((existing.keywords || []).join(", "));
    setReadingMinutes(existing.readingMinutes);
    setStatus(existing.status);
    setVisibility(existing.visibility);
    setSteps(
      existing.steps.length
        ? existing.steps.map((s) => ({
            title: s.title,
            body: s.body,
            bullets: s.bullets ?? [],
            tip: s.tip ?? "",
            warning: s.warning ?? "",
            image_url: s.image ?? "",
            image_alt: s.imageAlt ?? "",
          }))
        : [emptyStep()],
    );
  }, [existing]);

  const patchStep = (index: number, patch: Partial<HelpArticleStepInput>) =>
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const moveStep = (index: number, dir: -1 | 1) =>
    setSteps((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const handleUpload = async (index: number, file: File) => {
    try {
      setUploading(index);
      const url = await uploadHelpImage(file);
      patchStep(index, { image_url: url });
      toast.success("Imagem anexada ao passo");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível enviar a imagem");
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error("Informe o título do tutorial");
      return;
    }
    const cleanSteps = steps
      .filter((s) => s.title.trim() || s.body.trim() || s.image_url)
      .map((s) => ({ ...s, bullets: (s.bullets || []).filter((b) => b.trim()) }));

    if (!cleanSteps.length) {
      toast.error("Adicione pelo menos um passo com conteúdo");
      return;
    }

    try {
      const result = await save.mutateAsync({
        id: existing?.id,
        slug: existing?.slug,
        title: title.trim(),
        summary: summary.trim(),
        category,
        keywords: keywords
          .split(",")
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean),
        reading_minutes: Number(readingMinutes) || 3,
        status,
        visibility,
        steps: cleanSteps,
      });
      toast.success(status === "publicado" ? "Tutorial publicado" : "Rascunho salvo");
      navigate(`/app/manual/${result.slug}`);
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar o tutorial");
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    if (!confirm("Excluir este tutorial? Essa ação não pode ser desfeita.")) return;
    try {
      await remove.mutateAsync(existing.id);
      toast.success("Tutorial excluído");
      navigate("/app/manual");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao excluir");
    }
  };

  if (permLoading || (slug && isLoading)) {
    return (
      <div className="container mx-auto px-4 py-16 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-xl text-center">
        <h1 className="text-xl font-semibold mb-2">Acesso restrito</h1>
        <p className="text-muted-foreground mb-6">
          Apenas administradores e editores autorizados podem criar tutoriais na Central de Ajuda.
        </p>
        <Button onClick={() => navigate("/app/manual")}>Voltar</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 max-w-6xl pt-8 pb-12 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/app/manual")}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Central de Ajuda
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPreview((p) => !p)}>
            <Eye className="h-4 w-4 mr-1.5" /> {preview ? "Editar" : "Pré-visualizar"}
          </Button>
          {existing && (
            <Button variant="outline" size="sm" className="text-destructive" onClick={handleDelete}>
              <Trash2 className="h-4 w-4 mr-1.5" /> Excluir
            </Button>
          )}
          <Button size="sm" onClick={handleSave} disabled={save.isPending}>
            {save.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Salvar
          </Button>
        </div>
      </div>

      <h1 className="text-2xl font-bold tracking-tight mb-1">
        {existing ? "Editar tutorial" : "Novo tutorial"}
      </h1>
      <p className="text-muted-foreground text-sm mb-6">
        Escreva o passo a passo, anexe as imagens de cada etapa e publique na Central de Ajuda.
      </p>

      {preview ? (
        <Card>
          <CardContent className="py-8 space-y-8">
            <div>
              <Badge variant="secondary" className="mb-2">
                {TUTORIAL_CATEGORIES.find((c) => c.id === category)?.label}
              </Badge>
              <h2 className="text-2xl font-bold tracking-tight">{title || "Sem título"}</h2>
              <p className="text-muted-foreground mt-2">{summary}</p>
            </div>
            <Separator />
            {steps.map((s, i) => (
              <TutorialStepBlock
                key={i}
                index={i}
                step={{
                  title: s.title,
                  body: s.body,
                  bullets: s.bullets?.length ? s.bullets : undefined,
                  tip: s.tip || undefined,
                  warning: s.warning || undefined,
                  image: s.image_url || undefined,
                  imageAlt: s.image_alt || undefined,
                }}
              />
            ))}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Informações gerais</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Label>Título</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Como anexar as guias de imposto no DP"
                />
              </div>
              <div className="md:col-span-2">
                <Label>Resumo</Label>
                <Textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  rows={2}
                  placeholder="Explique em uma ou duas frases o que este tutorial ensina."
                />
              </div>
              <div>
                <Label>Categoria</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as TutorialCategoryId)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TUTORIAL_CATEGORIES.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Tempo de leitura (min)</Label>
                <Input
                  type="number"
                  min={1}
                  value={readingMinutes}
                  onChange={(e) => setReadingMinutes(Number(e.target.value))}
                />
              </div>
              <div>
                <Label>Quem pode ver</Label>
                <Select value={visibility} onValueChange={(v) => setVisibility(v as HelpVisibility)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ambos">Equipe interna e clientes</SelectItem>
                    <SelectItem value="interno">Somente equipe interna</SelectItem>
                    <SelectItem value="cliente">Somente clientes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Situação</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as HelpStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="publicado">Publicado</SelectItem>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Label>Palavras-chave (separadas por vírgula)</Label>
                <Input
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="dp, imposto, guia, fgts"
                />
              </div>
            </CardContent>
          </Card>

          {steps.map((step, index) => (
            <Card key={index}>
              <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Passo {index + 1}</CardTitle>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => moveStep(index, -1)} disabled={index === 0}>
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => moveStep(index, 1)}
                    disabled={index === steps.length - 1}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                    disabled={steps.length === 1}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Título do passo</Label>
                  <Input
                    value={step.title}
                    onChange={(e) => patchStep(index, { title: e.target.value })}
                    placeholder="Ex: Abra a competência do mês"
                  />
                </div>
                <div>
                  <Label>Explicação</Label>
                  <Textarea
                    rows={3}
                    value={step.body}
                    onChange={(e) => patchStep(index, { body: e.target.value })}
                    placeholder="Descreva o que o usuário deve fazer nesta etapa."
                  />
                </div>
                <div>
                  <Label>Tópicos (um por linha, opcional)</Label>
                  <Textarea
                    rows={2}
                    value={(step.bullets || []).join("\n")}
                    onChange={(e) => patchStep(index, { bullets: e.target.value.split("\n") })}
                    placeholder={"Clique em Anexar\nSelecione o arquivo PDF"}
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <Label>Dica (opcional)</Label>
                    <Textarea
                      rows={2}
                      value={step.tip ?? ""}
                      onChange={(e) => patchStep(index, { tip: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Aviso importante (opcional)</Label>
                    <Textarea
                      rows={2}
                      value={step.warning ?? ""}
                      onChange={(e) => patchStep(index, { warning: e.target.value })}
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-dashed p-4">
                  {step.image_url ? (
                    <div className="space-y-3">
                      <div className="relative">
                        <img
                          src={step.image_url}
                          alt={step.image_alt || step.title}
                          className="w-full rounded-lg border max-h-80 object-contain bg-muted/20"
                        />
                        <Button
                          variant="secondary"
                          size="icon"
                          className="absolute top-2 right-2"
                          onClick={() => patchStep(index, { image_url: "" })}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <Input
                        value={step.image_alt ?? ""}
                        onChange={(e) => patchStep(index, { image_alt: e.target.value })}
                        placeholder="Legenda / descrição da imagem"
                      />
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-2 py-6 cursor-pointer text-muted-foreground hover:text-foreground transition-colors">
                      {uploading === index ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <ImagePlus className="h-6 w-6" />
                      )}
                      <span className="text-sm">Anexar imagem deste passo (PNG/JPG até 10MB)</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUpload(index, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          <Button variant="outline" className="w-full" onClick={() => setSteps((prev) => [...prev, emptyStep()])}>
            <Plus className="h-4 w-4 mr-1.5" /> Adicionar passo
          </Button>
        </div>
      )}
    </div>
  );
};

export default TutorialEditor;
