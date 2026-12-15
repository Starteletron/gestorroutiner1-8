---
title: Cálculo de Rescisão Trabalhista
description: Implementation of a labor termination calculation tool for HR/Accounting.
---

## Technical Details

### Database Schema
- New tables in Supabase for `labor_terminations`, `termination_items`, `termination_deductions`, and `termination_history`.
- RLS policies configured to isolate data by `company_id`.

### Core Logic (`TerminationEngine.ts`)
- Implements CLT rules for:
    - **Saldo de Salário**: Daily rate based on a 30-day month.
    - **13º Salário Proporcional**: "Avos" (months) calculated based on the 15-day rule.
    - **Férias Proporcionais + 1/3**: Calculation of proportional vacation months and the mandatory 1/3 constitutional bonus.
    - **Aviso Prévio**: Indemnized notice period based on tenure (30 days + 3 days per year, max 90).
    - **Taxes**: Progressive INSS (2024 table) and simplified IRRF with dependent deductions.
    - **FGTS**: Calculation of the monthly deposit (8%) and the termination fine (40% for dismissal, 20% for agreement).

### UI Components
- **Dashboard (`RescisaoHome.tsx`)**: Overview of calculations, KPIs (Total Liquid, FGTS Estimated), and status management.
- **Wizard (`RescisaoWizard.tsx`)**: 10-step guided process for entering employee data, contract details, and calculating verbas.
- **Drill-down**: Detailed "Memória de Cálculo" available via tooltips for every calculated value to ensure transparency.

### Module Management
- Registered `rh_rescisao` as a client module.
- Integrated into `ModulosHabilitacaoForm` for easy activation by system administrators.
- Added sidebar navigation under the HR module.
