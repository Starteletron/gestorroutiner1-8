import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface OrderItem {
  nome: string;
  quantidade: number;
  preco_unitario: number;
  preco_total: number;
}

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function buildConfirmationEmailHtml(
  storeName: string,
  orderNumber: string,
  customerName: string,
  items: OrderItem[],
  formaPagamento: string,
  total: number,
  formaEntrega?: string
): string {
  const paymentLabels: Record<string, string> = {
    pix: "Pix",
    dinheiro: "Dinheiro",
    cartao_credito: "Cartão de Crédito",
    cartao_debito: "Cartão de Débito",
    boleto: "Boleto",
    financiamento: "Financiamento",
  };

  const deliveryLabels: Record<string, string> = {
    retirada: "Retirada na Loja",
    entrega: "Entrega",
    correios: "Correios",
  };

  const itemsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333">${item.nome}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:center">${item.quantidade}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:right">${formatPrice(item.preco_unitario)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#555;text-align:right;font-weight:600">${formatPrice(item.preco_total)}</td>
      </tr>`
    )
    .join("");

  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

  let deliveryHtml = "";
  if (formaEntrega) {
    deliveryHtml = `
    <tr>
      <td style="padding:8px 0;font-size:14px;color:#666">Forma de entrega:</td>
      <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${deliveryLabels[formaEntrega] || formaEntrega}</td>
    </tr>`;
  }

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
        <tr>
          <td style="background:#16a34a;padding:28px 32px;text-align:center">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700">✅ Pedido Confirmado!</h1>
            <p style="margin:6px 0 0;color:#dcfce7;font-size:13px">${storeName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#f0fdf4;border-radius:8px;padding:16px 20px">
                  <table width="100%">
                    <tr>
                      <td>
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Pedido</span><br>
                        <span style="font-size:20px;font-weight:700;color:#166534">#${orderNumber}</span>
                      </td>
                      <td style="text-align:right">
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Confirmado em</span><br>
                        <span style="font-size:14px;color:#333">${dateStr}</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <p style="margin:0;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Cliente</p>
            <p style="margin:4px 0 0;font-size:16px;font-weight:600;color:#333">${customerName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e8e8e8;border-radius:8px;overflow:hidden">
              <thead>
                <tr style="background:#f8f8fa">
                  <th style="padding:10px 12px;text-align:left;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Produto</th>
                  <th style="padding:10px 12px;text-align:center;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Qtd</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Unitário</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Subtotal</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px">
            <table width="100%">
              <tr>
                <td style="padding:8px 0;font-size:14px;color:#666">Forma de pagamento:</td>
                <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${paymentLabels[formaPagamento] || formaPagamento}</td>
              </tr>
              ${deliveryHtml}
              <tr>
                <td style="padding:12px 0;font-size:18px;font-weight:700;color:#166534;border-top:2px solid #e8e8e8">Total:</td>
                <td style="padding:12px 0;font-size:22px;font-weight:700;color:#16a34a;text-align:right;border-top:2px solid #e8e8e8">${formatPrice(total)}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 32px;background:#f0fdf4;text-align:center">
            <p style="margin:0;font-size:14px;color:#166534;font-weight:600">🎉 Seu pedido foi confirmado e está sendo processado!</p>
          </td>
        </tr>
        <tr>
          <td style="background:#f8f8fa;padding:20px 32px;text-align:center;border-top:1px solid #e8e8e8">
            <p style="margin:0;font-size:12px;color:#999">E-mail enviado automaticamente pelo Gestor Routiner</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildNFEmailHtml(
  storeName: string,
  orderNumber: string,
  customerName: string,
  nfNumber: string,
  items: OrderItem[],
  formaPagamento: string,
  total: number,
  formaEntrega?: string,
  nfFileUrl?: string
): string {
  const paymentLabels: Record<string, string> = {
    pix: "Pix",
    dinheiro: "Dinheiro",
    cartao_credito: "Cartão de Crédito",
    cartao_debito: "Cartão de Débito",
    boleto: "Boleto",
    financiamento: "Financiamento",
  };

  const deliveryLabels: Record<string, string> = {
    retirada: "Retirada na Loja",
    entrega: "Entrega",
    correios: "Correios",
  };

  const itemsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333">${item.nome}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:center">${item.quantidade}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:right">${formatPrice(item.preco_unitario)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#555;text-align:right;font-weight:600">${formatPrice(item.preco_total)}</td>
      </tr>`
    )
    .join("");

  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

  let deliveryHtml = "";
  if (formaEntrega) {
    deliveryHtml = `
    <tr>
      <td style="padding:8px 0;font-size:14px;color:#666">Forma de entrega:</td>
      <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${deliveryLabels[formaEntrega] || formaEntrega}</td>
    </tr>`;
  }

  let nfFileHtml = "";
  if (nfFileUrl) {
    nfFileHtml = `
        <tr>
          <td style="padding:16px 32px;text-align:center">
            <a href="${nfFileUrl}" target="_blank" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">
              📄 Baixar Nota Fiscal
            </a>
          </td>
        </tr>`;
  }

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
        <tr>
          <td style="background:#2563eb;padding:28px 32px;text-align:center">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700">📄 Nota Fiscal Emitida</h1>
            <p style="margin:6px 0 0;color:#dbeafe;font-size:13px">${storeName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#eff6ff;border-radius:8px;padding:16px 20px">
                  <table width="100%">
                    <tr>
                      <td>
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Pedido</span><br>
                        <span style="font-size:20px;font-weight:700;color:#1e40af">#${orderNumber}</span>
                      </td>
                      <td style="text-align:center">
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Nota Fiscal</span><br>
                        <span style="font-size:20px;font-weight:700;color:#1e40af">${nfNumber}</span>
                      </td>
                      <td style="text-align:right">
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Emitida em</span><br>
                        <span style="font-size:14px;color:#333">${dateStr}</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <p style="margin:0;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Cliente</p>
            <p style="margin:4px 0 0;font-size:16px;font-weight:600;color:#333">${customerName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e8e8e8;border-radius:8px;overflow:hidden">
              <thead>
                <tr style="background:#f8f8fa">
                  <th style="padding:10px 12px;text-align:left;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Produto</th>
                  <th style="padding:10px 12px;text-align:center;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Qtd</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Unitário</th>
                  <th style="padding:10px 12px;text-align:right;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px">Subtotal</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px">
            <table width="100%">
              <tr>
                <td style="padding:8px 0;font-size:14px;color:#666">Forma de pagamento:</td>
                <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${paymentLabels[formaPagamento] || formaPagamento}</td>
              </tr>
              ${deliveryHtml}
              <tr>
                <td style="padding:12px 0;font-size:18px;font-weight:700;color:#1e40af;border-top:2px solid #e8e8e8">Total:</td>
                <td style="padding:12px 0;font-size:22px;font-weight:700;color:#2563eb;text-align:right;border-top:2px solid #e8e8e8">${formatPrice(total)}</td>
              </tr>
            </table>
          </td>
        </tr>
        ${nfFileHtml}
        <tr>
          <td style="padding:16px 32px;background:#eff6ff;text-align:center">
            <p style="margin:0;font-size:14px;color:#1e40af;font-weight:600">📋 A nota fiscal do seu pedido foi emitida com sucesso!</p>
          </td>
        </tr>
        <tr>
          <td style="background:#f8f8fa;padding:20px 32px;text-align:center;border-top:1px solid #e8e8e8">
            <p style="margin:0;font-size:12px;color:#999">E-mail enviado automaticamente pelo Gestor Routiner</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildTermoAutorizacaoEmailHtml(
  storeName: string,
  orderNumber: string,
  customerName: string,
  autorizanteNome: string,
  recebedorNome: string,
  recebedorCpf: string,
  destinatarioNome: string,
  signedDocUrl?: string
): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

  let downloadBtn = "";
  if (signedDocUrl) {
    downloadBtn = `
        <tr>
          <td style="padding:16px 32px;text-align:center">
            <a href="${signedDocUrl}" target="_blank" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">
              📎 Baixar Termo Assinado
            </a>
          </td>
        </tr>`;
  }

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
        <tr>
          <td style="background:#7c3aed;padding:28px 32px;text-align:center">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700">📋 Termo de Autorização de Retirada</h1>
            <p style="margin:6px 0 0;color:#ede9fe;font-size:13px">${storeName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#f5f3ff;border-radius:8px;padding:16px 20px">
                  <table width="100%">
                    <tr>
                      <td>
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Pedido</span><br>
                        <span style="font-size:20px;font-weight:700;color:#5b21b6">#${orderNumber}</span>
                      </td>
                      <td style="text-align:right">
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Data</span><br>
                        <span style="font-size:14px;color:#333">${dateStr}</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <table width="100%" style="border:1px solid #e8e8e8;border-radius:8px;overflow:hidden">
              <tr style="background:#f8f8fa">
                <td colspan="2" style="padding:10px 16px;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px;font-weight:600">Detalhes da Autorização</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Autorizado por:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${autorizanteNome}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Recebedor:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${recebedorNome} (CPF: ${recebedorCpf})</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Destinatário:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${destinatarioNome}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666">Cliente:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600">${customerName}</td>
              </tr>
            </table>
          </td>
        </tr>
        ${downloadBtn}
        <tr>
          <td style="padding:16px 32px;background:#f5f3ff;text-align:center">
            <p style="margin:0;font-size:14px;color:#5b21b6;font-weight:600">✅ O termo de autorização de retirada foi assinado e anexado ao pedido.</p>
          </td>
        </tr>
        <tr>
          <td style="background:#f8f8fa;padding:20px 32px;text-align:center;border-top:1px solid #e8e8e8">
            <p style="margin:0;font-size:12px;color:#999">E-mail enviado automaticamente pelo Gestor Routiner</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildRetiradaMercadoriaEmailHtml(
  storeName: string,
  orderNumber: string,
  customerName: string,
  retiradoPor: string,
  retiradoCpf: string,
  produtoNome: string,
  quantidade: number,
  dataHoraRetirada: string,
  observacao?: string,
  fotoUrl?: string,
  selfieUrl?: string,
  assinaturaUrl?: string
): string {
  const now = new Date();
  const dateStr = dataHoraRetirada
    ? new Date(dataHoraRetirada).toLocaleDateString("pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
      })
    : now.toLocaleDateString("pt-BR", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
      });

  const cpfFormatted = retiradoCpf
    ? `${retiradoCpf.slice(0,3)}.${retiradoCpf.slice(3,6)}.${retiradoCpf.slice(6,9)}-${retiradoCpf.slice(9)}`
    : "N/A";

  let fotosHtml = "";
  if (fotoUrl) {
    let urls: string[] = [];
    try { urls = JSON.parse(fotoUrl); } catch { urls = [fotoUrl]; }
    const imgCells = urls.map(u => `<td style="padding:4px"><img src="${u}" alt="Foto mercadoria" width="120" height="120" style="width:120px;height:120px;object-fit:cover;border-radius:8px;border:1px solid #e8e8e8;display:block" /></td>`).join("");
    fotosHtml = `
        <tr>
          <td style="padding:16px 32px">
            <p style="margin:0 0 8px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Fotos da Mercadoria</p>
            <table cellpadding="0" cellspacing="0"><tr>${imgCells}</tr></table>
          </td>
        </tr>`;
  }

  let selfieHtml = "";
  if (selfieUrl) {
    selfieHtml = `
        <tr>
          <td style="padding:0 32px 16px">
            <p style="margin:0 0 8px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Selfie (Comprovação Biométrica)</p>
            <img src="${selfieUrl}" alt="Selfie retirada" width="100" height="100" style="width:100px;height:100px;object-fit:cover;border-radius:50%;border:3px solid #f59e0b;display:block" />
          </td>
        </tr>`;
  }

  let assinaturaHtml = "";
  if (assinaturaUrl) {
    assinaturaHtml = `
        <tr>
          <td style="padding:0 32px 16px">
            <p style="margin:0 0 8px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Assinatura</p>
            <img src="${assinaturaUrl}" alt="Assinatura" width="200" height="80" style="max-width:200px;height:80px;object-fit:contain;border:1px solid #e8e8e8;border-radius:8px;padding:4px;background:#fff;display:block" />
          </td>
        </tr>`;
  }

  let obsHtml = "";
  if (observacao) {
    obsHtml = `
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666">Observação:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333">${observacao}</td>
              </tr>`;
  }

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06)">
        <tr>
          <td style="background:#f59e0b;padding:28px 32px;text-align:center">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700">📦 Mercadoria Retirada</h1>
            <p style="margin:6px 0 0;color:#fef3c7;font-size:13px">${storeName}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#fffbeb;border-radius:8px;padding:16px 20px">
                  <table width="100%">
                    <tr>
                      <td>
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Pedido</span><br>
                        <span style="font-size:20px;font-weight:700;color:#92400e">#${orderNumber}</span>
                      </td>
                      <td style="text-align:right">
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Retirada em</span><br>
                        <span style="font-size:14px;color:#333">${dateStr}</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px 0">
            <table width="100%" style="border:1px solid #e8e8e8;border-radius:8px;overflow:hidden">
              <tr style="background:#f8f8fa">
                <td colspan="2" style="padding:10px 16px;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.5px;font-weight:600">Detalhes da Retirada</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Retirado por:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${retiradoPor}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">CPF:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${cpfFormatted}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Produto:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${produtoNome}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Quantidade:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${quantidade}</td>
              </tr>
              <tr>
                <td style="padding:10px 16px;font-size:13px;color:#666;border-bottom:1px solid #f0f0f0">Cliente:</td>
                <td style="padding:10px 16px;font-size:14px;color:#333;font-weight:600;border-bottom:1px solid #f0f0f0">${customerName}</td>
              </tr>
              ${obsHtml}
            </table>
          </td>
        </tr>
        ${fotosHtml}
        ${selfieHtml}
        ${assinaturaHtml}
        <tr>
          <td style="padding:16px 32px;background:#fffbeb;text-align:center">
            <p style="margin:0;font-size:14px;color:#92400e;font-weight:600">✅ A mercadoria foi retirada do estoque com comprovação biométrica.</p>
          </td>
        </tr>
        <tr>
          <td style="background:#f8f8fa;padding:20px 32px;text-align:center;border-top:1px solid #e8e8e8">
            <p style="margin:0;font-size:12px;color:#999">E-mail enviado automaticamente pelo Gestor Routiner</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const { company_id, order_number, customer_name, customer_email, items, forma_pagamento, total, forma_entrega, event_type, nf_number, nf_file_url, signed_doc_url, recebedor_nome, recebedor_cpf, autorizante_nome, destinatario_nome, retirado_por, retirado_cpf, produto_nome, quantidade, data_hora_retirada, observacao, foto_url, selfie_url, assinatura_url } = body;

    console.log("notify-order-confirmation called with event_type:", event_type, "nf_number:", nf_number, "foto_url:", foto_url, "selfie_url:", selfie_url, "assinatura_url:", assinatura_url);

    if (!company_id) {
      return new Response(
        JSON.stringify({ error: "company_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch store config for store name AND legacy email_pedidos
    const { data: storeConfig } = await supabase
      .from("company_store_config")
      .select("nome_loja, email_pedidos")
      .eq("company_id", company_id)
      .single();

    // Fetch email_notifications config
    const { data: companyData } = await supabase
      .from("companies")
      .select("configuracoes")
      .eq("id", company_id)
      .single();

    const emailNotifications = (companyData?.configuracoes as any)?.email_notifications;
    
    // Use the specific config based on event_type
    const eventKey = event_type === "emissao_nota_fiscal" ? "emissao_nota_fiscal" : event_type === "termo_autorizacao" ? "termo_autorizacao" : event_type === "retirada_mercadoria" ? "retirada_mercadoria" : "confirmacao_venda_site";
    const primaryConfig = emailNotifications?.[eventKey];

    console.log("Event key:", eventKey, "Config found:", !!primaryConfig, "Config:", JSON.stringify(primaryConfig));

    // If explicitly disabled, skip
    if (primaryConfig?.enabled === false) {
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: `${eventKey} notifications disabled` }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build email list
    let emailList: string[] = [];

    if (primaryConfig) {
      // Use specific event config
      if (Array.isArray(primaryConfig.emails_destinatarios) && primaryConfig.emails_destinatarios.length > 0) {
        emailList = [...primaryConfig.emails_destinatarios];
      }
      if (primaryConfig.notify_company && storeConfig?.email_pedidos) {
        const legacyEmails = storeConfig.email_pedidos.split(",").map((e: string) => e.trim()).filter(Boolean);
        emailList = [...new Set([...emailList, ...legacyEmails])];
      }
      if (primaryConfig.notify_client && customer_email) {
        emailList = [...new Set([...emailList, customer_email])];
      }
    } else {
      // Fallback: use legacy email_pedidos + customer
      if (storeConfig?.email_pedidos) {
        const legacyEmails = storeConfig.email_pedidos.split(",").map((e: string) => e.trim()).filter(Boolean);
        emailList = [...legacyEmails];
      }
      if (customer_email) {
        emailList = [...new Set([...emailList, customer_email])];
      }
    }

    console.log("Email list for", eventKey, ":", emailList);

    if (emailList.length === 0) {
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: "no valid email configured" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const storeName = storeConfig?.nome_loja || "Loja Virtual";
    
    // Build appropriate HTML and subject based on event type
    let html: string;
    let subject: string;

    if (event_type === "emissao_nota_fiscal") {
      html = buildNFEmailHtml(
        storeName,
        order_number || "N/A",
        customer_name || "Cliente",
        nf_number || "N/A",
        items || [],
        forma_pagamento || "pix",
        total || 0,
        forma_entrega,
        nf_file_url
      );
      subject = `📄 NF ${nf_number || "N/A"} Emitida — Pedido #${order_number || "N/A"} — ${customer_name || "Cliente"}`;
    } else if (event_type === "termo_autorizacao") {
      html = buildTermoAutorizacaoEmailHtml(
        storeName,
        order_number || "N/A",
        customer_name || "Cliente",
        autorizante_nome || "N/A",
        recebedor_nome || "N/A",
        recebedor_cpf || "N/A",
        destinatario_nome || "N/A",
        signed_doc_url
      );
      subject = `📋 Termo de Autorização — Pedido #${order_number || "N/A"} — ${customer_name || "Cliente"}`;
    } else if (event_type === "retirada_mercadoria") {
      html = buildRetiradaMercadoriaEmailHtml(
        storeName,
        order_number || "N/A",
        customer_name || "Cliente",
        retirado_por || "N/A",
        retirado_cpf || "",
        produto_nome || "Produto",
        quantidade || 1,
        data_hora_retirada || "",
        observacao,
        foto_url,
        selfie_url,
        assinatura_url
      );
      subject = `📦 Retirada Confirmada — Pedido #${order_number || "N/A"} — ${customer_name || "Cliente"}`;
    } else {
      html = buildConfirmationEmailHtml(
        storeName,
        order_number || "N/A",
        customer_name || "Cliente",
        items || [],
        forma_pagamento || "pix",
        total || 0,
        forma_entrega
      );
      subject = `✅ Pedido #${order_number || "N/A"} Confirmado — ${customer_name || "Cliente"}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: `${storeName} <noreply@gestorroutiner.com>`,
        to: emailList,
        subject,
        html,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const resendData = await resendResponse.json();

    if (!resendResponse.ok) {
      console.error("Resend error:", resendData);
      return new Response(
        JSON.stringify({ error: resendData.message || "Failed to send email" }),
        { status: resendResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, id: resendData.id, email_sent_to: emailList, event_type: eventKey }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("notify-order-confirmation error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
