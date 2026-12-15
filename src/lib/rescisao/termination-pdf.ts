import { TerminationResult } from "@/lib/rescisao/termination-engine";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export class TerminationPDF {
  static async generate(result: TerminationResult, employeeData: any, companyData: any) {
    // In a real implementation, we would use jspdf or react-pdf.
    // Since I cannot add new heavy dependencies easily without verification,
    // I will implement a print-friendly window approach or a placeholder for now.
    
    const formatCurrency = (val: number) => 
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const html = `
      <html>
        <head>
          <title>Demonstrativo de Rescisão - ${employeeData.employee_name}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #333; }
            .header { border-bottom: 2px solid #eee; margin-bottom: 20px; padding-bottom: 10px; }
            .company-info { font-size: 14px; margin-bottom: 20px; }
            .employee-info { background: #f9f9f9; padding: 15px; border-radius: 8px; margin-bottom: 20px; display: grid; grid-template-cols: 1fr 1fr; gap: 10px; }
            .employee-info div { font-size: 13px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th { text-align: left; background: #f0f0f0; padding: 10px; font-size: 12px; }
            td { padding: 10px; border-bottom: 1px solid #eee; font-size: 12px; }
            .text-right { text-align: right; }
            .summary { margin-top: 30px; border-top: 2px solid #eee; padding-top: 20px; }
            .summary-row { display: flex; justify-content: space-between; margin-bottom: 5px; font-weight: bold; }
            .total-row { font-size: 18px; color: #2563eb; border-top: 1px solid #eee; padding-top: 10px; margin-top: 10px; }
            .footer { margin-top: 50px; font-size: 10px; color: #999; text-align: center; }
            .signature-area { margin-top: 100px; display: grid; grid-template-columns: 1fr 1fr; gap: 50px; }
            .signature-box { border-top: 1px solid #000; text-align: center; padding-top: 10px; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Demonstrativo de Rescisão de Contrato</h1>
          </div>
          
          <div class="company-info">
            <strong>${companyData?.name || 'Empresa Contratante'}</strong><br>
            Cálculo realizado em: ${format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </div>

          <div class="employee-info">
            <div><strong>Funcionário:</strong> ${employeeData.employee_name}</div>
            <div><strong>CPF:</strong> ${employeeData.employee_cpf}</div>
            <div><strong>Admissão:</strong> ${format(new Date(employeeData.dataAdmissao), 'dd/MM/yyyy')}</div>
            <div><strong>Desligamento:</strong> ${format(new Date(employeeData.dataDesligamento), 'dd/MM/yyyy')}</div>
            <div><strong>Salário Base:</strong> ${formatCurrency(employeeData.salarioBase)}</div>
            <div><strong>Tipo:</strong> ${employeeData.tipoRescisao.replace(/_/g, ' ')}</div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Base</th>
                <th>Ref/Qtde</th>
                <th class="text-right">Proventos</th>
                <th class="text-right">Descontos</th>
              </tr>
            </thead>
            <tbody>
              ${result.verbas.map(v => `
                <tr>
                  <td>${v.descricao}</td>
                  <td>${formatCurrency(v.base)}</td>
                  <td>${v.quantidade}</td>
                  <td class="text-right">${formatCurrency(v.valor)}</td>
                  <td class="text-right">-</td>
                </tr>
              `).join('')}
              ${result.descontos.map(d => `
                <tr>
                  <td>${d.descricao}</td>
                  <td>${formatCurrency(d.base)}</td>
                  <td>${d.percentual}%</td>
                  <td class="text-right">-</td>
                  <td class="text-right">${formatCurrency(d.valor)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="summary">
            <div class="summary-row">
              <span>Total de Proventos:</span>
              <span>${formatCurrency(result.resumo.totalProventos)}</span>
            </div>
            <div class="summary-row">
              <span>Total de Descontos:</span>
              <span>${formatCurrency(result.resumo.totalDescontos)}</span>
            </div>
            <div class="summary-row total-row">
              <span>Valor Líquido a Receber:</span>
              <span>${formatCurrency(result.resumo.valorLiquido)}</span>
            </div>
          </div>

          <div class="signature-area">
            <div class="signature-box">Assinatura da Empresa</div>
            <div class="signature-box">Assinatura do Funcionário</div>
          </div>

          <div class="footer">
            Este documento é um demonstrativo auxiliar e não substitui o Termo de Rescisão de Contrato de Trabalho (TRCT) oficial.
          </div>

          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  }
}
