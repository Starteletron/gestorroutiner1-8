import { useState, useEffect } from "react";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, Save, MessageSquareText } from "lucide-react";

export interface WhatsAppTemplateItem {
  id: string;
  nome: string;
  conteudo: string;
  categoria: "cobranca" | "aniversario" | "reativacao" | "geral";
}

export const DEFAULT_TEMPLATES: WhatsAppTemplateItem[] = [
  {
    id: "t-cobranca-antes",
    nome: "Cobrança Preventiva (Antes do Vencimento)",
    categoria: "cobranca",
    conteudo: "Olá {nome}, tudo bem? Lembramos que sua fatura no valor de {valor} vence em {vencimento}. Caso já tenha pago, por favor desconsidere este aviso.",
  },
  {
    id: "t-cobranca-depois",
    nome: "Cobrança Amigável (Após Vencimento)",
    categoria: "cobranca",
    conteudo: "Olá {nome}, notamos uma pendência no valor de {valor} vencida em {vencimento}. Podemos te ajudar a regularizar? Responda a esta mensagem para combinarmos.",
  },
  {
    id: "t-aniversario",
    nome: "Parabéns / Aniversário",
    categoria: "aniversario",
    conteudo: "Parabéns, {nome}! 🎂 Toda a nossa equipe deseja a você muita saúde, paz e realizações. Preparamos uma condição especial de aniversário na sua próxima compra!",
  },
  {
    id: "t-reativacao",
    nome: "Reativação de Clientes Inativos",
    categoria: "reativacao",
    conteudo: "Oi {nome}, tudo bem? Sentimos sua falta por aqui! Passando para compartilhar nossas novidades e uma oferta exclusiva para o seu retorno.",
  },
  {
    id: "t-promocao",
    nome: "Campanha Promocional",
    categoria: "geral",
    conteudo: "Olá {nome}! Temos condições especiais por tempo limitado em nossos principais produtos e serviços. Aproveite para garantir o seu hoje mesmo!",
  },
];

export default function ClienteWhatsAppTemplates() {
  const { selectedCompany } = useClient();
  const storageKey = `wa_templates_${selectedCompany?.id || "default"}`;
  const [templates, setTemplates] = useState<WhatsAppTemplateItem[]>([]);
  const [nome, setNome] = useState("");
  const [conteudo, setConteudo] = useState("");
  const [categoria, setCategoria] = useState<WhatsAppTemplateItem["categoria"]>("geral");

  useEffect(() => {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        setTemplates(JSON.parse(raw));
        return;
      } catch {}
    }
    setTemplates(DEFAULT_TEMPLATES);
  }, [storageKey]);

  const saveAll = (items: WhatsAppTemplateItem[]) => {
    setTemplates(items);
    localStorage.setItem(storageKey, JSON.stringify(items));
  };

  const handleAdd = () => {
    if (!nome.trim() || !conteudo.trim()) {
      toast.error("Preencha nome e conteúdo do template");
      return;
    }
    const item: WhatsAppTemplateItem = {
      id: `tmpl_${Date.now()}`,
      nome: nome.trim(),
      conteudo: conteudo.trim(),
      categoria,
    };
    const next = [item, ...templates];
    saveAll(next);
    setNome("");
    setConteudo("");
    toast.success("Template salvo com sucesso");
  };

  const handleDelete = (id: string) => {
    const next = templates.filter((t) => t.id !== id);
    saveAll(next);
    toast.success("Template removido");
  };

  const insertTag = (tag: string) => {
    setConteudo((prev) => `${prev} ${tag}`);
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="h-4 w-4" /> Novo Template WhatsApp
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Nome do Modelo</Label>
              <Input placeholder="Ex.: Boas-vindas ou Cobrança suave" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <select
                className="w-full h-10 border rounded-md px-3 bg-background text-sm"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as any)}
              >
                <option value="geral">Geral</option>
                <option value="cobranca">Cobrança / Vencimento</option>
                <option value="aniversario">Aniversário</option>
                <option value="reativacao">Reativação</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Mensagem com Tags Dinâmicas</Label>
              <div className="flex gap-1 flex-wrap">
                {["{nome}", "{vencimento}", "{valor}", "{dias_inativo}"].map((tag) => (
                  <Badge
                    key={tag}
                    variant="outline"
                    className="cursor-pointer hover:bg-primary/10 text-[10px]"
                    onClick={() => insertTag(tag)}
                  >
                    +{tag}
                  </Badge>
                ))}
              </div>
            </div>
            <Textarea
              rows={4}
              placeholder="Olá {nome}, seu vencimento é em {vencimento}..."
              value={conteudo}
              onChange={(e) => setConteudo(e.target.value)}
            />
          </div>

          <Button onClick={handleAdd} className="gap-2">
            <Save className="h-4 w-4" /> Salvar Template
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {templates.map((tmpl) => (
          <Card key={tmpl.id}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <MessageSquareText className="h-4 w-4 text-emerald-500" />
                {tmpl.nome}
              </CardTitle>
              <div className="flex items-center gap-1">
                <Badge variant="secondary" className="text-[10px] capitalize">
                  {tmpl.categoria}
                </Badge>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => handleDelete(tmpl.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap rounded-md bg-muted/40 p-3">
                {tmpl.conteudo}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
