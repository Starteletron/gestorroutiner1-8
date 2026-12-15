import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { 
  Receipt, 
  Search, 
  ExternalLink, 
  DollarSign,
  FileText,
  TrendingUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from "lucide-react";

interface NotasEmitidasTabProps {
  companyId: string;
  competencia: string;
}

interface IssuedInvoice {
  id: string;
  protocol: string;
  subject: string;
  message: string;
  created_at: string;
  updated_at: string;
  invoice_url: string;
  tomador_name: string;
  valor: number;
  competencia: string;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

export default function NotasEmitidasTab({ companyId, competencia }: NotasEmitidasTabProps) {
  const { openMedia } = useMediaViewer();
  const [searchTerm, setSearchTerm] = usePersistentFilter("NotasEmitidasTab:searchTerm", "");
  const [sortField, setSortField] = usePersistentFilter<"tomador_name" | "protocol" | null>("NotasEmitidasTab:sortField", null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const toggleSort = (field: "tomador_name" | "protocol") => {
    if (sortField === field) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ field }: { field: "tomador_name" | "protocol" }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />;
    return sortDir === "asc" 
      ? <ArrowUp className="h-3 w-3 ml-1" /> 
      : <ArrowDown className="h-3 w-3 ml-1" />;
  };

  // Buscar notas emitidas
  const { data: issuedInvoices = [], isLoading } = useQuery({
    queryKey: ["issued-invoices-financeiro", companyId, competencia],
    queryFn: async () => {
      const { data: requests, error } = await supabase
        .from("client_requests")
        .select(`
          id,
          protocol,
          subject,
          message,
          attachment_url,
          created_at,
          updated_at,
          client_request_messages (
            id,
            message,
            attachment_url,
            attachment_type,
            created_at
          )
        `)
        .eq("company_id", companyId)
        .eq("category", "nota_fiscal_servico")
        .eq("status", "concluida")
        .order("updated_at", { ascending: false });

      if (error) throw error;

      // Map every concluded NFS-e request. We try to find the issued note
      // proof (link in chat, attachment in chat, or attachment on the
      // request itself) but we also list requests without proof so the
      // user can see they were fulfilled.
      const invoicesWithLinks = (requests || []).map((req) => {
        const messages = req.client_request_messages || [];

        // 1) HTTP link inside a message
        let invoiceUrl = "";
        const linkMessage = messages.find((msg: any) => {
          const text = msg.message?.toLowerCase() || "";
          return text.includes("http") || text.includes("www.");
        });
        if (linkMessage) {
          const urlMatch = linkMessage.message?.match(/(https?:\/\/[^\s]+)/);
          if (urlMatch) invoiceUrl = urlMatch[1];
        }

        // 2) Attachment uploaded inside a chat message (PDF/XML)
        if (!invoiceUrl) {
          const attachMessage = messages.find((msg: any) => msg.attachment_url);
          if (attachMessage) invoiceUrl = attachMessage.attachment_url;
        }

        // 3) Attachment on the request itself
        if (!invoiceUrl && req.attachment_url) {
          invoiceUrl = req.attachment_url;
        }

        // Extract tomador name from the original request message
        let tomadorName = "";
        const tomadorMatch = req.message?.match(/(?:Nome\/Razão Social|Tomador):\s*(.+?)(?:\n|$)/i);
        if (tomadorMatch) tomadorName = tomadorMatch[1].trim();

        // Extract service value
        let valorNota = 0;
        const valorMatch = req.message?.match(/Valor(?:\s+do\s+Serviço)?:\s*R?\$?\s*([\d.,]+)/i);
        if (valorMatch) {
          const valorStr = valorMatch[1].replace(/\./g, "").replace(",", ".");
          valorNota = parseFloat(valorStr) || 0;
        }

        // Use updated_at when concluded; fall back to created_at
        const refDate = req.updated_at || req.created_at;
        const reqCompetencia = format(parseISO(refDate), "yyyy-MM");

        return {
          id: req.id,
          protocol: req.protocol,
          subject: req.subject,
          message: req.message,
          created_at: req.created_at,
          updated_at: req.updated_at,
          invoice_url: invoiceUrl,
          tomador_name: tomadorName,
          valor: valorNota,
          competencia: reqCompetencia,
        } as IssuedInvoice;
      });

      return invoicesWithLinks.filter((inv) => inv.competencia === competencia && !!inv.invoice_url);
    },
    enabled: !!companyId,
  });

  // Filtrar e ordenar
  const filteredInvoices = useMemo(() => {
    let result = issuedInvoices;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(inv => 
        inv.tomador_name.toLowerCase().includes(term) ||
        inv.protocol.toLowerCase().includes(term) ||
        inv.subject.toLowerCase().includes(term)
      );
    }
    if (sortField) {
      result = [...result].sort((a, b) => {
        const valA = (a[sortField] || "").toLowerCase();
        const valB = (b[sortField] || "").toLowerCase();
        const cmp = valA.localeCompare(valB, "pt-BR");
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return result;
  }, [issuedInvoices, searchTerm, sortField, sortDir]);

  // Calcular totais
  const totalNotas = filteredInvoices.length;
  const totalValor = filteredInvoices.reduce((sum, inv) => sum + inv.valor, 0);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Carregando notas emitidas...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cards de resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Notas Emitidas
            </CardTitle>
            <Receipt className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalNotas}</div>
            <p className="text-xs text-muted-foreground mt-1">
              no período selecionado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Valor Total
            </CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {formatCurrency(totalValor)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              em NFS-e emitidas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Ticket Médio
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              {totalNotas > 0 ? formatCurrency(totalValor / totalNotas) : formatCurrency(0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              por nota fiscal
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabela de notas */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Notas Fiscais de Serviço Emitidas
            </CardTitle>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar tomador ou protocolo..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Receipt className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-semibold mb-2">Nenhuma nota emitida</h3>
              <p className="text-muted-foreground max-w-md">
                Não há notas fiscais de serviço emitidas para esta empresa no período selecionado.
              </p>
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <button onClick={() => toggleSort("protocol")} className="flex items-center hover:text-foreground transition-colors">
                        Protocolo <SortIcon field="protocol" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button onClick={() => toggleSort("tomador_name")} className="flex items-center hover:text-foreground transition-colors">
                        Tomador <SortIcon field="tomador_name" />
                      </button>
                    </TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Data Emissão</TableHead>
                    <TableHead className="text-center">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInvoices.map((invoice) => (
                    <TableRow key={invoice.id}>
                      <TableCell>
                        <Badge variant="outline">{invoice.protocol}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {invoice.tomador_name || "-"}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {invoice.subject}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary">
                        {formatCurrency(invoice.valor)}
                      </TableCell>
                      <TableCell>
                        {format(parseISO(invoice.updated_at), "dd/MM/yyyy", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-center">
                        {invoice.invoice_url ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openMedia(invoice.invoice_url)}
                            className="gap-1"
                          >
                            <ExternalLink className="h-4 w-4" />
                            Ver Nota
                          </Button>
                        ) : (
                          <span className="text-muted-foreground text-sm">-</span>
                        )}
                      </TableCell>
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
