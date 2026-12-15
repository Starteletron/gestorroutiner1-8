# Plan - Implementation of Labor Termination Calculation Tool

I will implement a comprehensive "Cálculo de Rescisão" tool, including database schema, multi-step calculation wizard, validation, manual adjustments, audit history, and PDF generation.

## User Review Required

> [!IMPORTANT]
> The calculation logic will follow current Brazilian labor laws (CLT). Do you have specific collective bargaining agreements (CCT) or custom rules that should be parameterized beyond the standard legal requirements?

- Do you prefer a specific PDF library (like `jspdf` or `react-pdf`) for the professional demonstrative?
- Should the "Rescisão" dashboard be integrated into the existing main dashboard or stay as a standalone view within the tool?

## Proposed Changes

### Database (Supabase)
- Create `labor_termination_calculations` table to store main calculation data.
- Create `termination_items` (verbas) and `termination_deductions` (descontos) tables.
- Create `termination_history` for audit logging.
- Add RLS policies and grants.

### Backend (Calculations Engine)
- Implement a `TerminationEngine` class to handle standard CLT calculations (13th, Vacation, Notice Period, FGTS, INSS, IRRF).
- Support for "Memória de Cálculo" (storing how each value was reached).

### UI/UX
- **Dashboard**: Overview of recent calculations and totals.
- **Wizard**: 10-step form with persistence across steps.
- **Validation**: Real-time checks for inconsistent dates, missing data, and legal conflicts.
- **Manual Overrides**: UI for counter-adjustments with mandatory justification.
- **Audit View**: Timeline of changes.

### Reporting
- PDF generator for the professional termination statement.

## Technical Details
- Use `lucide-react` for iconography.
- Use `date-fns` for complex date math (termination vs admission, vacation avos).
- Implement persistent state in the wizard using `react-hook-form` and local storage (or database drafts).
- Styled with Tailwind CSS (predominantly professional blue theme).
