import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Upload, Link2, Download, ExternalLink, Pencil } from "lucide-react";
import { format, differenceInDays, isPast } from "date-fns";
import { DocumentoFormDialog } from "./DocumentoFormDialog";

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  cartao_cnpj: "Cartão CNPJ",
  sintegra: "SINTEGRA",
  contrato_social: "Contrato Social",
  certidao_municipal_negativa: "Certidão Municipal (Negativa)",
  certidao_municipal_positiva: "Certidão Municipal (Positiva)",
  certidao_estadual_negativa: "Certidão Estadual (Negativa)",
  certidao_estadual_positiva: "Certidão Estadual (Positiva)",
  certidao_receita_federal: "Certidão Receita Federal",
  certidao_caixa_fgts: "Certidão FGTS/CRF",
  certidao_tst: "Certidão TST/CNDT",
  certificado_digital: "Certificado Digital",
  outros: "Outros",
};

function getDocumentStatus(validade: string | null): { label: string; variant: any } {
  if (!validade) return { label: "Sem validade", variant: "secondary" };
  const d = new Date(validade);
  if (isPast(d)) return { label: "Vencido", variant: "destructive" };
  const days = differenceInDays(d, new Date());
  if (days <= 30) return { label: `Vence em ${days}d`, variant: "outline" };
  return { label: "Válido", variant: "default" };
}

interface Props {
  companyId: string;
  diretorioRaiz?: string | null;
}

export function DocumentosTab({ companyId, diretorioRaiz }: Props) {
  const { openMedia } = useMediaViewer();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  const { data: documentos, refetch } = useQuery({
    queryKey: ["company-documents", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_documents")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Documentos da Empresa</CardTitle>
          <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}>
            <Plus className="h-4 w-4 mr-2" /> Adicionar Documento
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Anexo</TableHead>
                <TableHead>Validade</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documentos && documentos.length > 0 ? (
                documentos.map((doc: any) => {
                  const s = getDocumentStatus(doc.validade);
                  return (
                    <TableRow key={doc.id}>
                      <TableCell className="font-medium">{doc.nome}</TableCell>
                      <TableCell>
                        {doc.tipo_documento
                          ? DOCUMENT_TYPE_LABELS[doc.tipo_documento] || doc.tipo_documento
                          : doc.tipo || "-"}
                      </TableCell>
                      <TableCell>
                        {doc.tipo_anexo === "upload" ? (
                          <Badge variant="outline" className="text-xs"><Upload className="h-3 w-3 mr-1" />Upload</Badge>
                        ) : (doc.link_externo || doc.drive_link) ? (
                          <Badge variant="outline" className="text-xs"><Link2 className="h-3 w-3 mr-1" />Link</Badge>
                        ) : <span className="text-muted-foreground">-</span>}
                      </TableCell>
                      <TableCell>{doc.validade ? format(new Date(doc.validade), "dd/MM/yyyy") : "-"}</TableCell>
                      <TableCell><Badge variant={s.variant}>{s.label}</Badge></TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {doc.tipo_anexo === "upload" && doc.arquivo_path ? (
                            <Button variant="ghost" size="sm" title="Baixar arquivo"
                              onClick={async () => {
                                const { data } = await supabase.storage
                                  .from("company-documents")
                                  .createSignedUrl(doc.arquivo_path, 3600);
                                if (data?.signedUrl) openMedia(data.signedUrl);
                              }}>
                              <Download className="h-4 w-4" />
                            </Button>
                          ) : (doc.arquivo_url || doc.link_externo || doc.drive_link) ? (
                            <Button variant="ghost" size="sm" asChild title="Abrir link">
                              <a href={doc.drive_link || doc.arquivo_url || doc.link_externo} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            </Button>
                          ) : null}
                          <Button variant="ghost" size="sm" onClick={() => { setEditing(doc); setShowForm(true); }}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    Nenhum documento cadastrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <DocumentoFormDialog
        open={showForm}
        onOpenChange={(o) => { setShowForm(o); if (!o) setEditing(null); }}
        companyId={companyId}
        documento={editing}
        diretorioRaiz={diretorioRaiz ?? null}
        onSuccess={() => { setShowForm(false); setEditing(null); refetch(); }}
      />
    </>
  );
}
