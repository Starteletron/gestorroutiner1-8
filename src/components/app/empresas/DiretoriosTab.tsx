import { useState, useRef } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { 
  FolderOpen, 
  Save, 
  Loader2, 
  Copy, 
  Home,
  ClipboardCopy,
  Calculator,
  FileText,
  FileCheck,
  Receipt,
  Award,
  Users,
  Scale,
  FileSpreadsheet,
  Landmark
} from "lucide-react";

interface DiretoriosTabProps {
  companyId: string;
  empresa: {
    id: string;
    razao_social: string;
    nome_fantasia?: string | null;
    diretorio_raiz?: string | null;
    diretorio_contabil?: string | null;
    diretorio_fiscal?: string | null;
    diretorio_obrigacoes?: string | null;
    diretorio_impostos?: string | null;
    diretorio_certidoes?: string | null;
    diretorio_pessoal?: string | null;
    diretorio_processual?: string | null;
    diretorio_notas_fiscais?: string | null;
    diretorio_servicos_prestados?: string | null;
    diretorio_servicos_tomados?: string | null;
    diretorio_entradas?: string | null;
    diretorio_saidas?: string | null;
    diretorio_parcelamentos?: string | null;
  };
  onSuccess: () => void;
}

const DIRETORIOS_CONFIG = [
  { 
    key: "diretorio_raiz", 
    label: "Pasta Raiz", 
    icon: Home, 
    placeholder: "G:\\Meu Drive\\EMPRESA_X",
    description: "Caminho principal da pasta da empresa"
  },
  { 
    key: "diretorio_contabil", 
    label: "Pasta Contábil", 
    icon: Calculator, 
    placeholder: "CONTÁBIL\\MOVIMENTAÇÕES",
    description: "Subpasta para documentos contábeis"
  },
  { 
    key: "diretorio_fiscal", 
    label: "Pasta Fiscal", 
    icon: FileText, 
    placeholder: "FISCAL",
    description: "Subpasta para documentos fiscais"
  },
  { 
    key: "diretorio_obrigacoes", 
    label: "Pasta Obrigações", 
    icon: FileCheck, 
    placeholder: "FISCAL\\OBRIGAÇÕES",
    description: "Subpasta para obrigações fiscais"
  },
  { 
    key: "diretorio_impostos", 
    label: "Pasta Impostos", 
    icon: Receipt, 
    placeholder: "FISCAL\\IMPOSTOS",
    description: "Subpasta para guias de impostos"
  },
  { 
    key: "diretorio_parcelamentos", 
    label: "Pasta Parcelamentos", 
    icon: Landmark, 
    placeholder: "FISCAL\\PARCELAMENTOS",
    description: "Subpasta para guias de parcelamentos (dentro de Fiscal)"
  },
  { 
    key: "diretorio_notas_fiscais", 
    label: "Pasta Notas Fiscais", 
    icon: FileSpreadsheet, 
    placeholder: "FISCAL\\IMPOSTOS\\NOTAS_FISCAIS",
    description: "Subpasta para notas fiscais de serviço (dentro de Impostos)"
  },
  { 
    key: "diretorio_servicos_prestados", 
    label: "Pasta Serviços Prestados", 
    icon: FileSpreadsheet, 
    placeholder: "FISCAL\\MOVIMENTAÇÕES\\SERVIÇO\\PRESTADAS",
    description: "Subpasta para notas fiscais de serviços prestados"
  },
  { 
    key: "diretorio_servicos_tomados", 
    label: "Pasta Serviços Tomados", 
    icon: FileSpreadsheet, 
    placeholder: "FISCAL\\MOVIMENTAÇÕES\\SERVIÇO\\TOMADAS",
    description: "Subpasta para notas fiscais de serviços tomados"
  },
  { 
    key: "diretorio_entradas", 
    label: "Pasta Entradas", 
    icon: FileSpreadsheet, 
    placeholder: "FISCAL\\MOVIMENTAÇÕES\\ENTRADAS",
    description: "Subpasta para notas fiscais de entradas (compras)"
  },
  { 
    key: "diretorio_saidas", 
    label: "Pasta Saídas", 
    icon: FileSpreadsheet, 
    placeholder: "FISCAL\\MOVIMENTAÇÕES\\SAÍDAS",
    description: "Subpasta para notas fiscais de saídas (vendas)"
  },
  { 
    key: "diretorio_certidoes", 
    label: "Pasta Certidões", 
    icon: Award, 
    placeholder: "FISCAL\\CERTIDÕES",
    description: "Subpasta para certidões negativas"
  },
  { 
    key: "diretorio_pessoal", 
    label: "Pasta Pessoal (DP)", 
    icon: Users, 
    placeholder: "PESSOAL\\FOLHA",
    description: "Subpasta para documentos de departamento pessoal"
  },
  { 
    key: "diretorio_processual",
    label: "Pasta Processual", 
    icon: Scale, 
    placeholder: "PROCESSUAL",
    description: "Subpasta para documentos de processos jurídicos e societários"
  },
];

export function DiretoriosTab({ companyId, empresa, onSuccess }: DiretoriosTabProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    diretorio_raiz: empresa.diretorio_raiz || "",
    diretorio_contabil: empresa.diretorio_contabil || "",
    diretorio_fiscal: empresa.diretorio_fiscal || "",
    diretorio_obrigacoes: empresa.diretorio_obrigacoes || "",
    diretorio_impostos: empresa.diretorio_impostos || "",
    diretorio_parcelamentos: empresa.diretorio_parcelamentos || "",
    diretorio_certidoes: empresa.diretorio_certidoes || "",
    diretorio_pessoal: empresa.diretorio_pessoal || "",
    diretorio_processual: empresa.diretorio_processual || "",
    diretorio_notas_fiscais: empresa.diretorio_notas_fiscais || "",
    diretorio_servicos_prestados: empresa.diretorio_servicos_prestados || "",
    diretorio_servicos_tomados: empresa.diretorio_servicos_tomados || "",
    diretorio_entradas: empresa.diretorio_entradas || "",
    diretorio_saidas: empresa.diretorio_saidas || "",
  });

  // Buscar diretório raiz padrão das configurações
  const { data: defaultDir } = useQuery({
    queryKey: ["office-settings", "diretorio_raiz_padrao"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("office_settings")
        .select("value")
        .eq("key", "diretorio_raiz_padrao")
        .maybeSingle();
      if (error) throw error;
      return data?.value || "G:\\Meu Drive";
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { error } = await supabase
        .from("companies")
        .update(data)
        .eq("id", companyId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Diretórios salvos com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["company", companyId] });
      onSuccess();
    },
    onError: (error: any) => {
      toast.error("Erro ao salvar: " + error.message);
    },
  });

  const handleSave = () => {
    saveMutation.mutate(formData);
  };

  const copyPath = async (key: string) => {
    const value = formData[key as keyof typeof formData];
    if (!value) {
      toast.info("Este campo está vazio");
      return;
    }

    // Se não for pasta raiz e tiver pasta raiz definida, combina os caminhos
    let fullPath = value;
    if (key !== "diretorio_raiz" && formData.diretorio_raiz) {
      fullPath = `${formData.diretorio_raiz}\\${value}`;
    }

    try {
      await navigator.clipboard.writeText(fullPath);
      toast.success("Caminho copiado!", { description: fullPath });
    } catch {
      toast.info("Caminho: " + fullPath);
    }
  };

  const openExplorer = () => {
    fileInputRef.current?.click();
  };

  const copyDefaultPath = async () => {
    const path = defaultDir || "G:\\Meu Drive";
    try {
      await navigator.clipboard.writeText(path);
      toast.success("Caminho padrão copiado!", { description: path });
    } catch {
      toast.info("Caminho: " + path);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <FolderOpen className="h-5 w-5" />
            Diretórios da Empresa
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Configure os caminhos locais das pastas no Google Drive for Desktop
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={copyDefaultPath}
            title={`Copiar: ${defaultDir || "G:\\Meu Drive"}`}
          >
            <ClipboardCopy className="h-4 w-4 mr-2" />
            Copiar Padrão
          </Button>
          <Button variant="outline" size="sm" onClick={openExplorer}>
            <FolderOpen className="h-4 w-4 mr-2" />
            Abrir Explorador
          </Button>
          <Button 
            size="sm" 
            className="btn-gold" 
            onClick={handleSave}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Input escondido para abrir explorador */}
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          // @ts-ignore - webkitdirectory é uma API não-padrão
          webkitdirectory=""
          onChange={() => {
            toast.info("Use Win+E para navegar até a pasta desejada e copie o caminho.");
          }}
        />
        
        {DIRETORIOS_CONFIG.map((dir) => {
          const Icon = dir.icon;
          const value = formData[dir.key as keyof typeof formData];
          
          return (
            <div key={dir.key} className="space-y-2">
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-muted-foreground" />
                <Label htmlFor={dir.key} className="font-medium">
                  {dir.label}
                </Label>
              </div>
              <div className="flex gap-2">
                <Input
                  id={dir.key}
                  value={value}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    [dir.key]: e.target.value 
                  }))}
                  placeholder={dir.placeholder}
                  className="font-mono text-sm"
                />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => copyPath(dir.key)}
                  title="Copiar caminho completo"
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{dir.description}</p>
            </div>
          );
        })}

        <div className="mt-6 p-4 bg-muted/50 rounded-lg">
          <h4 className="font-medium mb-2">Estrutura de Pastas</h4>
          <pre className="text-xs text-muted-foreground font-mono whitespace-pre-wrap">
{`📁 ${formData.diretorio_raiz || "G:\\Meu Drive\\EMPRESA"}
 ├── 📁 ${formData.diretorio_contabil || "CONTÁBIL\\MOVIMENTAÇÕES"}
 │    └── 📁 {ANO}\\{MES}
 ├── 📁 ${formData.diretorio_fiscal || "FISCAL"}
 │    ├── 📁 ${formData.diretorio_certidoes?.replace("FISCAL\\", "") || "CERTIDÕES"}
 │    ├── 📁 ${formData.diretorio_impostos?.replace("FISCAL\\", "") || "IMPOSTOS"}
 │    │    └── 📁 ${formData.diretorio_notas_fiscais?.replace("FISCAL\\IMPOSTOS\\", "") || "NOTAS_FISCAIS"}
 │    ├── 📁 ${formData.diretorio_parcelamentos?.replace("FISCAL\\", "") || "PARCELAMENTOS"}
 │    ├── 📁 MOVIMENTAÇÕES
 │    │    ├── 📁 ${formData.diretorio_entradas?.split("\\").pop() || "ENTRADAS"}
 │    │    │    └── 📁 {ANO}
 │    │    ├── 📁 ${formData.diretorio_saidas?.split("\\").pop() || "SAÍDAS"}
 │    │    │    └── 📁 {ANO}
 │    │    └── 📁 SERVIÇO
 │    │         ├── 📁 ${formData.diretorio_servicos_prestados?.split("\\").pop() || "PRESTADAS"}
 │    │         └── 📁 ${formData.diretorio_servicos_tomados?.split("\\").pop() || "TOMADAS"}
 │    └── 📁 ${formData.diretorio_obrigacoes?.replace("FISCAL\\", "") || "OBRIGAÇÕES"}
 ├── 📁 ${formData.diretorio_pessoal || "PESSOAL\\FOLHA"}
 │    └── 📁 {ANO}\\{MES}
 └── 📁 ${formData.diretorio_processual || "PROCESSUAL"}`}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}