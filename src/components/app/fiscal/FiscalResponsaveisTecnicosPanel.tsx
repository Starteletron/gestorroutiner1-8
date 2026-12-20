import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Copy, Loader2, Mail, MapPin, Phone, Star, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useCompanyResponsaveisTecnicos } from "@/hooks/useResponsaveisTecnicos";
import {
  crcLabel,
  enderecoProfissional,
  formatCpf,
  formatDateBr,
  formatPhone,
  type CompanyResponsavelLink,
} from "@/lib/responsaveis-tecnicos";

async function copy(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copiado!`);
  } catch {
    toast.error("Não foi possível copiar.");
  }
}

/** Painel "Responsáveis Técnicos da Empresa" exibido no topo do módulo Fiscal. */
export function FiscalResponsaveisTecnicosPanel({ companyId }: { companyId: string }) {
  const { data: links = [], isLoading } = useCompanyResponsaveisTecnicos(companyId);
  const [selected, setSelected] = useState<CompanyResponsavelLink | null>(null);

  return (
    <section aria-label="Responsáveis Técnicos da Empresa" className="flex h-full flex-col rounded-lg border border-primary/20 bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <UserRound className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Responsáveis Técnicos da Empresa</h2>
        {links.length > 0 && (
          <Badge variant="outline" className="ml-auto text-xs">{links.length} vinculado(s)</Badge>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando responsáveis técnicos…
        </div>
      ) : links.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum responsável técnico vinculado a esta empresa.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {links.map((link) => {
            const r = link.responsavel;
            if (!r) return null;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => setSelected(link)}
                className="group rounded-lg border border-border bg-background/60 p-3 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{r.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      {link.funcao || r.cargo || "Responsável técnico"}
                    </p>
                  </div>
                  {link.principal ? (
                    <Badge className="shrink-0 border-primary/30 bg-primary/15 text-primary" variant="outline">
                      <Star className="mr-1 h-3 w-3" /> Principal
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="shrink-0 text-xs">Secundário</Badge>
                  )}
                </div>
                <dl className="mt-2 space-y-1 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">CPF:</span>
                    <span className="font-medium tabular-nums">{formatCpf(r.cpf)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">CRC:</span>
                    <span className="font-medium">{crcLabel(r)}</span>
                  </div>
                  {r.email && (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mail className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{r.email}</span>
                    </div>
                  )}
                  {(r.celular || r.telefone) && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span>{formatPhone(r.celular || r.telefone || "")}</span>
                    </div>
                  )}
                  {enderecoProfissional(r) && (
                    <div className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="line-clamp-2">{enderecoProfissional(r)}</span>
                    </div>
                  )}
                </dl>
                {!r.ativo && (
                  <Badge variant="secondary" className="mt-2 text-[10px]">Cadastro inativo</Badge>
                )}
              </button>
            );
          })}
        </div>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{selected?.responsavel?.nome}</SheetTitle>
            <SheetDescription>
              {selected?.principal ? "Responsável técnico principal" : "Responsável técnico secundário"}
              {selected?.funcao ? ` · ${selected.funcao}` : ""}
            </SheetDescription>
          </SheetHeader>
          {selected?.responsavel && (
            <div className="mt-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <Field label="CPF" value={formatCpf(selected.responsavel.cpf)} onCopy={() => copy(formatCpf(selected.responsavel!.cpf), "CPF")} />
                <Field label="Nascimento" value={formatDateBr(selected.responsavel.data_nascimento) || "—"} />
                <Field label="CRC" value={crcLabel(selected.responsavel)} />
                <Field label="Categoria" value={selected.responsavel.crc_categoria || "—"} />
                <Field label="Situação do registro" value={selected.responsavel.crc_situacao} />
                <Field label="Cargo/função" value={selected.funcao || selected.responsavel.cargo || "—"} />
                <Field label="E-mail profissional" value={selected.responsavel.email || "—"} onCopy={selected.responsavel.email ? () => copy(selected.responsavel!.email!, "E-mail") : undefined} />
                <Field label="Telefone" value={formatPhone(selected.responsavel.telefone || "") || "—"} />
                <Field label="Celular/WhatsApp" value={formatPhone(selected.responsavel.celular || "") || "—"} onCopy={selected.responsavel.celular ? () => copy(formatPhone(selected.responsavel!.celular!), "Celular") : undefined} />
                <Field label="Cadastro" value={selected.responsavel.ativo ? "Ativo" : "Inativo"} />
              </div>
              <Field label="Endereço profissional" value={enderecoProfissional(selected.responsavel) || "—"} />
              {selected.responsavel.observacoes && (
                <Field label="Observações" value={selected.responsavel.observacoes} />
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

function Field({ label, value, onCopy }: { label: string; value: string; onCopy?: () => void }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex items-center gap-1">
        <p className="font-medium break-words">{value}</p>
        {onCopy && value && value !== "—" && (
          <Button variant="ghost" size="icon" className="h-5 w-5 shrink-0" onClick={onCopy} title="Copiar">
            <Copy className="h-3 w-3" />
          </Button>
        )}
      </div>
    </div>
  );
}
