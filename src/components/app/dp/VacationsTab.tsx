import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, differenceInDays, addYears } from "date-fns";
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
import { Plus, Calendar, AlertTriangle, CheckCircle } from "lucide-react";

interface VacationsTabProps {
  companyId: string;
}

export function VacationsTab({ companyId }: VacationsTabProps) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedVacation, setSelectedVacation] = useState<any>(null);
  const [formData, setFormData] = useState({
    employee_id: "",
    periodo_aquisitivo_inicio: "",
    periodo_aquisitivo_fim: "",
    data_inicio: "",
    data_fim: "",
    dias_gozados: "30",
    dias_vendidos: "0",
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

  const { data: vacations = [], isLoading } = useQuery({
    queryKey: ["vacations", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_vacations")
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
      const payload = {
        company_id: companyId,
        employee_id: data.employee_id,
        periodo_aquisitivo_inicio: data.periodo_aquisitivo_inicio,
        periodo_aquisitivo_fim: data.periodo_aquisitivo_fim,
        data_inicio: data.data_inicio || null,
        data_fim: data.data_fim || null,
        dias_gozados: parseInt(data.dias_gozados) || 30,
        dias_vendidos: parseInt(data.dias_vendidos) || 0,
        observacoes: data.observacoes || null,
        status: data.status,
      };

      if (selectedVacation) {
        const { error } = await supabase
          .from("employee_vacations")
          .update(payload)
          .eq("id", selectedVacation.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("employee_vacations").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(selectedVacation ? "Férias atualizadas!" : "Férias registradas!");
      queryClient.invalidateQueries({ queryKey: ["vacations", companyId] });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao salvar férias");
    },
  });

  const resetForm = () => {
    setFormData({
      employee_id: "",
      periodo_aquisitivo_inicio: "",
      periodo_aquisitivo_fim: "",
      data_inicio: "",
      data_fim: "",
      dias_gozados: "30",
      dias_vendidos: "0",
      observacoes: "",
      status: "pendente",
    });
    setSelectedVacation(null);
  };

  const handleEdit = (vacation: any) => {
    setSelectedVacation(vacation);
    setFormData({
      employee_id: vacation.employee_id,
      periodo_aquisitivo_inicio: vacation.periodo_aquisitivo_inicio,
      periodo_aquisitivo_fim: vacation.periodo_aquisitivo_fim,
      data_inicio: vacation.data_inicio || "",
      data_fim: vacation.data_fim || "",
      dias_gozados: vacation.dias_gozados?.toString() || "30",
      dias_vendidos: vacation.dias_vendidos?.toString() || "0",
      observacoes: vacation.observacoes || "",
      status: vacation.status || "pendente",
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employee_id || !formData.periodo_aquisitivo_inicio) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }
    mutation.mutate(formData);
  };

  const handleEmployeeChange = (employeeId: string) => {
    const employee = employees.find((e: any) => e.id === employeeId);
    if (employee) {
      // Auto-calculate acquisition period based on hire date
      setFormData({
        ...formData,
        employee_id: employeeId,
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pendente":
        return <Badge variant="outline">Pendente</Badge>;
      case "programada":
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Programada</Badge>;
      case "em_gozo":
        return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Em Gozo</Badge>;
      case "concluida":
        return <Badge className="bg-gray-500/10 text-gray-600 border-gray-500/20">Concluída</Badge>;
      case "vencida":
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Vencida</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const pendingCount = vacations.filter((v) => v.status === "pendente").length;
  const scheduledCount = vacations.filter((v) => v.status === "programada").length;
  const expiredCount = vacations.filter((v) => v.status === "vencida").length;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pendentes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-yellow-500" />
              <span className="text-2xl font-bold text-yellow-600">{pendingCount}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Programadas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-blue-500" />
              <span className="text-2xl font-bold text-blue-600">{scheduledCount}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Vencidas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500" />
              <span className="text-2xl font-bold text-red-600">{expiredCount}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => { resetForm(); setDialogOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />
          Registrar Férias
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">Carregando...</div>
          ) : vacations.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              Nenhum registro de férias
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Colaborador</TableHead>
                  <TableHead>Período Aquisitivo</TableHead>
                  <TableHead>Data das Férias</TableHead>
                  <TableHead>Dias</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vacations.map((vacation: any) => (
                  <TableRow key={vacation.id}>
                    <TableCell className="font-medium">
                      {vacation.employee?.nome || "N/A"}
                    </TableCell>
                    <TableCell>
                      {format(new Date(vacation.periodo_aquisitivo_inicio), "dd/MM/yy", { locale: ptBR })} -{" "}
                      {format(new Date(vacation.periodo_aquisitivo_fim), "dd/MM/yy", { locale: ptBR })}
                    </TableCell>
                    <TableCell>
                      {vacation.data_inicio
                        ? `${format(new Date(vacation.data_inicio), "dd/MM/yy", { locale: ptBR })} - ${
                            vacation.data_fim
                              ? format(new Date(vacation.data_fim), "dd/MM/yy", { locale: ptBR })
                              : "..."
                          }`
                        : "Não programada"}
                    </TableCell>
                    <TableCell>
                      {vacation.dias_gozados}d
                      {vacation.dias_vendidos > 0 && (
                        <span className="text-muted-foreground text-xs ml-1">
                          (+{vacation.dias_vendidos} vendidos)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(vacation.status)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => handleEdit(vacation)}>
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
              {selectedVacation ? "Editar Férias" : "Registrar Férias"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Colaborador *</Label>
              <Select
                value={formData.employee_id}
                onValueChange={handleEmployeeChange}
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
                <Label>Período Aquisitivo - Início *</Label>
                <Input
                  type="date"
                  value={formData.periodo_aquisitivo_inicio}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      periodo_aquisitivo_inicio: e.target.value,
                      periodo_aquisitivo_fim: e.target.value
                        ? format(addYears(new Date(e.target.value), 1), "yyyy-MM-dd")
                        : "",
                    })
                  }
                  required
                />
              </div>
              <div>
                <Label>Período Aquisitivo - Fim</Label>
                <Input
                  type="date"
                  value={formData.periodo_aquisitivo_fim}
                  onChange={(e) => setFormData({ ...formData, periodo_aquisitivo_fim: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data Início das Férias</Label>
                <Input
                  type="date"
                  value={formData.data_inicio}
                  onChange={(e) => setFormData({ ...formData, data_inicio: e.target.value })}
                />
              </div>
              <div>
                <Label>Data Fim das Férias</Label>
                <Input
                  type="date"
                  value={formData.data_fim}
                  onChange={(e) => setFormData({ ...formData, data_fim: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Dias de Gozo</Label>
                <Input
                  type="number"
                  min="0"
                  max="30"
                  value={formData.dias_gozados}
                  onChange={(e) => setFormData({ ...formData, dias_gozados: e.target.value })}
                />
              </div>
              <div>
                <Label>Dias Vendidos</Label>
                <Input
                  type="number"
                  min="0"
                  max="10"
                  value={formData.dias_vendidos}
                  onChange={(e) => setFormData({ ...formData, dias_vendidos: e.target.value })}
                />
              </div>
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
                    <SelectItem value="programada">Programada</SelectItem>
                    <SelectItem value="em_gozo">Em Gozo</SelectItem>
                    <SelectItem value="concluida">Concluída</SelectItem>
                    <SelectItem value="vencida">Vencida</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
