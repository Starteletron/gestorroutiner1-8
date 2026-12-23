import { useState } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Save, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
import { useTenant } from "@/contexts/TenantContext";
import {
  removeOfficeSpedyKey,
  saveOfficeSpedyKey,
  useInvalidateOfficeSpedyCredentials,
  useOfficeSpedyCredentialsStatus,
  type SpedyEnv,
} from "@/hooks/useOfficeSpedyCredentials";

const ENVS: Array<{ id: SpedyEnv; label: string; apiUrl: string; where: string }> = [
  {
    id: "production",
    label: "Produção",
    apiUrl: "https://api.spedy.com.br/v1",
    where: "Painel da Spedy em Produção › Perfil › Credenciais da API (ou Configurações › API)",
  },
  {
    id: "sandbox",
    label: "Homologação (Teste)",
    apiUrl: "https://sandbox-api.spedy.com.br/v1",
    where: "Painel da Spedy em Homologação (Sandbox) › Perfil › Credenciais da API (ou Configurações › API)",
  },
];

function formatDateTime(value?: string | null) {
  if (!value) return null;
  try {
    return new Date(value).toLocaleString("pt-BR");
  } catch {
    return null;
  }
}

/**
 * Configuração da chave da conta Spedy do escritório (por ambiente).
 * Essa é a chave "mestre" usada pelo sistema para criar e consultar empresas na Spedy.
 */
export function OfficeSpedyCredentialsCard() {
  const { tenant } = useTenant();
  const invalidate = useInvalidateOfficeSpedyCredentials();
  const { data: status = [], isLoading, error } = useOfficeSpedyCredentialsStatus(tenant?.id);

  const [inputs, setInputs] = useState<Record<SpedyEnv, string>>({ production: "", sandbox: "" });
  const [show, setShow] = useState<Record<SpedyEnv, boolean>>({ production: false, sandbox: false });
  const [saving, setSaving] = useState<SpedyEnv | null>(null);
  const [removing, setRemoving] = useState<SpedyEnv | null>(null);

  const statusOf = (env: SpedyEnv) => status.find((s) => s.environment === env);

  async function handleSave(env: SpedyEnv) {
    if (!tenant?.id) return toast.error("Escritório não identificado. Faça login novamente.");
    setSaving(env);
    try {
      await saveOfficeSpedyKey(tenant.id, env, inputs[env]);
      setInputs((prev) => ({ ...prev, [env]: "" }));
      invalidate(tenant.id);
      toast.success(`Chave da conta Spedy (${env === "production" ? "Produção" : "Homologação"}) salva`);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível salvar a chave", { duration: 10000 });
    } finally {
      setSaving(null);
    }
  }

  async function handleRemove(env: SpedyEnv) {
    if (!tenant?.id) return;
    setRemoving(env);
    try {
      await removeOfficeSpedyKey(tenant.id, env);
      invalidate(tenant.id);
      toast.success(`Chave da conta Spedy (${env === "production" ? "Produção" : "Homologação"}) removida`);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível remover a chave", { duration: 10000 });
    } finally {
      setRemoving(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" /> Chave da conta Spedy (escritório)
        </CardTitle>
        <CardDescription>
          Chave principal da conta Spedy do escritório, usada para criar e consultar empresas. É uma chave por ambiente
          (Produção e Homologação) e vale para todas as empresas do escritório.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!tenant?.id && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Não foi possível identificar o escritório do usuário logado.</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Falha ao consultar o status das chaves: {(error as Error).message}</span>
          </div>
        )}

        {/* Passo a passo */}
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> Como obter e configurar a chave
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Acesse o painel da Spedy no ambiente desejado e abra <strong>Perfil › Credenciais da API</strong> (também
              disponível em <strong>Configurações › API</strong>).
            </li>
            <li>
              Gere (ou copie) a <strong>chave da conta</strong> — ela é diferente para Produção e para Homologação.
            </li>
            <li>
              Cole a chave no campo do ambiente correspondente abaixo e clique em <strong>Salvar</strong>.
            </li>
            <li>
              Depois, em <strong>Empresas › [empresa] › Configurações › Finanças › Emissão Fiscal</strong>, escolha o
              ambiente e clique em <strong>Validar Conexão</strong> / <strong>Criar Empresa na Spedy</strong>.
            </li>
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            A chave é criptografada no banco e nunca é exibida novamente depois de salva. Para trocar, basta colar uma
            nova chave e salvar.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Verificando chaves configuradas…
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {ENVS.map((env) => {
              const st = statusOf(env.id);
              const configured = !!st?.configured;
              const updated = formatDateTime(st?.updated_at);
              return (
                <div key={env.id} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-sm font-semibold">Chave da conta — {env.label}</Label>
                    {configured ? (
                      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                        <CheckCircle2 className="mr-1 h-3 w-3" /> Configurada
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Não configurada
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {env.where} · <span className="font-mono">{env.apiUrl}</span>
                  </p>
                  {configured && updated && (
                    <p className="text-xs text-muted-foreground">Última atualização: {updated}</p>
                  )}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={show[env.id] ? "text" : "password"}
                        value={inputs[env.id]}
                        placeholder={configured ? "Digite uma nova chave para substituir" : `Cole aqui a chave de ${env.label}`}
                        onChange={(e) => setInputs((prev) => ({ ...prev, [env.id]: e.target.value }))}
                        className="pr-10"
                        autoComplete="off"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3"
                        onClick={() => setShow((prev) => ({ ...prev, [env.id]: !prev[env.id] }))}
                        aria-label={show[env.id] ? "Ocultar chave" : "Mostrar chave"}
                      >
                        {show[env.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    <Button
                      onClick={() => handleSave(env.id)}
                      disabled={saving !== null || removing !== null || !inputs[env.id].trim()}
                    >
                      {saving === env.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      <span className="ml-1">Salvar</span>
                    </Button>
                  </div>
                  {configured && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" disabled={removing !== null}>
                          {removing === env.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
                          Remover chave de {env.label}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Remover a chave da conta ({env.label})?</AlertDialogTitle>
                          <AlertDialogDescription>
                            As empresas que usam a chave do escritório neste ambiente deixarão de conseguir criar ou
                            consultar cadastros na Spedy até que uma nova chave seja configurada.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => handleRemove(env.id)}
                          >
                            Remover
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <Separator />
        <p className="text-xs text-muted-foreground">
          Dica: a Spedy recusa a chave com erro de autorização (HTTP 401) quando ela é de Homologação e o ambiente da
          empresa está em Produção (ou o contrário). Se isso acontecer, confira se a chave salva aqui é do mesmo
          ambiente selecionado na empresa.
        </p>
      </CardContent>
    </Card>
  );
}
