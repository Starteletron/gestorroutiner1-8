import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  TrendingDown,
  ShoppingCart,
  Briefcase,
  Receipt,
  Users,
  Building,
  Car,
  Zap,
  Wifi,
  Phone,
  CreditCard,
  Banknote,
  Wallet,
  PiggyBank,
  Gift,
  Package,
  Truck,
  Coffee,
  Utensils,
  Home,
  Wrench,
  Shield,
  Heart,
  GraduationCap,
  Plane,
  Calendar,
  FileText,
  Tag,
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import RegrasCategorizacaoTab from "./RegrasCategorizacaoTab";
import DestinatariosTab from "./DestinatariosTab";

interface Category {
  id: string;
  nome: string;
  tipo: string;
  icone: string | null;
  cor: string | null;
  ativo: boolean;
  created_at: string;
}

type CategoryType = "receita" | "despesa" | "entrada" | "saida" | "contabil";

const CATEGORY_TYPES: { value: CategoryType; label: string; color: string }[] = [
  { value: "despesa", label: "Despesa", color: "red" },
  { value: "receita", label: "Receita", color: "green" },
  { value: "entrada", label: "Entrada", color: "blue" },
  { value: "saida", label: "Saída", color: "orange" },
  { value: "contabil", label: "Contábil", color: "purple" },
];

const ICONS = [
  { name: "ShoppingCart", component: ShoppingCart, label: "Carrinho" },
  { name: "Briefcase", component: Briefcase, label: "Maleta" },
  { name: "Receipt", component: Receipt, label: "Recibo" },
  { name: "Users", component: Users, label: "Pessoas" },
  { name: "Building", component: Building, label: "Prédio" },
  { name: "Car", component: Car, label: "Carro" },
  { name: "Zap", component: Zap, label: "Energia" },
  { name: "Wifi", component: Wifi, label: "Internet" },
  { name: "Phone", component: Phone, label: "Telefone" },
  { name: "CreditCard", component: CreditCard, label: "Cartão" },
  { name: "Banknote", component: Banknote, label: "Dinheiro" },
  { name: "Wallet", component: Wallet, label: "Carteira" },
  { name: "PiggyBank", component: PiggyBank, label: "Poupança" },
  { name: "Gift", component: Gift, label: "Presente" },
  { name: "Package", component: Package, label: "Pacote" },
  { name: "Truck", component: Truck, label: "Frete" },
  { name: "Coffee", component: Coffee, label: "Café" },
  { name: "Utensils", component: Utensils, label: "Alimentação" },
  { name: "Home", component: Home, label: "Casa" },
  { name: "Wrench", component: Wrench, label: "Manutenção" },
  { name: "Shield", component: Shield, label: "Seguro" },
  { name: "Heart", component: Heart, label: "Saúde" },
  { name: "GraduationCap", component: GraduationCap, label: "Educação" },
  { name: "Plane", component: Plane, label: "Viagem" },
  { name: "Calendar", component: Calendar, label: "Agenda" },
  { name: "FileText", component: FileText, label: "Documento" },
  { name: "TrendingUp", component: TrendingUp, label: "Alta" },
  { name: "TrendingDown", component: TrendingDown, label: "Baixa" },
  { name: "Tag", component: Tag, label: "Tag" },
];

const COLORS = [
  { name: "green", label: "Verde", class: "bg-green-500" },
  { name: "red", label: "Vermelho", class: "bg-red-500" },
  { name: "blue", label: "Azul", class: "bg-blue-500" },
  { name: "yellow", label: "Amarelo", class: "bg-yellow-500" },
  { name: "purple", label: "Roxo", class: "bg-purple-500" },
  { name: "orange", label: "Laranja", class: "bg-orange-500" },
  { name: "pink", label: "Rosa", class: "bg-pink-500" },
  { name: "cyan", label: "Ciano", class: "bg-cyan-500" },
  { name: "gray", label: "Cinza", class: "bg-gray-500" },
];

const getIconComponent = (iconName: string | null) => {
  if (!iconName) return Tag;
  const found = ICONS.find((i) => i.name === iconName);
  return found?.component || Tag;
};

const getColorClass = (colorName: string | null) => {
  if (!colorName) return "bg-gray-500";
  const found = COLORS.find((c) => c.name === colorName);
  return found?.class || "bg-gray-500";
};

const CategoriasTab = () => {
  const [mainTab, setMainTab] = useState("categorias");
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [activeTab, setActiveTab] = useState<CategoryType>("despesa");
  const [formData, setFormData] = useState({
    nome: "",
    tipo: "despesa" as CategoryType,
    icone: "Tag",
    cor: "gray",
    ativo: true,
  });

  // Buscar categorias
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .order("tipo")
        .order("nome");

      if (error) throw error;
      return data as Category[];
    },
  });

  // Salvar categoria
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData & { id?: string }) => {
      if (data.id) {
        const { error } = await supabase
          .from("financial_categories")
          .update({
            nome: data.nome,
            tipo: data.tipo,
            icone: data.icone,
            cor: data.cor,
            ativo: data.ativo,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("financial_categories").insert({
          nome: data.nome,
          tipo: data.tipo,
          icone: data.icone,
          cor: data.cor,
          ativo: data.ativo,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-categories"] });
      toast.success(
        editingCategory ? "Categoria atualizada!" : "Categoria criada!"
      );
      handleCloseDialog();
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao salvar categoria");
    },
  });

  // Deletar categoria
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("financial_categories")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["financial-categories"] });
      toast.success("Categoria excluída!");
    },
    onError: (error) => {
      console.error(error);
      toast.error("Erro ao excluir categoria. Pode estar em uso.");
    },
  });

  const handleOpenDialog = (category?: Category) => {
    if (category) {
      setEditingCategory(category);
      setFormData({
        nome: category.nome,
        tipo: category.tipo as CategoryType,
        icone: category.icone || "Tag",
        cor: category.cor || "gray",
        ativo: category.ativo,
      });
    } else {
      setEditingCategory(null);
      const typeInfo = CATEGORY_TYPES.find(t => t.value === activeTab);
      setFormData({
        nome: "",
        tipo: activeTab,
        icone: "Tag",
        cor: typeInfo?.color || "gray",
        ativo: true,
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingCategory(null);
    setFormData({
      nome: "",
      tipo: "despesa",
      icone: "Tag",
      cor: "gray",
      ativo: true,
    });
  };

  const handleSubmit = () => {
    if (!formData.nome.trim()) {
      toast.error("Informe o nome da categoria");
      return;
    }

    saveMutation.mutate({
      ...formData,
      id: editingCategory?.id,
    });
  };

  const filteredCategories = categories.filter((c) => c.tipo === activeTab);

  const renderCategoryTable = (cats: Category[]) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12">Ícone</TableHead>
          <TableHead>Nome</TableHead>
          <TableHead className="w-24">Status</TableHead>
          <TableHead className="w-24 text-right">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cats.length === 0 ? (
          <TableRow>
            <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
              Nenhuma categoria cadastrada nesta aba
            </TableCell>
          </TableRow>
        ) : (
          cats.map((cat) => {
            const IconComponent = getIconComponent(cat.icone);
            const colorClass = getColorClass(cat.cor);
            return (
              <TableRow key={cat.id}>
                <TableCell>
                  <div className={`w-8 h-8 rounded-full ${colorClass} flex items-center justify-center`}>
                    <IconComponent className="h-4 w-4 text-white" />
                  </div>
                </TableCell>
                <TableCell className="font-medium">{cat.nome}</TableCell>
                <TableCell>
                  <Badge variant={cat.ativo ? "default" : "secondary"}>
                    {cat.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenDialog(cat)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Esta ação não pode ser desfeita. A categoria só pode
                            ser excluída se não estiver sendo usada em nenhuma
                            transação.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => deleteMutation.mutate(cat.id)}
                          >
                            Excluir
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </TableCell>
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="space-y-4">
      <Tabs value={mainTab} onValueChange={setMainTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="categorias">Categorias</TabsTrigger>
          <TabsTrigger value="regras" className="gap-2">
            <Settings2 className="h-4 w-4" />
            Regras de Categorização
          </TabsTrigger>
          <TabsTrigger value="destinatarios" className="gap-2">
            <Users className="h-4 w-4" />
            Destinatários
          </TabsTrigger>
        </TabsList>

        <TabsContent value="categorias">
          <div className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <CardTitle className="text-lg font-medium">
                  Categorias Financeiras
                </CardTitle>
                <Button onClick={() => handleOpenDialog()}>
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Categoria
                </Button>
              </CardHeader>
              <CardContent>
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as CategoryType)}>
                  <TabsList className="mb-4">
                    {CATEGORY_TYPES.map(ct => (
                      <TabsTrigger key={ct.value} value={ct.value} className="gap-2">
                        {ct.value === 'despesa' && <TrendingDown className="h-4 w-4" />}
                        {ct.value === 'receita' && <TrendingUp className="h-4 w-4" />}
                        {ct.value === 'entrada' && <TrendingUp className="h-4 w-4" />}
                        {ct.value === 'saida' && <TrendingDown className="h-4 w-4" />}
                        {ct.value === 'contabil' && <FileText className="h-4 w-4" />}
                        {ct.label} ({categories.filter(c => c.tipo === ct.value).length})
                      </TabsTrigger>
                    ))}
                  </TabsList>

                  {CATEGORY_TYPES.map(ct => (
                    <TabsContent key={ct.value} value={ct.value}>
                      {isLoading ? (
                        <p className="text-muted-foreground py-4">Carregando...</p>
                      ) : (
                        renderCategoryTable(categories.filter(c => c.tipo === ct.value))
                      )}
                    </TabsContent>
                  ))}
                </Tabs>
              </CardContent>
            </Card>

      {/* Dialog de criação/edição */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? "Editar Categoria" : "Nova Categoria"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome da Categoria *</Label>
              <Input
                value={formData.nome}
                onChange={(e) =>
                  setFormData({ ...formData, nome: e.target.value })
                }
                placeholder="Ex: Aluguel, Vendas, Salários..."
              />
            </div>

            <div className="space-y-2">
              <Label>Tipo *</Label>
              <Select
                value={formData.tipo}
                onValueChange={(v) => {
                  const typeInfo = CATEGORY_TYPES.find(t => t.value === v);
                  setFormData({
                    ...formData,
                    tipo: v as CategoryType,
                    cor: typeInfo?.color || "gray",
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_TYPES.map(ct => (
                    <SelectItem key={ct.value} value={ct.value}>{ct.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Ícone</Label>
              <div className="grid grid-cols-10 gap-1">
                {ICONS.map((icon) => {
                  const IconComp = icon.component;
                  return (
                    <Button
                      key={icon.name}
                      type="button"
                      variant={formData.icone === icon.name ? "default" : "outline"}
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setFormData({ ...formData, icone: icon.name })}
                      title={icon.label}
                    >
                      <IconComp className="h-4 w-4" />
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex gap-2">
                {COLORS.map((color) => (
                  <button
                    key={color.name}
                    type="button"
                    className={`w-8 h-8 rounded-full ${color.class} ${
                      formData.cor === color.name
                        ? "ring-2 ring-offset-2 ring-primary"
                        : ""
                    }`}
                    onClick={() => setFormData({ ...formData, cor: color.name })}
                    title={color.label}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Label>Categoria Ativa</Label>
              <Switch
                checked={formData.ativo}
                onCheckedChange={(v) => setFormData({ ...formData, ativo: v })}
              />
            </div>

            {/* Preview */}
            <div className="pt-4 border-t">
              <Label className="text-muted-foreground text-sm">Preview:</Label>
              <div className="flex items-center gap-3 mt-2">
                <div
                  className={`w-10 h-10 rounded-full ${getColorClass(formData.cor)} flex items-center justify-center`}
                >
                  {(() => {
                    const Icon = getIconComponent(formData.icone);
                    return <Icon className="h-5 w-5 text-white" />;
                  })()}
                </div>
                <div>
                  <p className="font-medium">
                    {formData.nome || "Nome da categoria"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {CATEGORY_TYPES.find(t => t.value === formData.tipo)?.label || formData.tipo}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
        </TabsContent>

        <TabsContent value="regras">
          <RegrasCategorizacaoTab />
        </TabsContent>

        <TabsContent value="destinatarios">
          <DestinatariosTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CategoriasTab;
