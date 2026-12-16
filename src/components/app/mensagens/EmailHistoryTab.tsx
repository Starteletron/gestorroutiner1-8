import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fetchAllPages, useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { EMAIL_SCOPE_LABEL, dateTimeBR, dayEndUtc, dayStartUtc, norm } from "@/lib/central-rules";
import { Empty, LoadError, Loading } from "./shared";

interface EmailRow { id: string; company_id: string; escopo: string | null; destinatarios: string[] | null; quantidade: number | null; enviado_em: string }

export function EmailHistoryTab({ from, to, company, q }: { from: string; to: string; company: string; q: string }) {
  const { nameOf, companies } = useOfficeCompanies();
  const emails = useQuery({
    queryKey: ["email-history", from, to, company],
    queryFn: () => fetchAllPages<EmailRow>((a, b) => {
      let qb = supabase.from("client_document_emails").select("id, company_id, escopo, destinatarios, quantidade, enviado_em")
        .gte("enviado_em", dayStartUtc(from)).lte("enviado_em", dayEndUtc(to));
      if (company) qb = qb.eq("company_id", company);
      return qb.order("enviado_em", { ascending: false }).order("id").range(a, b);
    }),
  });
  const rows = useMemo(() => {
    const term = norm(q).trim();
    return (emails.data ?? []).filter((e) => !term || norm(`${nameOf(e.company_id)} ${(e.destinatarios ?? []).join(" ")}`).includes(term));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emails.data, q, companies]);
  const docs = rows.reduce((s, r) => s + (r.quantidade ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">E-mails no período</p><p className="text-2xl font-bold" data-testid="email-total">{rows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Documentos enviados</p><p className="text-2xl font-bold" data-testid="email-docs">{docs}</p></CardContent></Card>
      </div>
      <Card>
        <CardContent className="p-0">
          {emails.isLoading ? <Loading /> : emails.error ? <LoadError error={emails.error} /> : !rows.length ? (
            <Empty text="Nenhum e-mail enviado para esses filtros." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Enviado em</TableHead><TableHead>Empresa</TableHead><TableHead>Assunto</TableHead>
                    <TableHead>Destinatários</TableHead><TableHead className="text-right">Documentos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap">{dateTimeBR(e.enviado_em)}</TableCell>
                      <TableCell className="max-w-[240px]"><span className="block truncate font-medium">{nameOf(e.company_id)}</span></TableCell>
                      <TableCell>{EMAIL_SCOPE_LABEL[e.escopo ?? ""] ?? e.escopo ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{(e.destinatarios ?? []).map((d) => <span key={d} className="block">{d}</span>)}</TableCell>
                      <TableCell className="text-right">{e.quantidade ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
