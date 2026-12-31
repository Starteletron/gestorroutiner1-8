export interface PayrollEntryRow {
  id: string;
  employee_id: string;
  company_id: string;
  ano_mes: string;
  salario_fixo: number;
  kpi_porcentagem_alvo: number;
  kpi_alcancado: number;
  kpi_valor: number;
  comissao: number;
  desconto: number;
  desconto_descricao: string | null;
  vale_transporte: number;
  vale_alimentacao: number;
  diaria_dias: number;
  diaria_total: number;
  total: number;
  observacoes?: string | null;
}

export interface PayrollPaymentRow {
  id: string;
  payroll_entry_id: string | null;
  valor: number;
  status: string;
  data_pagamento: string | null;
  forma_pagamento: string | null;
  observacao: string | null;
  comprovante_url?: string | null;
  created_by?: string | null;
  bank_account_id?: string | null;
}

export interface PayrollWeeklyRow {
  id: string;
  week_start: string;
  week_end: string;
  diaria_days: number;
  diaria_amount: number;
  commission_amount: number;
  extra_amount: number;
  discount_amount: number;
  total_amount: number;
  status: string;
  paid_at: string | null;
  payment_method: string | null;
  notes: string | null;
  /** Quantidade de lavagens concluídas na semana (quando calculado pelas lavagens). */
  orders_count?: number;
  /** Soma do valor dos serviços (faturamento) das lavagens da semana. */
  services_total?: number;
}

export interface PayrollTableEmployee {
  id: string;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  status?: string | null;
  codigo_folha?: string | null;
  salario_base?: number | null;
  is_seller?: boolean | null;
  tem_diaria?: boolean | null;
  valor_diaria?: number | null;
  transport_allowance?: number | null;
  food_allowance?: number | null;
}

export interface PayrollSheetEmployee {
  id: string;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  status?: string | null;
}
