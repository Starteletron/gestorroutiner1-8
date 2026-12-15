import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, UserPlus, UserMinus, Clock, CheckCircle2 } from "lucide-react";

interface LifecycleTabProps {
  companyId: string;
}

const TIPO_DEMISSAO_OPTIONS = [
  { value: "sem_justa_causa", label: "Sem Justa Causa" },
  { value: "justa_causa", label: "Justa Causa" },
  { value: "pedido_demissao", label: "Pedido de Demissão" },
  { value: "acordo", label: "Acordo" },
];

export function LifecycleTab({ companyId }: LifecycleTabProps) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogType, setDialogType] = useState<"admissao" | "demissao">("admissao");
  const [selectedProcess, setSelectedProcess] = useState<any>(null);
  const [formData, setFormData] = useState({
    employee_id: "",
    nome_candidato: "",
    cpf_candidato: "",
    cargo_pretendido: "",
    salario_proposto: "",
    data_prevista: "",
    tipo_demissao: "",
    motivo_demissao: "",
    aviso_previo_cumprido: "false",
    data_aviso: "",
    valor_rescisao: "",
    observacoes: "",
    status: "pendente",
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["employees", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const { data: processes = [], isLoading } = useQuery({
    queryKey: ["lifecycle", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_lifecycle")
        .select(`
          *,
          employee:employees(nome)
        `)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const mutation = useMutation({
    mutationFn: async (data: any) => {
      const payload: any = {
        company_id: companyId,
        tipo: dialogType,
        status: data.status,
        data_prevista: data.data_prevista || null,
        observacoes: data.observacoes || null,
      };

      if (dialogType === "admissao") {
        payload.nome_candidato = data.nome_candidato;
        payload.cpf_candidato = data.cpf_candidato || null;
        payload.cargo_pretendido = data.cargo_pretendido || null;
        payload.salario_proposto = data.salario_proposto ? parseFloat(data.salario_proposto) : null;
      } else {
        payload.employee_id = data.employee_id;
        payload.tipo_demissao = data.tipo_demissao;
        payload.motivo_demissao = data.motivo_demissao || null;
        payload.aviso_previo_cumprido = data.aviso_previo_cumprido === "true";
        payload.data_aviso = data.data_aviso || null;
        payload.valor_rescisao = data.valor_rescisao ? parseFloat(data.valor_rescisao) : null;
      }

      if (selectedProcess) {
        const { error } = await supabase
          .from("employee_lifecycle")
          .update(payload)
          .eq("id", selectedProcess.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("employee_lifecycle").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(selectedProcess ? "Processo atualizado!" : "Processo registrado!");
      queryClient.invalidateQueries({ queryKey: ["lifecycle", companyId] });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao salvar processo");
    },
  });

  const resetForm = () => {
    setFormData({
      employee_id: "",
      nome_candidato: "",
      cpf_candidato: "",
      cargo_pretendido: "",
      salario_proposto: "",
      data_prevista: "",
      tipo_demissao: "",
      motivo_demissao: "",
      aviso_previo_cumprido: "false",
      data_aviso: "",
      valor_rescisao: "",
      observacoes: "",
      status: "pendente",
    });
    setSelectedProcess(null);
  };

  const openDialog = (type: "admissao" | "demissao", process?: any) => {
    setDialogType(type);
    if (process) {
      setSelectedProcess(process);
      setFormData({
        employee_id: process.employee_id || "",
        nome_candidato: process.nome_candidato || "",
        cpf_candidato: process.cpf_candidato || "",
        cargo_pretendido: process.cargo_pretendido || "",
        salario_proposto: process.salario_proposto?.toString() || "",
        data_prevista: process.data_prevista || "",
        tipo_demissao: process.tipo_demissao || "",
        motivo_demissao: process.motivo_demissao || "",
        aviso_previo_cumprido: process.aviso_previo_cumprido ? "true" : "false",
        data_aviso: process.data_aviso || "",
        valor_rescisao: process.valor_rescisao?.toString() || "",
        observacoes: process.observacoes || "",
        status: process.status || "pendente",
      });
    } else {
      resetForm();
    }
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialogType === "admissao" && !formData.nome_candidato) {
      toast.error("Nome do candidato é obrigatório");
      return;
    }
    if (dialogType === "demissao" && !formData.employee_id) {
      toast.error("Selecione o colaborador");
      return;
    }
    mutation.mutate(formData);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pendente":
        return <Badge variant="outline">Pendente</Badge>;
      case "em_andamento":
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Em Andamento</Badge>;
      case "documentacao_pendente":
        return <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">Doc. Pendente</Badge>;
      case "concluido":
        return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Concluído</Badge>;
      case "cancelado":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Cancelado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const admissions = processes.filter((p) => p.tipo === "admissao");
  const dismissals = processes.filter((p) => p.tipo === "demissao");
  const pendingCount = processes.filter((p) => p.status === "pendente" || p.status === "em_andamento").length;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Admissões</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-green-500" />
              <span className="text-2xl font-bold">{admissions.length}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Demissões</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <UserMinus className="h-5 w-5 text-red-500" />
              <span className="text-2xl font-bold">{dismissals.length}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Em Andamento</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-yellow-500" />
              <span className="text-2xl font-bold text-yellow-600">{pendingCount}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Concluídos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">
                {processes.filter((p) => p.status === "concluido").length}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => openDialog("demissao")}>
          <UserMinus className="h-4 w-4 mr-2" />
          Nova Demissão
        </Button>
        <Button onClick={() => openDialog("admissao")}>
          <UserPlus className="h-4 w-4 mr-2" />
          Nova Admissão
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">Carregando...</div>
          ) : processes.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Nenhum processo registrado
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Data Prevista</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {processes.map((process: any) => (
                  <TableRow key={process.id}>
                    <TableCell>
                      {process.tipo === "admissao" ? (
                        <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                          <UserPlus className="h-3 w-3 mr-1" />
                          Admissão
                        </Badge>
                      ) : (
                        <Badge className="bg-red-500/10 text-red-600 border-red-500/20">
                          <UserMinus className="h-3 w-3 mr-1" />
                          Demissão
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {process.tipo === "admissao"
                        ? process.nome_candidato
                        : process.employee?.nome || "N/A"}
                    </TableCell>
                    <TableCell>
                      {process.tipo === "admissao"
                        ? process.cargo_pretendido || "-"
                        : process.tipo_demissao
                        ? TIPO_DEMISSAO_OPTIONS.find((t) => t.value === process.tipo_demissao)?.label
                        : "-"}
                    </TableCell>
                    <TableCell>
                      {process.data_prevista
                        ? format(new Date(process.data_prevista), "dd/MM/yyyy", { locale: ptBR })
                        : "-"}
                    </TableCell>
                    <TableCell>{getStatusBadge(process.status)}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDialog(process.tipo, process)}
                      >
                        Editar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {selectedProcess
                ? `Editar ${dialogType === "admissao" ? "Admissão" : "Demissão"}`
                : `Nova ${dialogType === "admissao" ? "Admissão" : "Demissão"}`}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {dialogType === "admissao" ? (
              <>
                <div>
                  <Label>Nome do Candidato *</Label>
                  <Input
                    value={formData.nome_candidato}
                    onChange={(e) => setFormData({ ...formData, nome_candidato: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>CPF</Label>
                    <Input
                      value={formData.cpf_candidato}
                      onChange={(e) => setFormData({ ...formData, cpf_candidato: e.target.value })}
                      placeholder="000.000.000-00"
                    />
                  </div>
                  <div>
                    <Label>Cargo Pretendido</Label>
                    <Input
                      value={formData.cargo_pretendido}
                      onChange={(e) => setFormData({ ...formData, cargo_pretendido: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Salário Proposto (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.salario_proposto}
                      onChange={(e) => setFormData({ ...formData, salario_proposto: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Data Prevista</Label>
                    <Input
                      type="date"
                      value={formData.data_prevista}
                      onChange={(e) => setFormData({ ...formData, data_prevista: e.target.value })}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label>Colaborador *</Label>
                  <Select
                    value={formData.employee_id}
                    onValueChange={(value) => setFormData({ ...formData, employee_id: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o colaborador" />
                    </SelectTrigger>
                    <SelectContent>
                      {employees.map((emp: any) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Tipo de Demissão</Label>
                    <Select
                      value={formData.tipo_demissao}
                      onValueChange={(value) => setFormData({ ...formData, tipo_demissao: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPO_DEMISSAO_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Data Prevista</Label>
                    <Input
                      type="date"
                      value={formData.data_prevista}
                      onChange={(e) => setFormData({ ...formData, data_prevista: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Data do Aviso</Label>
                    <Input
                      type="date"
                      value={formData.data_aviso}
                      onChange={(e) => setFormData({ ...formData, data_aviso: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Aviso Prévio Cumprido</Label>
                    <Select
                      value={formData.aviso_previo_cumprido}
                      onValueChange={(value) =>
                        setFormData({ ...formData, aviso_previo_cumprido: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="false">Não</SelectItem>
                        <SelectItem value="true">Sim</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Valor da Rescisão (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.valor_rescisao}
                    onChange={(e) => setFormData({ ...formData, valor_rescisao: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Motivo</Label>
                  <Textarea
                    value={formData.motivo_demissao}
                    onChange={(e) => setFormData({ ...formData, motivo_demissao: e.target.value })}
                    rows={2}
                  />
                </div>
              </>
            )}

            <div>
              <Label>Status</Label>
              <Select
                value={formData.status}
                onValueChange={(value) => setFormData({ ...formData, status: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="em_andamento">Em Andamento</SelectItem>
                  <SelectItem value="documentacao_pendente">Documentação Pendente</SelectItem>
                  <SelectItem value="concluido">Concluído</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Observações</Label>
              <Textarea
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                rows={2}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
