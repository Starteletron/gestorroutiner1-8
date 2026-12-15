import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  UserPlus,
  CheckCircle2,
  XCircle,
  Clock,
  Building2,
  User,
  Briefcase,
  Mail,
  Phone,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AccessRequest {
  id: string;
  tipo: string;
  status: string;
  nome: string;
  email: string;
  telefone: string | null;
  cpf: string | null;
  cnpj_cpf_busca: string | null;
  company_id: string | null;
  tenant_id: string | null;
  cargo: string | null;
  escritorio_nome: string | null;
  escritorio_cnpj: string | null;
  motivo_rejeicao: string | null;
  dias_teste: number | null;
  created_at: string;
}

export function AccessRequestsManager() {
  const queryClient = useQueryClient();
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<AccessRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [diasTeste, setDiasTeste] = useState("15");

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["access-requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("access_requests" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as AccessRequest[];
    },
  });

  // Fetch company names for requests that have company_id
  const companyIds = requests.filter(r => r.company_id).map(r => r.company_id!);
  const { data: companies = [] } = useQuery({
    queryKey: ["access-request-companies", companyIds],
    queryFn: async () => {
      if (companyIds.length === 0) return [];
      const { data } = await supabase
        .from("companies")
        .select("id, razao_social")
        .in("id", companyIds);
      return data || [];
    },
    enabled: companyIds.length > 0,
  });

  const getCompanyName = (id: string | null) => {
    if (!id) return "—";
    return companies.find(c => c.id === id)?.razao_social || "—";
  };

  const approveMutation = useMutation({
    mutationFn: async ({ request, dias }: { request: AccessRequest; dias?: number }) => {
      const updateData: any = { status: "aprovado", aprovado_por: (await supabase.auth.getUser()).data.user?.id };
      if (request.tipo === "escritorio" && dias !== undefined) {
        updateData.dias_teste = dias;
      }
      const { error } = await supabase
        .from("access_requests" as any)
        .update(updateData)
        .eq("id", request.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["access-requests"] });
      setApproveDialogOpen(false);
      toast.success("Solicitação aprovada! Crie o acesso do usuário manualmente.");
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase
        .from("access_requests" as any)
        .update({ status: "rejeitado", motivo_rejeicao: reason, aprovado_por: (await supabase.auth.getUser()).data.user?.id } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["access-requests"] });
      setRejectDialogOpen(false);
      setRejectReason("");
      toast.success("Solicitação rejeitada.");
    },
  });

  const pendingCount = requests.filter(r => r.status === "pendente").length;

  const tipoLabel = (tipo: string) => {
    switch (tipo) {
      case "externo": return "Cliente";
      case "interno": return "Escritório";
      case "escritorio": return "Novo Escritório";
      default: return tipo;
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "pendente":
        return <Badge variant="outline" className="border-amber-500/30 text-amber-500 bg-amber-500/10"><Clock className="h-3 w-3 mr-1" />Pendente</Badge>;
      case "aprovado":
        return <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10"><CheckCircle2 className="h-3 w-3 mr-1" />Aprovado</Badge>;
      case "rejeitado":
        return <Badge variant="outline" className="border-red-500/30 text-red-400 bg-red-500/10"><XCircle className="h-3 w-3 mr-1" />Rejeitado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="h-5 w-5" />
          Solicitações de Acesso
          {pendingCount > 0 && (
            <Badge className="bg-amber-500 text-white ml-2">{pendingCount} pendente{pendingCount > 1 ? "s" : ""}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-muted-foreground text-sm py-8 text-center">Carregando...</p>
        ) : requests.length === 0 ? (
          <p className="text-muted-foreground text-sm py-8 text-center">Nenhuma solicitação de acesso encontrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Empresa / Escritório</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Teste</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((req) => (
                  <TableRow key={req.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {format(new Date(req.created_at), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">{tipoLabel(req.tipo)}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{req.nome}</TableCell>
                    <TableCell className="text-sm">{req.email}</TableCell>
                    <TableCell className="text-sm">
                      {req.tipo === "escritorio"
                        ? req.escritorio_nome || "—"
                        : getCompanyName(req.company_id)}
                    </TableCell>
                    <TableCell className="text-sm">{req.cargo || "—"}</TableCell>
                    <TableCell className="text-sm">{req.dias_teste ? `${req.dias_teste} dias` : "—"}</TableCell>
                    <TableCell>{statusBadge(req.status)}</TableCell>
                    <TableCell className="text-right">
                      {req.status === "pendente" && (
                        <div className="flex gap-1 justify-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-emerald-500 hover:text-emerald-400 hover:bg-emerald-500/10 h-8"
                            onClick={() => {
                              if (req.tipo === "escritorio") {
                                setSelectedRequest(req);
                                setDiasTeste(req.dias_teste?.toString() || "15");
                                setApproveDialogOpen(true);
                              } else {
                                approveMutation.mutate({ request: req });
                              }
                            }}
                            disabled={approveMutation.isPending}
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Aprovar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8"
                            onClick={() => { setSelectedRequest(req); setRejectDialogOpen(true); }}
                          >
                            <XCircle className="h-4 w-4 mr-1" />
                            Rejeitar
                          </Button>
                        </div>
                      )}
                      {req.status === "rejeitado" && req.motivo_rejeicao && (
                        <span className="text-xs text-muted-foreground">{req.motivo_rejeicao}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      {/* Approve Dialog (for escritório type - set trial days) */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovar Escritório</DialogTitle>
            <DialogDescription>
              Defina os dias de teste grátis para <strong>{selectedRequest?.escritorio_nome || selectedRequest?.nome}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Dias de teste grátis</Label>
            <Input
              type="number"
              min="0"
              max="365"
              value={diasTeste}
              onChange={(e) => setDiasTeste(e.target.value)}
              placeholder="15"
            />
            <p className="text-xs text-muted-foreground">Período gratuito para avaliar a plataforma</p>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setApproveDialogOpen(false)}>Cancelar</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-500 text-white"
              onClick={() => selectedRequest && approveMutation.mutate({ request: selectedRequest, dias: parseInt(diasTeste) || 0 })}
              disabled={approveMutation.isPending}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Aprovar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar Solicitação</DialogTitle>
            <DialogDescription>
              Informe o motivo da rejeição para <strong>{selectedRequest?.nome}</strong>.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Motivo da rejeição (opcional)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>Cancelar</Button>
            <Button
              variant="destructive"
              onClick={() => selectedRequest && rejectMutation.mutate({ id: selectedRequest.id, reason: rejectReason })}
              disabled={rejectMutation.isPending}
            >
              Confirmar Rejeição
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
