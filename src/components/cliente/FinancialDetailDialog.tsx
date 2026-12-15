import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { TrendingUp, TrendingDown, Receipt, Calendar, FileText, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useLanguage } from "@/contexts/LanguageContext";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface FinancialItem {
  id: string;
  descricao: string;
  valor: number;
  data_vencimento?: string;
  dia_vencimento?: number;
  status?: string;
  origem?: string;
  guia_url?: string;
  tipo: "receita" | "despesa" | "despesa_fixa" | "imposto";
}

interface FinancialDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  type: "receitas" | "despesas" | "a_pagar" | "impostos";
  items: FinancialItem[];
  total: number;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const getOriginLabel = (origem?: string) => {
  const labels: Record<string, string> = {
    manual: "Manual",
    extrato: "Extrato",
    parcelamento: "Parcelamento",
    imposto: "Imposto",
    despesa_fixa: "Despesa Fixa",
    nfse: "NFS-e",
  };
  return labels[origem || ""] || origem || "Manual";
};

const FinancialDetailDialog = ({
  open,
  onOpenChange,
  title,
  type,
  items,
  total,
}: FinancialDetailDialogProps) => {
  const { t } = useLanguage();
  const { openMedia } = useMediaViewer();

  const getIcon = () => {
    switch (type) {
      case "receitas":
        return <TrendingUp className="h-5 w-5 text-green-600" />;
      case "despesas":
        return <TrendingDown className="h-5 w-5 text-red-600" />;
      case "a_pagar":
        return <Receipt className="h-5 w-5 text-yellow-600" />;
      case "impostos":
        return <FileText className="h-5 w-5 text-amber-600" />;
    }
  };

  const getColor = () => {
    switch (type) {
      case "receitas":
        return "text-green-600";
      case "despesas":
        return "text-red-600";
      case "a_pagar":
        return "text-yellow-600";
      case "impostos":
        return "text-amber-600";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {getIcon()}
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Total */}
          <div className="flex justify-between items-center p-3 bg-muted/50 rounded-lg">
            <span className="font-medium">Total</span>
            <span className={`text-xl font-bold ${getColor()}`}>
              {formatCurrency(total)}
            </span>
          </div>

          {/* Items List */}
          <ScrollArea className="max-h-[400px]">
            {items.length > 0 ? (
              <div className="space-y-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-start p-3 border rounded-lg hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{item.descricao}</p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Badge variant="outline" className="text-xs">
                          {item.tipo === "despesa_fixa"
                            ? t.fixedExpenseLabel
                            : item.tipo === "imposto"
                            ? t.taxLabel
                            : getOriginLabel(item.origem)}
                        </Badge>
                        {item.data_vencimento && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {format(
                              new Date(item.data_vencimento.includes("T") 
                                ? item.data_vencimento 
                                : item.data_vencimento + "T12:00:00"),
                              "dd/MM",
                              { locale: ptBR }
                            )}
                          </span>
                        )}
                        {item.dia_vencimento && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {t.dayLabel} {item.dia_vencimento}
                          </span>
                        )}
                        {item.status === "pendente" && (
                          <Badge variant="secondary" className="text-xs">
                            {t.pending}
                          </Badge>
                        )}
                        {item.guia_url && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openMedia(item.guia_url!, item.descricao);
                            }}
                          >
                            <ExternalLink className="h-3 w-3 mr-1" />
                            {t.viewGuide}
                          </Button>
                        )}
                      </div>
                    </div>
                    <span className={`font-semibold ${getColor()} shrink-0 ml-2`}>
                      {formatCurrency(item.valor)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">
                {t.noItemFound}
              </p>
            )}
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FinancialDetailDialog;
