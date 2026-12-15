export interface CalculationResults {
  totalInvestment: number;
  monthlyRevenue: number;
  monthlyFixedCosts: number;
  monthlyVariableCosts: number;
  monthlyTaxes: number;
  taxes: number; // Alias for compatibility
  netProfit: number;
  marginPercent: number;
  paybackMonths: number;
  breakEvenPoint: number;
  capitalNeeded: number;
}

export const calculateViability = (analysis: any, scenarioKey: 'conservador' | 'provavel' | 'otimista' = 'provavel'): CalculationResults => {
  const scenario = analysis.scenarios?.[scenarioKey] || { sales_var: 0, price_var: 0, cost_var: 0, loss_var: 0 };
  
  // 1. Total Investment
  const totalInvestment = (analysis.investments || []).reduce((acc: number, item: any) => 
    acc + (Number(item.total) || 0), 0
  );

  // 2. Base Revenue and Variable Costs
  let baseRevenue = (analysis.products_services || []).reduce((acc: number, item: any) => 
    acc + (Number(item.total_revenue) || 0), 0
  );
  
  let baseVariableCosts = (analysis.products_services || []).reduce((acc: number, item: any) => {
    const unitCost = Number(item.cost) || 0;
    const qty = Number(item.quantity) || 0;
    const comm = (Number(item.price) || 0) * qty * ((Number(item.commission) || 0) / 100);
    const taxes = (Number(item.price) || 0) * qty * ((Number(item.tax_rate) || 0) / 100);
    return acc + (unitCost * qty) + comm + taxes;
  }, 0);

  // Apply scenario variations
  const monthlyRevenue = baseRevenue * (1 + scenario.sales_var / 100) * (1 + scenario.price_var / 100);
  const monthlyVariableCosts = baseVariableCosts * (1 + scenario.sales_var / 100) * (1 + scenario.cost_var / 100);

  // 3. Fixed Costs
  const baseFixedCosts = (analysis.fixed_costs || []).reduce((acc: number, item: any) => 
    acc + (Number(item.monthly_equivalent) || 0), 0
  );
  const monthlyFixedCosts = baseFixedCosts * (1 + scenario.cost_var / 100);

  // 4. Taxes (Simplified for now, should be from tax_simulations)
  // If a simulation is selected, we should use it. For now, it's included in variable costs above.
  const monthlyTaxes = 0; 

  // 5. Results
  const netProfit = monthlyRevenue - monthlyFixedCosts - monthlyVariableCosts;
  const marginPercent = monthlyRevenue > 0 ? (netProfit / monthlyRevenue) * 100 : 0;
  const paybackMonths = netProfit > 0 ? totalInvestment / netProfit : Infinity;
  
  // Break-even point (faturamento mínimo para não ter prejuízo)
  // Contribution Margin = (Revenue - VarCosts) / Revenue
  const contributionMargin = monthlyRevenue > 0 ? (monthlyRevenue - monthlyVariableCosts) / monthlyRevenue : 0;
  const breakEvenPoint = contributionMargin > 0 ? monthlyFixedCosts / contributionMargin : Infinity;

  const capitalNeeded = totalInvestment - (analysis.available_capital || 0);

  return {
    totalInvestment,
    monthlyRevenue,
    monthlyFixedCosts,
    monthlyVariableCosts,
    monthlyTaxes,
    taxes: monthlyTaxes || (monthlyRevenue * 0.1), // Fallback to 10% for simulation if 0
    netProfit,
    marginPercent,
    paybackMonths,
    breakEvenPoint,
    capitalNeeded
  };
};

export const getViabilityStatus = (results: CalculationResults) => {
  if (results.netProfit <= 0) return { label: "Inviável", color: "destructive", icon: "XCircle" };
  if (results.marginPercent < 8) return { label: "Requer Ajustes", color: "amber-500", icon: "AlertTriangle" };
  if (results.paybackMonths > 36) return { label: "Viável com Atenção", color: "primary", icon: "Info" };
  return { label: "Viável", color: "emerald-600", icon: "CheckCircle2" };
};
