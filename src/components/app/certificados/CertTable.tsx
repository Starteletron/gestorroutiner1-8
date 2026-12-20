import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Pencil, Eye, History, RefreshCw, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CERT_STATUS_LABEL, certTypeLabel, daysLabel, formatCnpj, formatCurrency, formatDateBr,
  type CertStatus,
} from "@/lib/certificados";

export interface CertRowView {
  companyId: string;
  name: string;
  fantasia: string | null;
  cnpj: string | null;
  tipo: string | null;
  valor: number | null;
  emissao: string | null;
  vencimento: string | null;
  dias: number | null;
  status: CertStatus;
  responsavel: string | null;
  hasFile: boolean;
}

const STATUS_BADGE: Record<CertStatus, string> = {
  valido: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  vence_breve: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  vencido: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30",
  sem_certificado: "bg-muted text-muted-foreground border-border",
};

const DAYS_CLASS: Record<CertStatus, string> = {
  valido: "text-emerald-600 dark:text-emerald-400",
  vence_breve: "text-amber-600 dark:text-amber-400 font-semibold",
  vencido: "text-red-600 dark:text-red-400 font-semibold",
  sem_certificado: "text-muted-foreground",
};

export function CertTable({
  rows,
  onEdit,
  onView,
  onHistory,
  onRenew,
  onOpenCompany,
}: {
  rows: CertRowView[];
  onEdit: (companyId: string) => void;
  onView: (companyId: string) => void;
  onHistory: (companyId: string) => void;
  onRenew: (companyId: string) => void;
  onOpenCompany: (companyId: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
        <Building2 className="h-10 w-10 text-muted-foreground/50" />
        <p className="font-medium text-foreground">Nenhum certificado encontrado</p>
        <p className="text-sm text-muted-foreground">Ajuste os filtros ou cadastre um certificado para uma empresa.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="min-w-[220px]">Empresa</TableHead>
            <TableHead className="hidden md:table-cell">CNPJ</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead className="hidden lg:table-cell text-right">Valor</TableHead>
            <TableHead className="hidden xl:table-cell">Emissão</TableHead>
            <TableHead>Vencimento</TableHead>
            <TableHead>Dias restantes</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.companyId} className="hover:bg-muted/50">
              <TableCell>
                <button type="button" onClick={() => onOpenCompany(r.companyId)} className="text-left group">
                  <p className="font-medium text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                    {r.name}
                  </p>
                  {r.fantasia && <p className="text-xs text-muted-foreground">{r.fantasia}</p>}
                  {r.responsavel && <p className="text-[11px] text-muted-foreground">RT: {r.responsavel}</p>}
                </button>
              </TableCell>
              <TableCell className="hidden md:table-cell text-sm text-muted-foreground tabular-nums">
                {formatCnpj(r.cnpj)}
              </TableCell>
              <TableCell className="text-sm">{certTypeLabel(r.tipo)}</TableCell>
              <TableCell className="hidden lg:table-cell text-right text-sm tabular-nums">
                {formatCurrency(r.valor)}
              </TableCell>
              <TableCell className="hidden xl:table-cell text-sm text-muted-foreground tabular-nums">
                {formatDateBr(r.emissao)}
              </TableCell>
              <TableCell className="text-sm tabular-nums">{formatDateBr(r.vencimento)}</TableCell>
              <TableCell className={cn("text-sm tabular-nums", DAYS_CLASS[r.status])}>
                {daysLabel(r.dias)}
              </TableCell>
              <TableCell>
                <Badge variant="outline" className={cn("font-medium", STATUS_BADGE[r.status])}>
                  {CERT_STATUS_LABEL[r.status]}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onView(r.companyId)}>
                      <Eye className="mr-2 h-4 w-4" /> Visualizar detalhes
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onEdit(r.companyId)}>
                      <Pencil className="mr-2 h-4 w-4" /> Editar certificado
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onRenew(r.companyId)}>
                      <RefreshCw className="mr-2 h-4 w-4" /> Renovar / substituir
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onHistory(r.companyId)}>
                      <History className="mr-2 h-4 w-4" /> Histórico de alterações
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
