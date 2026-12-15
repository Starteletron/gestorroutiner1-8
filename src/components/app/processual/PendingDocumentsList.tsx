import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { Building2, FileText, AlertTriangle, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

interface PendingDocument {
  companyId: string;
  companyName: string;
  cnpj: string;
  missingDocs: string[];
}

interface PendingDocumentsListProps {
  pendingDocuments: PendingDocument[];
  isLoading?: boolean;
}

export function PendingDocumentsList({ pendingDocuments, isLoading }: PendingDocumentsListProps) {
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Carregando documentos pendentes...
        </CardContent>
      </Card>
    );
  }

  if (pendingDocuments.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p>Nenhum documento pendente!</p>
          <p className="text-sm">Todas as empresas possuem os documentos obrigatórios.</p>
        </CardContent>
      </Card>
    );
  }

  const totalPending = pendingDocuments.reduce((acc, c) => acc + c.missingDocs.length, 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            Documentos Pendentes
          </CardTitle>
          <Badge variant="destructive">{totalPending} pendentes</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4 max-h-[500px] overflow-y-auto">
          {pendingDocuments.map((company) => (
            <div key={company.companyId} className="border rounded-lg p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Building2 className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{company.companyName}</p>
                    <p className="text-xs text-muted-foreground">{company.cnpj}</p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => navigate(`/app/empresas/${company.companyId}?tab=documentos`)}
                >
                  <ExternalLink className="h-4 w-4 mr-1" />
                  Ver
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {company.missingDocs.map((doc) => (
                  <Badge key={doc} variant="outline" className="text-orange-600 border-orange-300">
                    <FileText className="h-3 w-3 mr-1" />
                    {doc}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
