import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Key, Plus, Copy, Trash2, Loader2, Check, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ApiDocsSection } from "./ApiDocsSection";

interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  is_active: boolean;
  permissions: string[];
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

const generateApiKey = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let key = 'alr_';
  for (let i = 0; i < 48; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
};

const hashApiKey = (key: string) => {
  // Simple MD5 simulation - in production this is done server-side
  // The actual hash is computed by the database function
  return key; // Return raw for now, DB will hash it
};

export const ApiKeysManagement = () => {
  const { tenant } = useTenant();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Fetch API keys
  const { data: apiKeys = [], isLoading } = useQuery({
    queryKey: ["api-keys", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await (supabase
        .from("api_keys" as any)
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false }) as any);
      
      if (error) throw error;
      return (data || []) as ApiKey[];
    },
    enabled: !!tenant?.id,
  });

  // Create API key mutation
  const createMutation = useMutation({
    mutationFn: async (name: string) => {
      if (!tenant?.id || !user?.id) throw new Error("Não autorizado");
      
      const newKey = generateApiKey();
      const keyPrefix = newKey.substring(0, 8);
      
      // Get the hash from the database function
      const { data: hashData, error: hashError } = await supabase
        .rpc("hash_api_key" as any, { api_key: newKey });
      
      if (hashError) throw hashError;
      
      const { error } = await (supabase
        .from("api_keys" as any)
        .insert({
          tenant_id: tenant.id,
          name,
          key_hash: hashData,
          key_prefix: keyPrefix,
          permissions: ["read"],
          created_by: user.id,
        }) as any);
      
      if (error) throw error;
      return newKey;
    },
    onSuccess: (key) => {
      setGeneratedKey(key);
      queryClient.invalidateQueries({ queryKey: ["api-keys", tenant?.id] });
      toast.success("Chave de API criada com sucesso!");
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao criar chave de API");
    },
  });

  // Toggle API key status
  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await (supabase
        .from("api_keys" as any)
        .update({ is_active: isActive })
        .eq("id", id) as any);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["api-keys", tenant?.id] });
      toast.success("Status da chave atualizado!");
    },
    onError: () => {
      toast.error("Erro ao atualizar status");
    },
  });

  // Delete API key
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase
        .from("api_keys" as any)
        .delete()
        .eq("id", id) as any);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["api-keys", tenant?.id] });
      toast.success("Chave de API removida!");
    },
    onError: () => {
      toast.error("Erro ao remover chave");
    },
  });

  const handleCreateKey = () => {
    if (!newKeyName.trim()) {
      toast.error("Digite um nome para a chave");
      return;
    }
    createMutation.mutate(newKeyName);
  };

  const handleCopyKey = () => {
    if (generatedKey) {
      navigator.clipboard.writeText(generatedKey);
      setCopiedKey(true);
      toast.success("Chave copiada para a área de transferência!");
      setTimeout(() => setCopiedKey(false), 2000);
    }
  };

  const handleCloseCreate = () => {
    setIsCreateOpen(false);
    setNewKeyName("");
    setGeneratedKey(null);
    setCopiedKey(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Chaves de API
              </CardTitle>
              <CardDescription>
                Gerencie chaves de acesso para integração externa com o sistema
              </CardDescription>
            </div>
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button className="btn-gold gap-2">
                  <Plus className="h-4 w-4" />
                  Nova Chave
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Criar Nova Chave de API</DialogTitle>
                  <DialogDescription>
                    A chave será exibida apenas uma vez. Guarde-a em local seguro.
                  </DialogDescription>
                </DialogHeader>
                
                {!generatedKey ? (
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label htmlFor="keyName">Nome da Chave</Label>
                      <Input
                        id="keyName"
                        placeholder="Ex: Integração ERP, Sistema Externo..."
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={handleCloseCreate}>
                        Cancelar
                      </Button>
                      <Button 
                        className="btn-gold"
                        onClick={handleCreateKey}
                        disabled={createMutation.isPending}
                      >
                        {createMutation.isPending && (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        )}
                        Gerar Chave
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 pt-4">
                    <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                      <div className="flex items-start gap-2 mb-3">
                        <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0" />
                        <p className="text-sm text-amber-800 dark:text-amber-200">
                          <strong>Importante:</strong> Esta chave não será exibida novamente. 
                          Copie e guarde-a em local seguro.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 bg-white dark:bg-gray-900 p-2 rounded text-xs font-mono break-all">
                          {generatedKey}
                        </code>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={handleCopyKey}
                          className="flex-shrink-0"
                        >
                          {copiedKey ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button onClick={handleCloseCreate}>
                        Fechar
                      </Button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {apiKeys.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Key className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Nenhuma chave de API cadastrada</p>
              <p className="text-sm">Crie uma chave para começar a integrar sistemas externos</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Prefixo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Último Uso</TableHead>
                  <TableHead>Criada em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell>
                      <code className="bg-muted px-2 py-1 rounded text-xs">
                        {key.key_prefix}...
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={key.is_active}
                          onCheckedChange={(checked) => 
                            toggleMutation.mutate({ id: key.id, isActive: checked })
                          }
                        />
                        <Badge variant={key.is_active ? "default" : "secondary"}>
                          {key.is_active ? "Ativa" : "Inativa"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {key.last_used_at 
                        ? format(new Date(key.last_used_at), "dd/MM/yyyy HH:mm", { locale: ptBR })
                        : "Nunca"
                      }
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(key.created_at), "dd/MM/yyyy", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-right">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remover Chave de API</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta ação não pode ser desfeita. Sistemas que utilizam esta chave 
                              perderão acesso imediatamente.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              onClick={() => deleteMutation.mutate(key.id)}
                            >
                              Remover
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Documentation Card */}
      <ApiDocsSection />
    </div>
  );
};
