import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoutinesPanel } from "@/components/routines/RoutinesPanel";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  ArrowLeft, 
  Building2, 
  FileText, 
  Users, 
  Settings, 
  Pencil,
  Plus,
  Mail,
  Phone,
  MapPin,
  Calendar,
  ExternalLink,
  FileCheck,
  Receipt,
  AlertTriangle,
  CreditCard,
  Landmark,
  Store,
  UserCheck,
  Download,
  Upload,
  Link2,
  FolderOpen,
  Trash2,
  KeyRound,
  Ban,
  CheckCircle,
  FileSignature,
  DollarSign
} from "lucide-react";
import { EmpresaFormDialog } from "@/components/app/empresas/EmpresaFormDialog";
import { FiscalEmissaoTab } from "@/components/app/empresas/FiscalEmissaoTab";
import { SocioFormDialog } from "@/components/app/empresas/SocioFormDialog";
import { DocumentoFormDialog } from "@/components/app/empresas/DocumentoFormDialog";
import { ObrigacoesTab } from "@/components/app/empresas/ObrigacoesTab";
import { ImpostosTab } from "@/components/app/empresas/ImpostosTab";
import { PlanoAcessosTab } from "@/components/app/empresas/PlanoAcessosTab";
import { ResponsaveisTab } from "@/components/app/empresas/ResponsaveisTab";
import { AccessLogsReport } from "@/components/app/config/AccessLogsReport";
import { PlanoConfigCard } from "@/components/app/empresas/PlanoConfigCard";
import { ConfiguracoesEmpresaShell } from "@/components/app/empresas/config/ConfiguracoesEmpresaShell";

import { CreateAccessDialog } from "@/components/app/empresas/CreateAccessDialog";

import { FiliaisTab } from "@/components/app/empresas/FiliaisTab";
import { ParcelamentosTab } from "@/components/app/empresas/ParcelamentosTab";
import { DiretoriosTab } from "@/components/app/empresas/DiretoriosTab";
import { EmployeesList } from "@/components/app/dp/EmployeesList";
import { PayrollTab } from "@/components/app/dp/PayrollTab";
import { ContractsTab } from "@/components/app/dp/ContractsTab";
import { getCargoById, CLIENT_MODULES } from "@/lib/client-modules";
import { format, differenceInDays, isPast } from "date-fns";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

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

const EmpresaDetalhe = () => {
  const { openMedia } = useMediaViewer();
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  
  const [showSocioForm, setShowSocioForm] = useState(false);
  const [showDocumentoForm, setShowDocumentoForm] = useState(false);
  const [editingSocio, setEditingSocio] = useState<any>(null);
  const [editingDocumento, setEditingDocumento] = useState<any>(null);
  const [showAccessDialog, setShowAccessDialog] = useState(false);
  const [selectedMemberForAccess, setSelectedMemberForAccess] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("dados");

  // Handle tab from URL query param
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const { data: empresa, isLoading } = useQuery({
    queryKey: ["company", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: socios } = useQuery({
    queryKey: ["company-members", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("*")
        .eq("company_id", id)
        .order("nome");
      
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: documentos } = useQuery({
    queryKey: ["company-documents", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_documents")
        .select("*")
        .eq("company_id", id)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  // Fetch employees to cross-reference cargo by CPF and merge into members list
  const { data: employees } = useQuery({
    queryKey: ["company-employees-cargo", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cpf, cargo, status, salario_base, data_admissao, tipo_colaborador, cnpj, razao_social")
        .eq("company_id", id!);
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  // Build a CPF -> cargo map from employees table
  const employeeCargoByCpf = (employees || []).reduce<Record<string, string>>((acc, emp) => {
    if (emp.cpf && emp.cargo) acc[emp.cpf] = emp.cargo;
    return acc;
  }, {});

  // Build merged list: all company_members + employees without portal access
  const memberCpfs = new Set((socios || []).map(s => s.cpf).filter(Boolean));
  const employeesWithoutAccess = (employees || [])
    .filter(emp => emp.cpf && !memberCpfs.has(emp.cpf))
    .map(emp => ({
      id: `emp-${emp.id}`,
      nome: emp.tipo_colaborador === "prestador" ? (emp as any).razao_social || emp.nome : emp.nome,
      email: null as string | null,
      cpf: emp.cpf,
      funcao: emp.cargo,
      role_cliente: null as string | null,
      modulos_cliente: null,
      status: emp.status || "ativo",
      user_id: null as string | null,
      _isEmployeeOnly: true,
    }));
  const mergedMembers = [
    ...(socios || []).map(s => ({ ...s, _isEmployeeOnly: false })),
    ...employeesWithoutAccess,
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (!empresa) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Empresa não encontrada.</p>
        <Button variant="link" onClick={() => navigate("/app/empresas")}>
          Voltar para lista
        </Button>
      </div>
    );
  }

  const refetchAll = () => {
    queryClient.invalidateQueries({ queryKey: ["company", id] });
    queryClient.invalidateQueries({ queryKey: ["fiscal-company", id] });
    queryClient.invalidateQueries({ queryKey: ["company-members", id] });
    queryClient.invalidateQueries({ queryKey: ["company-documents", id] });
  };

  // Calculate document status
  const getDocumentStatus = (validade: string | null) => {
    if (!validade) return { status: "sem_validade", label: "Sem validade", variant: "outline" as const };
    const validadeDate = new Date(validade);
    const daysUntil = differenceInDays(validadeDate, new Date());
    
    if (isPast(validadeDate)) {
      return { status: "vencido", label: "Vencido", variant: "destructive" as const };
    } else if (daysUntil <= 30) {
      return { status: "vencendo", label: `Vence em ${daysUntil} dias`, variant: "secondary" as const };
    }
    return { status: "valido", label: "Válido", variant: "default" as const };
  };

  // Pending documents check - check both tipo_documento and tipo fields
  const requiredDocTypes: string[] = [
    "cartao_cnpj",
    "contrato_social",
    "certidao_receita_federal",
    "certidao_caixa_fgts",
    "certidao_tst",
  ];
  
  // Check both tipo_documento enum field and legacy tipo field for existing documents
  const existingDocTypes = new Set(
    documentos?.flatMap(d => [
      d.tipo_documento as string,
      d.tipo?.toLowerCase().replace(/\s+/g, '_'),
      // Also check by name matching
      d.nome?.toLowerCase().includes('cnpj') ? 'cartao_cnpj' : null,
      d.nome?.toLowerCase().includes('contrato social') ? 'contrato_social' : null,
      d.nome?.toLowerCase().includes('sintegra') ? 'sintegra' : null,
    ].filter(Boolean)) || []
  );
  const pendingDocs = requiredDocTypes.filter(t => !existingDocTypes.has(t));
  
  // Expiring documents
  const expiringDocs = documentos?.filter(d => {
    if (!d.validade) return false;
    const daysUntil = differenceInDays(new Date(d.validade), new Date());
    return daysUntil >= 0 && daysUntil <= 30;
  }) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/app/empresas")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-foreground">
                {empresa.tipo_pessoa === "PF" ? (empresa.nome_completo || empresa.razao_social) : empresa.razao_social}
              </h1>
              <Badge variant={empresa.tipo_pessoa === "PF" ? "outline" : "secondary"} className="ml-1">
                {empresa.tipo_pessoa === "PF" ? "PF" : "PJ"}
              </Badge>
              <Badge variant={empresa.status === "ativo" ? "default" : "secondary"}>
                {empresa.status === "ativo" ? "Ativo" : "Inativo"}
              </Badge>
            </div>
            {empresa.tipo_pessoa === "PJ" && empresa.nome_fantasia && (
              <p className="text-muted-foreground">{empresa.nome_fantasia}</p>
            )}
            {empresa.tipo_pessoa === "PF" && empresa.profissao && (
              <p className="text-muted-foreground">{empresa.profissao}</p>
            )}
          </div>
        </div>
      </div>

      {/* Alerts (discretos) */}
      {(pendingDocs.length > 0 || expiringDocs.length > 0) && (
        <div className="flex flex-wrap gap-2 text-xs">
          {pendingDocs.length > 0 && (
            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-yellow-500/30 bg-yellow-500/5 text-yellow-600 dark:text-yellow-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="font-medium">Pendentes ({pendingDocs.length}):</span>
              <span className="text-muted-foreground truncate max-w-[420px]">{pendingDocs.map(t => DOCUMENT_TYPE_LABELS[t]).join(", ")}</span>
            </div>
          )}
          {expiringDocs.length > 0 && (
            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-orange-500/30 bg-orange-500/5 text-orange-600 dark:text-orange-400">
              <Calendar className="h-3.5 w-3.5" />
              <span className="font-medium">A vencer ({expiringDocs.length}):</span>
              <span className="text-muted-foreground truncate max-w-[420px]">{expiringDocs.map(d => d.nome).join(", ")}</span>
            </div>
          )}
        </div>
      )}


      {/* Nova tela de Configurações no estilo Omie (substitui as abas antigas) */}
      <ConfiguracoesEmpresaShell
        empresa={empresa}
        companyId={id!}
        refetch={refetchAll}
      />

      {/* Abas antigas ocultas — mantidas por compatibilidade */}
      {false && (() => {
        const isPF = empresa.tipo_pessoa === "PF";
        return (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">

            <ReorderableTabsList groupKey="EmpresaDetalhe" className="flex-wrap h-auto gap-1">
              <TabsTrigger value="dados" className="gap-2">
                <Building2 className="h-4 w-4" />
                Dados
              </TabsTrigger>
              <TabsTrigger value="acessos" className="gap-2">
                <KeyRound className="h-4 w-4" />
                Acessos
              </TabsTrigger>
              <TabsTrigger value="documentos" className="gap-2">
                <FileText className="h-4 w-4" />
                Documentos
              </TabsTrigger>
              <TabsTrigger value="obrigacoes" className="gap-2">
                <FileCheck className="h-4 w-4" />
                Obrigações
              </TabsTrigger>
              <TabsTrigger value="impostos" className="gap-2">
                <Receipt className="h-4 w-4" />
                Impostos
              </TabsTrigger>
              <TabsTrigger value="rotina" className="gap-2">
                <Settings className="h-4 w-4" />
                Rotina
              </TabsTrigger>
              <TabsTrigger value="parcelamentos" className="gap-2">
                <Landmark className="h-4 w-4" />
                Parcelamentos
              </TabsTrigger>
              <TabsTrigger value="rh" className="gap-2">
                <Users className="h-4 w-4" />
                RH
              </TabsTrigger>
              {!isPF && (
                <TabsTrigger value="filiais" className="gap-2">
                  <Store className="h-4 w-4" />
                  Filiais
                </TabsTrigger>
              )}
              <TabsTrigger value="diretorios" className="gap-2">
                <FolderOpen className="h-4 w-4" />
                Diretórios
              </TabsTrigger>
              <TabsTrigger value="fiscal" className="gap-2">
                <Receipt className="h-4 w-4" />
                Fiscal
              </TabsTrigger>
              <TabsTrigger value="configuracoes" className="gap-2">
                <Settings className="h-4 w-4" />
                Configurações
              </TabsTrigger>
            </ReorderableTabsList>


        {/* Dados Tab - Formulário sempre aberto */}
        <TabsContent value="dados">
          <EmpresaFormDialog
            inline
            empresa={empresa}
            onSuccess={() => refetchAll()}
          />
        </TabsContent>


        {/* Acessos Tab */}
        <TabsContent value="acessos" className="space-y-6">
          <PlanoAcessosTab 
            companyId={id!} 
            empresa={empresa} 
            isPF={empresa.tipo_pessoa === "PF"} 
          />

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between w-full">
                  <CardTitle className="text-lg">Certificado Digital</CardTitle>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="gap-2"
                    onClick={() => navigate(`/app/certificados?search=${encodeURIComponent(empresa.razao_social)}`)}
                  >
                    <KeyRound className="h-4 w-4" />
                    Gerenciar Certificados
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Vencimento</p>
                    <p>
                      {empresa.certificado_digital_vencimento
                        ? format(new Date(empresa.certificado_digital_vencimento), "dd/MM/yyyy")
                        : "Não informado"}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {empresa.certificado_digital_tipo && (
                    <div>
                      <p className="text-sm text-muted-foreground">Tipo</p>
                      <p>{empresa.certificado_digital_tipo}</p>
                    </div>
                  )}
                  {empresa.certificado_digital_valor && (
                    <div>
                      <p className="text-sm text-muted-foreground">Valor</p>
                      <p>
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(empresa.certificado_digital_valor)}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Links e Acessos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {empresa.google_drive_link && (
                  <a 
                    href={empresa.google_drive_link} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Google Drive
                  </a>
                )}
                {!empresa.google_drive_link && (
                  <p className="text-muted-foreground text-sm">Nenhum link cadastrado</p>
                )}
              </CardContent>
            </Card>
          </div>


          <Card className="mt-6">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Certificados de Sócios</CardTitle>
              <Button size="sm" variant="outline" onClick={() => {
                setEditingSocio(null);
                setShowSocioForm(true);
              }}>
                <Plus className="h-4 w-4 mr-2" />
                Novo Sócio
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sócio</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Anexo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {socios && socios.length > 0 ? (
                    socios.map((socio) => {
                      const certStatus = socio.certificado_digital_vencimento 
                        ? getDocumentStatus(socio.certificado_digital_vencimento)
                        : { label: "Não possui", variant: "outline" as const };
                      return (
                        <TableRow key={socio.id}>
                          <TableCell className="font-medium">{socio.nome}</TableCell>
                          <TableCell>{socio.certificado_digital_tipo || "-"}</TableCell>
                          <TableCell>
                              {socio.certificado_digital_vencimento
                                ? format(new Date(socio.certificado_digital_vencimento), "dd/MM/yyyy")
                                : "-"}
                            </TableCell>
                            <TableCell>
                              {socio.certificado_digital_tipo_anexo === "upload" && socio.certificado_digital_arquivo_path ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0"
                                  onClick={async () => {
                                    const { data } = await supabase.storage
                                      .from("company-documents")
                                      .createSignedUrl(socio.certificado_digital_arquivo_path, 3600);
                                    if (data?.signedUrl) {
                                      openMedia(data.signedUrl);
                                    }
                                  }}
                                  title="Baixar certificado"
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              ) : socio.certificado_digital_link_externo ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 w-8 p-0"
                                  asChild
                                  title="Abrir link"
                                >
                                  <a
                                    href={socio.certificado_digital_link_externo}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </a>
                                </Button>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell>
                            <Badge variant={certStatus.variant}>
                              {certStatus.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingSocio(socio);
                                setShowSocioForm(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                        Nenhum sócio cadastrado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documentos Tab */}
        <TabsContent value="documentos">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg">Documentos da Empresa</CardTitle>
              <Button size="sm" className="btn-gold" onClick={() => {
                setEditingDocumento(null);
                setShowDocumentoForm(true);
              }}>
                <Plus className="h-4 w-4 mr-2" />
                Adicionar Documento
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
                    documentos.map((doc) => {
                      const docStatus = getDocumentStatus(doc.validade);
                      return (
                        <TableRow key={doc.id}>
                          <TableCell className="font-medium">{doc.nome}</TableCell>
                          <TableCell>
                            {doc.tipo_documento 
                              ? DOCUMENT_TYPE_LABELS[doc.tipo_documento] || doc.tipo_documento
                              : doc.tipo || "-"
                            }
                          </TableCell>
                          <TableCell>
                            {doc.tipo_anexo === "upload" ? (
                              <Badge variant="outline" className="text-xs">
                                <Upload className="h-3 w-3 mr-1" />
                                Upload
                              </Badge>
                            ) : (doc.link_externo || doc.drive_link) ? (
                              <Badge variant="outline" className="text-xs">
                                <Link2 className="h-3 w-3 mr-1" />
                                Link
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {doc.validade
                              ? format(new Date(doc.validade), "dd/MM/yyyy")
                              : "-"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={docStatus.variant}>
                              {docStatus.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              {doc.tipo_anexo === "upload" && doc.arquivo_path ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={async () => {
                                    const { data } = await supabase.storage
                                      .from("company-documents")
                                      .createSignedUrl(doc.arquivo_path, 3600);
                                    if (data?.signedUrl) {
                                      openMedia(data.signedUrl);
                                    }
                                  }}
                                  title="Baixar arquivo"
                                >
                                  <Download className="h-4 w-4" />
                                </Button>
                              ) : (doc.arquivo_url || doc.link_externo || doc.drive_link) ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  asChild
                                  title="Abrir link"
                                >
                                  <a
                                    href={doc.drive_link || doc.arquivo_url || doc.link_externo}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </a>
                                </Button>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingDocumento(doc);
                                  setShowDocumentoForm(true);
                                }}
                              >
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
        </TabsContent>

        {/* Obrigações Tab */}
        <TabsContent value="obrigacoes">
          <ObrigacoesTab companyId={id!} />
        </TabsContent>

        {/* Impostos Tab */}
        <TabsContent value="impostos">
          <ImpostosTab companyId={id!} isMei={empresa?.regime_tributario?.toLowerCase() === "mei"} />
        </TabsContent>

        {/* Rotina Tab */}
        <TabsContent value="rotina">
          <Tabs defaultValue="fiscal" className="space-y-4">
            <ReorderableTabsList groupKey="EmpresaDetalhe_2" className="flex-wrap h-auto gap-1">
              <TabsTrigger value="fiscal">Fiscal</TabsTrigger>
              <TabsTrigger value="contabil">Contábil</TabsTrigger>
              <TabsTrigger value="dp">DP</TabsTrigger>
              <TabsTrigger value="financeiro">Financeiro</TabsTrigger>
              <TabsTrigger value="processual">Processual</TabsTrigger>
              <TabsTrigger value="geral">Geral</TabsTrigger>
              <TabsTrigger value="obrigacoes">Obrigações</TabsTrigger>
            </ReorderableTabsList>
            {(["fiscal","contabil","dp","financeiro","processual","geral"] as const).map(a => (
              <TabsContent key={a} value={a}>
                <RoutinesPanel companyId={id!} area={a} />
              </TabsContent>
            ))}
            <TabsContent value="obrigacoes">
              <ObrigacoesTab companyId={id!} view="rotina" />
            </TabsContent>
          </Tabs>
        </TabsContent>




        {/* Parcelamentos Tab */}
        <TabsContent value="parcelamentos">
          <ParcelamentosTab companyId={id!} />
        </TabsContent>

        {/* Aba RH (Antigo Funcionários) */}
        <TabsContent value="rh">
          <EmployeesList companyId={id!} companyName={empresa.razao_social} />
        </TabsContent>


        {/* Filiais Tab */}
        <TabsContent value="filiais">
          <FiliaisTab companyId={id!} empresa={empresa} />
        </TabsContent>


        {/* Fiscal Tab */}
        <TabsContent value="fiscal">
          <FiscalEmissaoTab companyId={id!} />
        </TabsContent>

        {/* Configurações Tab */}
        <TabsContent value="configuracoes" className="space-y-6">
          <ConfiguracoesEmpresaShell
            empresa={empresa}
            companyId={id!}
            refetch={refetchAll}
          />
        </TabsContent>


        {/* Diretórios Tab */}
        <TabsContent value="diretorios">
          <DiretoriosTab 
            companyId={id!} 
            empresa={empresa as any} 
            onSuccess={refetchAll} 
          />
        </TabsContent>
      </Tabs>
    );
  })()}

      {/* Dialogs */}


      <SocioFormDialog
        open={showSocioForm}
        onOpenChange={(open) => {
          setShowSocioForm(open);
          if (!open) setEditingSocio(null);
        }}
        companyId={id!}
        onSuccess={() => {
          setShowSocioForm(false);
          setEditingSocio(null);
          refetchAll();
        }}
        socio={editingSocio}
      />

      <DocumentoFormDialog
        open={showDocumentoForm}
        onOpenChange={(open) => {
          setShowDocumentoForm(open);
          if (!open) setEditingDocumento(null);
        }}
        companyId={id!}
        onSuccess={() => {
          setShowDocumentoForm(false);
          setEditingDocumento(null);
          refetchAll();
        }}
        documento={editingDocumento}
        diretorioRaiz={empresa?.diretorio_raiz}
      />

      {selectedMemberForAccess && (
        <CreateAccessDialog
          open={showAccessDialog}
          onOpenChange={(open) => {
            setShowAccessDialog(open);
            if (!open) setSelectedMemberForAccess(null);
          }}
          member={selectedMemberForAccess}
          companyId={id!}
          onSuccess={() => {
            setShowAccessDialog(false);
            setSelectedMemberForAccess(null);
            queryClient.invalidateQueries({ queryKey: ["company-members", id] });
            queryClient.invalidateQueries({ queryKey: ["socios", id] });
          }}
        />
      )}
    </div>
  );
};

export default EmpresaDetalhe;
