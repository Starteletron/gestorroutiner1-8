import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Trash2, Loader2, Image, GripVertical, Pencil } from "lucide-react";

interface PartnerLogo {
  id: string;
  nome_empresa: string;
  logo_url: string;
  ordem: number;
  ativo: boolean;
}

export function PartnerLogosManager() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingLogo, setEditingLogo] = useState<PartnerLogo | null>(null);
  const [nomeEmpresa, setNomeEmpresa] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Fetch logos
  const { data: logos, isLoading } = useQuery({
    queryKey: ["partner-logos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_logos")
        .select("*")
        .order("ordem", { ascending: true });
      
      if (error) throw error;
      return data as PartnerLogo[];
    },
  });

  // Add/Update logo mutation
  const saveMutation = useMutation({
    mutationFn: async ({ nome, file, logoId }: { nome: string; file?: File; logoId?: string }) => {
      let logoUrl = editingLogo?.logo_url || "";

      // Upload file if provided
      if (file) {
        const fileExt = file.name.split(".").pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from("partner-logos")
          .upload(fileName, file);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from("partner-logos")
          .getPublicUrl(fileName);

        logoUrl = urlData.publicUrl;

        // Delete old file if updating
        if (editingLogo?.logo_url) {
          const oldFileName = editingLogo.logo_url.split("/").pop();
          if (oldFileName) {
            await supabase.storage.from("partner-logos").remove([oldFileName]);
          }
        }
      }

      if (logoId) {
        // Update existing
        const { error } = await supabase
          .from("partner_logos")
          .update({
            nome_empresa: nome,
            logo_url: logoUrl,
          })
          .eq("id", logoId);

        if (error) throw error;
      } else {
        // Insert new
        const maxOrdem = logos?.length ? Math.max(...logos.map(l => l.ordem)) + 1 : 0;
        
        const { error } = await supabase
          .from("partner_logos")
          .insert({
            nome_empresa: nome,
            logo_url: logoUrl,
            ordem: maxOrdem,
            tenant_id: profile?.tenant_id,
            created_by: profile?.id,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingLogo ? "Logo atualizada!" : "Logo adicionada!");
      queryClient.invalidateQueries({ queryKey: ["partner-logos"] });
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao salvar logo");
    },
  });

  // Delete logo mutation
  const deleteMutation = useMutation({
    mutationFn: async (logo: PartnerLogo) => {
      // Delete from storage
      const fileName = logo.logo_url.split("/").pop();
      if (fileName) {
        await supabase.storage.from("partner-logos").remove([fileName]);
      }

      // Delete from database
      const { error } = await supabase
        .from("partner_logos")
        .delete()
        .eq("id", logo.id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Logo removida!");
      queryClient.invalidateQueries({ queryKey: ["partner-logos"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao remover logo");
    },
  });

  // Toggle active mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase
        .from("partner_logos")
        .update({ ativo })
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner-logos"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar status");
    },
  });

  const resetForm = () => {
    setNomeEmpresa("");
    setSelectedFile(null);
    setEditingLogo(null);
    setIsDialogOpen(false);
  };

  const handleSubmit = async () => {
    if (!nomeEmpresa.trim()) {
      toast.error("Nome da empresa é obrigatório");
      return;
    }

    if (!editingLogo && !selectedFile) {
      toast.error("Selecione uma imagem para a logo");
      return;
    }

    setIsUploading(true);
    await saveMutation.mutateAsync({
      nome: nomeEmpresa,
      file: selectedFile || undefined,
      logoId: editingLogo?.id,
    });
    setIsUploading(false);
  };

  const handleEdit = (logo: PartnerLogo) => {
    setEditingLogo(logo);
    setNomeEmpresa(logo.nome_empresa);
    setSelectedFile(null);
    setIsDialogOpen(true);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Image className="h-5 w-5" />
              Logos de Parceiros
            </CardTitle>
            <CardDescription>
              Gerencie as logos das empresas que aparecem no site
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
            if (!open) resetForm();
            setIsDialogOpen(open);
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Adicionar Logo
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingLogo ? "Editar Logo" : "Nova Logo de Parceiro"}
                </DialogTitle>
                <DialogDescription>
                  {editingLogo 
                    ? "Atualize as informações da logo" 
                    : "Adicione uma logo para exibir na seção de clientes do site"
                  }
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="nome">Nome da Empresa</Label>
                  <Input
                    id="nome"
                    placeholder="Ex: Empresa XYZ"
                    value={nomeEmpresa}
                    onChange={(e) => setNomeEmpresa(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo">Logo (PNG, JPG ou JPEG)</Label>
                  <Input
                    id="logo"
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                  {editingLogo && !selectedFile && (
                    <p className="text-xs text-muted-foreground">
                      Deixe em branco para manter a logo atual
                    </p>
                  )}
                </div>
                {(selectedFile || editingLogo?.logo_url) && (
                  <div className="border rounded-lg p-4 bg-muted/30">
                    <p className="text-sm text-muted-foreground mb-2">Preview:</p>
                    <div className="h-24 flex items-center justify-center">
                      <img
                        src={selectedFile ? URL.createObjectURL(selectedFile) : editingLogo?.logo_url}
                        alt="Preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={resetForm}>
                    Cancelar
                  </Button>
                  <Button onClick={handleSubmit} disabled={isUploading}>
                    {isUploading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    {editingLogo ? "Salvar" : "Adicionar"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : logos?.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Image className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>Nenhuma logo cadastrada ainda</p>
            <p className="text-sm">Clique em "Adicionar Logo" para começar</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12"></TableHead>
                <TableHead className="w-20">Logo</TableHead>
                <TableHead>Empresa</TableHead>
                <TableHead className="w-24">Ativo</TableHead>
                <TableHead className="w-24">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logos?.map((logo) => (
                <TableRow key={logo.id}>
                  <TableCell>
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                  </TableCell>
                  <TableCell>
                    <div className="h-12 w-12 rounded-lg border bg-muted/30 flex items-center justify-center p-1">
                      <img
                        src={logo.logo_url}
                        alt={logo.nome_empresa}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{logo.nome_empresa}</TableCell>
                  <TableCell>
                    <Switch
                      checked={logo.ativo}
                      onCheckedChange={(checked) => 
                        toggleActiveMutation.mutate({ id: logo.id, ativo: checked })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEdit(logo)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (confirm("Remover esta logo?")) {
                            deleteMutation.mutate(logo);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
