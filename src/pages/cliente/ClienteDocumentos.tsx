import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { toast } from "sonner";
import { ClientTaxHistoryView } from "@/components/cliente/ClientTaxHistoryView";
import {
  FileText,
  Download,
  Calendar,
  Building2,
  FileCheck,
  FileWarning,
  Folder,
  Eye,
  Loader2,
} from "lucide-react";
import { format, isPast, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const ClienteDocumentos = () => {
  const { selectedCompany, loading: clientLoading } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { openMedia } = useMediaViewer();
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const { data: documentos, isLoading } = useQuery({
    queryKey: ["cliente-documentos", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("company_documents")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .in("visibilidade", ["cliente", "ambos"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const getDocumentStatus = (doc: any) => {
    const hasAttachment = doc.arquivo_path || doc.drive_link || doc.link_externo || doc.arquivo_url;
    
    if (!hasAttachment) {
      return { label: t.noAttachment, variant: "secondary" as const };
    }
    
    if (doc.validade) {
      const validadeDate = new Date(doc.validade);
      if (isPast(validadeDate)) {
        return { label: t.expired, variant: "destructive" as const };
      }
      const daysUntil = differenceInDays(validadeDate, new Date());
      if (daysUntil <= 30) {
        return { label: t.expiresSoon, variant: "warning" as const };
      }
    }
    
    return { label: t.valid, variant: "success" as const };
  };

  const getStatusBadge = (doc: any) => {
    const status = getDocumentStatus(doc);
    
    switch (status.variant) {
      case "success":
        return (
          <Badge className={cn(
            isDark 
              ? "bg-green-500/20 text-green-400 border-green-500/30" 
              : "bg-green-100 text-green-800"
          )}>
            {status.label}
          </Badge>
        );
      case "destructive":
        return (
          <Badge className={cn(
            isDark 
              ? "bg-red-500/20 text-red-400 border-red-500/30" 
              : "bg-red-100 text-red-800"
          )}>
            {status.label}
          </Badge>
        );
      case "warning":
        return (
          <Badge className={cn(
            isDark 
              ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" 
              : "bg-yellow-100 text-yellow-800"
          )}>
            {status.label}
          </Badge>
        );
      case "secondary":
      default:
        return (
          <Badge className={cn(
            isDark 
              ? "bg-[#21262d] text-gray-400 border-white/10" 
              : ""
          )} variant="secondary">
            {status.label}
          </Badge>
        );
    }
  };

  const hasDocument = (doc: any) => {
    return doc.arquivo_path || doc.drive_link || doc.link_externo || doc.arquivo_url;
  };

  const getFullStorageUrl = (signedUrl: string) => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    if (signedUrl.startsWith('/')) {
      return `${supabaseUrl}/storage/v1${signedUrl}`;
    }
    return signedUrl;
  };

  const handleView = async (doc: any) => {
    if (doc.tipo_anexo === "upload" && doc.arquivo_path) {
      setLoadingDocId(doc.id);
      try {
        const { data, error } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(doc.arquivo_path, 3600);
        
        if (error) throw error;
        if (data?.signedUrl) {
          const fullUrl = getFullStorageUrl(data.signedUrl);
          openMedia(fullUrl, doc.nome);
        }
      } catch (error: any) {
        toast.error("Erro ao abrir documento: " + error.message);
      } finally {
        setLoadingDocId(null);
      }
      return;
    }
    
    const url = doc.drive_link || doc.link_externo || doc.arquivo_url;
    if (url) {
      openMedia(url, doc.nome);
    }
  };

  const handleDownload = async (doc: any) => {
    if (doc.tipo_anexo === "upload" && doc.arquivo_path) {
      setLoadingDocId(doc.id);
      try {
        const { data, error } = await supabase.storage
          .from("company-documents")
          .createSignedUrl(doc.arquivo_path, 3600);
        
        if (error) throw error;
        if (data?.signedUrl) {
          const fullUrl = getFullStorageUrl(data.signedUrl);
          const link = document.createElement("a");
          link.href = fullUrl;
          link.download = doc.nome;
          link.target = "_blank";
          link.click();
        }
      } catch (error: any) {
        toast.error("Erro ao baixar documento: " + error.message);
      } finally {
        setLoadingDocId(null);
      }
      return;
    }
    
    const url = doc.drive_link || doc.link_externo || doc.arquivo_url;
    if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.download = doc.nome;
      link.target = "_blank";
      link.click();
    }
  };

  if (clientLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-destructive">
          {t.userNotLinked}
        </p>
      </div>
    );
  }

  const [downloading, setDownloading] = useState(false);

  const handleDownloadAll = async () => {
    if (!documentos || documentos.length === 0) return;
    const docsWithFiles = documentos.filter(hasDocument);
    if (docsWithFiles.length === 0) {
      toast.info("Nenhum documento com arquivo para baixar.");
      return;
    }
    setDownloading(true);
    let count = 0;
    for (const doc of docsWithFiles) {
      try {
        let url: string | null = null;
        let fileName = doc.nome || "documento";

        if (doc.tipo_anexo === "upload" && doc.arquivo_path) {
          const { data, error } = await supabase.storage
            .from("company-documents")
            .createSignedUrl(doc.arquivo_path, 3600);
          if (error) continue;
          url = data?.signedUrl ? getFullStorageUrl(data.signedUrl) : null;
          const ext = doc.arquivo_path.split(".").pop() || "";
          if (ext && !fileName.endsWith(`.${ext}`)) fileName = `${fileName}.${ext}`;
        } else {
          url = doc.drive_link || doc.link_externo || doc.arquivo_url;
        }

        if (url) {
          try {
            const resp = await fetch(url);
            const blob = await resp.blob();
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = fileName.replace(/[^a-zA-Z0-9À-ÿ._\s-]/g, "").trim();
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(a.href);
            count++;
          } catch {
            // fallback: open in new tab
            window.open(url, "_blank");
            count++;
          }
        }
        // small delay between downloads
        await new Promise(r => setTimeout(r, 500));
      } catch {
        continue;
      }
    }
    setDownloading(false);
    if (count > 0) toast.success(`${count} documento(s) baixado(s)!`);
  };

  return (
    <div className="space-y-6">

      <Tabs defaultValue="documentos" className="w-full">
        <ReorderableTabsList groupKey="ClienteDocumentos" className={cn("w-full justify-start", isDark && "bg-white/5")}>
          <TabsTrigger value="documentos" className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />
            Documentos
          </TabsTrigger>
          <TabsTrigger value="certidoes" className="flex items-center gap-1.5">
            <FileCheck className="h-3.5 w-3.5" />
            {t.certificatesReports}
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="documentos" className="mt-4">
          {documentos && documentos.filter(hasDocument).length > 0 && (
            <div className="flex justify-end mb-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadAll}
                disabled={downloading}
                className="gap-2"
              >
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Baixar Todos
              </Button>
            </div>
          )}

      {isLoading ? (
        <div className={cn("text-center py-8", theme.textSecondary)}>
          {t.loading}
        </div>
      ) : documentos && documentos.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {documentos.map((doc) => {
            const hasAttachment = hasDocument(doc);
            const isDocLoading = loadingDocId === doc.id;
            return (
              <Card 
                key={doc.id} 
                className={cn(
                  "group transition-all",
                  isDark 
                    ? "bg-[#161b22] border-white/5 hover:bg-[#21262d] hover:border-white/10" 
                    : "hover:shadow-md"
                )}
              >
                <CardContent className="p-4">
                  <div className="flex flex-col h-full">
                    <div className="flex items-start gap-3 mb-3">
                      <div className={cn(
                        "p-2 rounded-lg shrink-0",
                        isDark ? "bg-[#9b8a54]/20" : "bg-primary/10"
                      )}>
                        <FileText className={cn(
                          "h-5 w-5",
                          isDark ? "text-[#9b8a54]" : "text-primary"
                        )} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={cn("font-medium text-sm line-clamp-2", theme.textPrimary)}>
                          {doc.nome}
                        </p>
                        {doc.tipo && (
                          <p className={cn("text-xs mt-1", theme.textSecondary)}>
                            {doc.tipo}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className={cn("space-y-2 text-xs mb-3", theme.textSecondary)}>
                      {doc.validade && (
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span>
                            {t.validUntil}:{" "}
                            {format(new Date(doc.validade), "dd/MM/yyyy", {
                              locale: ptBR,
                            })}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span>
                          {t.addedOn}:{" "}
                          {format(new Date(doc.created_at), "dd/MM/yyyy", {
                            locale: ptBR,
                          })}
                        </span>
                      </div>
                    </div>

                    <div className={cn(
                      "flex items-center justify-between mt-auto pt-3 border-t",
                      isDark ? "border-white/5" : ""
                    )}>
                      {getStatusBadge(doc)}

                      {hasAttachment && (
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-8 w-8",
                              isDark && "text-gray-400 hover:text-white hover:bg-white/10"
                            )}
                            onClick={() => handleView(doc)}
                            title="Visualizar"
                            disabled={isDocLoading}
                          >
                            {isDocLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-8 w-8",
                              isDark && "text-gray-400 hover:text-white hover:bg-white/10"
                            )}
                            onClick={() => handleDownload(doc)}
                            title="Baixar"
                            disabled={isDocLoading}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className={cn(isDark && "bg-[#161b22] border-white/5")}>
          <CardContent className={cn("text-center py-12", theme.textSecondary)}>
            <FileText className={cn("h-12 w-12 mx-auto mb-4", isDark ? "text-gray-600" : "opacity-50")} />
            <p>{t.noDocumentsFound}</p>
          </CardContent>
        </Card>
      )}
        </TabsContent>

        <TabsContent value="certidoes" className="mt-4">
          {selectedCompany?.id && (
            <ClientTaxHistoryView companyId={selectedCompany.id} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteDocumentos;
