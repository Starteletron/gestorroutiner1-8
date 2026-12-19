import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Building2, Eye, Loader2, Pencil, Plus, Power, Search, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import {
  friendlyResponsavelError,
  useDeleteResponsavelTecnico,
  useResponsavelCompanyLinks,
  useResponsaveisTecnicos,
  useToggleResponsavelAtivo,
  type ResponsavelComVinculos,
} from "@/hooks/useResponsaveisTecnicos";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { ResponsavelEmpresasDialog } from "./ResponsavelEmpresasDialog";
import {
  crcLabel,
  enderecoProfissional,
  formatCpf,
  formatDateBr,
  formatPhone,
} from "@/lib/responsaveis-tecnicos";
import { ResponsavelTecnicoFormDialog } from "./ResponsavelTecnicoFormDialog";

export function ResponsaveisTecnicosManager() {
  const { data: responsaveis = [], isLoading, error } = useResponsaveisTecnicos();
  const toggleAtivo = useToggleResponsavelAtivo();
  const remove = useDeleteResponsavelTecnico();

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ResponsavelComVinculos | null>(null);
  const [viewing, setViewing] = useState<ResponsavelComVinculos | null>(null);
  const [deleting, setDeleting] = useState<ResponsavelComVinculos | null>(null);
  const [linking, setLinking] = useState<ResponsavelComVinculos | null>(null);
  const { nameOf } = useOfficeCompanies();
  const { data: viewingLinks = [] } = useResponsavelCompanyLinks(viewing?.id);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return responsaveis;
    return responsaveis.filter((r) =>
      [r.nome, r.cpf, r.crc_numero, r.email, r.cargo].some((v) => (v || "").toLowerCase().includes(q)),
    );
  }, [responsaveis, search]);

  const handleToggle = async (r: ResponsavelComVinculos) => {
    try {
      await toggleAtivo.mutateAsync({ id: r.id, ativo: !r.ativo });
      toast.success(r.ativo ? "Responsável técnico inativado." : "Responsável técnico reativado.");
    } catch (e: any) {
      toast.error(friendlyResponsavelError(e));
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success("Responsável técnico excluído.");
      setDeleting(null);
    } catch (e: any) {
      toast.error(friendlyResponsavelError(e));
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="h-5 w-5" />
            Responsáveis Técnicos
          </CardTitle>
          <CardDescription>
            Cadastro central dos contadores do escritório. Vincule-os às empresas na aba Responsabilidade Técnica de cada cadastro.
          </CardDescription>
        </div>
        <Button className="btn-gold shrink-0" onClick={() => { setEditing(null); setFormOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" />
          Novo Responsável Técnico
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por nome, CPF, CRC ou e-mail..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : error ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            {friendlyResponsavelError(error)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-md border border-dashed py-10 text-center text-sm text-muted-foreground">
            {responsaveis.length === 0
              ? "Nenhum responsável técnico cadastrado. Clique em “Novo Responsável Técnico” para começar."
              : "Nenhum responsável técnico encontrado para a busca."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>CPF</TableHead>
                  <TableHead>CRC</TableHead>
                  <TableHead className="text-center">Empresas</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.nome}</div>
                      {r.cargo && <div className="text-xs text-muted-foreground">{r.cargo}</div>}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatCpf(r.cpf)}</TableCell>
                    <TableCell className="tabular-nums">{crcLabel(r)}</TableCell>
                    <TableCell className="text-center tabular-nums">{r.empresas_vinculadas}</TableCell>
                    <TableCell className="max-w-[220px] truncate">{r.email || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={r.ativo ? "default" : "secondary"} className={r.ativo ? "bg-green-600 hover:bg-green-600" : ""}>
                        {r.ativo ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" title="Visualizar" onClick={() => setViewing(r)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" title="Editar" onClick={() => { setEditing(r); setFormOpen(true); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" title="Empresas vinculadas" onClick={() => setLinking(r)}>
                          <Building2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" title={r.ativo ? "Inativar" : "Ativar"} onClick={() => handleToggle(r)} disabled={toggleAtivo.isPending}>
                          <Power className={`h-4 w-4 ${r.ativo ? "text-amber-600" : "text-green-600"}`} />
                        </Button>
                        <Button variant="ghost" size="icon" title="Excluir" onClick={() => setDeleting(r)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <ResponsavelTecnicoFormDialog open={formOpen} onOpenChange={setFormOpen} responsavel={editing} />

      <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{viewing?.nome}</SheetTitle>
            <SheetDescription>Dados completos do responsável técnico</SheetDescription>
          </SheetHeader>
          {viewing && (
            <div className="mt-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <Info label="CPF" value={formatCpf(viewing.cpf)} />
                <Info label="Nascimento" value={formatDateBr(viewing.data_nascimento) || "—"} />
                <Info label="CRC" value={crcLabel(viewing)} />
                <Info label="Categoria" value={viewing.crc_categoria || "—"} />
                <Info label="Situação do registro" value={viewing.crc_situacao} />
                <Info label="Cadastro" value={viewing.ativo ? "Ativo" : "Inativo"} />
                <Info label="E-mail" value={viewing.email || "—"} />
                <Info label="Telefone" value={formatPhone(viewing.telefone || "") || "—"} />
                <Info label="Celular/WhatsApp" value={formatPhone(viewing.celular || "") || "—"} />
                <Info label="Cargo/função" value={viewing.cargo || "—"} />
                <Info label="Empresas vinculadas" value={String(viewing.empresas_vinculadas)} />
                <Info label="Cadastrado em" value={formatDateBr(viewing.created_at)} />
              </div>
              <Info label="Endereço profissional" value={enderecoProfissional(viewing) || "—"} />
              {viewing.observacoes && <Info label="Observações" value={viewing.observacoes} />}
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Empresas pelas quais é responsável</p>
                {viewingLinks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma empresa vinculada.</p>
                ) : (
                  <ul className="space-y-1">
                    {viewingLinks.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-sm">
                        <span className="truncate">{nameOf(l.company_id)}</span>
                        {l.principal && <Badge variant="outline" className="shrink-0 text-[10px]">Principal</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ResponsavelEmpresasDialog
        open={!!linking}
        onOpenChange={(o) => !o && setLinking(null)}
        responsavel={linking}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir responsável técnico?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.nome} será removido do cadastro e de todos os vínculos com empresas
              {deleting && deleting.empresas_vinculadas > 0 ? ` (${deleting.empresas_vinculadas} empresa(s))` : ""}. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium break-words">{value}</p>
    </div>
  );
}
