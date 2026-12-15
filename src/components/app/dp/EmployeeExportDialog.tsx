import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Download } from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";

interface EmployeeExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: any[];
}

const EXPORT_FIELDS = [
  { id: "codigo_folha", label: "Código do Funcionário" },
  { id: "nome", label: "Nome" },
  { id: "cpf", label: "CPF" },
  { id: "cnpj", label: "CNPJ" },
  { id: "data_nascimento", label: "Data de Nascimento" },
  { id: "email", label: "E-mail" },
  { id: "telefone", label: "Telefone" },
  { id: "cargo", label: "Cargo" },
  { id: "departamento", label: "Departamento" },
  { id: "data_admissao", label: "Data de Admissão" },
  { id: "salario_base", label: "Salário Base" },
  { id: "status", label: "Status" },
  { id: "tipo_colaborador", label: "Tipo de Colaborador" },
  { id: "razao_social", label: "Razão Social" },
  { id: "nome_fantasia", label: "Nome Fantasia" },
];

export function EmployeeExportDialog({
  open,
  onOpenChange,
  employees,
}: EmployeeExportDialogProps) {
  const [selectedFields, setSelectedFields] = useState<string[]>(
    EXPORT_FIELDS.map((f) => f.id)
  );

  const toggleField = (fieldId: string) => {
    setSelectedFields((prev) =>
      prev.includes(fieldId)
        ? prev.filter((id) => id !== fieldId)
        : [...prev, fieldId]
    );
  };

  const handleExport = () => {
    if (selectedFields.length === 0) {
      toast.error("Selecione pelo menos um campo para exportar");
      return;
    }

    const exportData = employees.map((emp) => {
      const row: any = {};
      selectedFields.forEach((fieldId) => {
        const field = EXPORT_FIELDS.find((f) => f.id === fieldId);
        if (field) {
          row[field.label] = emp[fieldId] || "-";
        }
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Colaboradores");
    XLSX.writeFile(workbook, `colaboradores_export_${new Date().getTime()}.xlsx`);
    
    toast.success("Dados exportados com sucesso!");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Exportar Dados de Colaboradores</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 py-4">
          {EXPORT_FIELDS.map((field) => (
            <div key={field.id} className="flex items-center space-x-2">
              <Checkbox
                id={`field-${field.id}`}
                checked={selectedFields.includes(field.id)}
                onCheckedChange={() => toggleField(field.id)}
              />
              <Label htmlFor={`field-${field.id}`} className="text-sm font-normal cursor-pointer">
                {field.label}
              </Label>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Exportar XLSX
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
