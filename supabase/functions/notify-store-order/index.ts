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
  preco_original?: number;
  desconto_valor?: number;
  desconto_nome?: string | null;
}

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const levelLabels: Record<string, { label: string; emoji: string; color: string; bg: string }> = {
  bronze: { label: "Bronze", emoji: "🥉", color: "#92400e", bg: "#fef3c7" },
  prata: { label: "Prata", emoji: "🥈", color: "#475569", bg: "#f1f5f9" },
  ouro: { label: "Ouro", emoji: "🥇", color: "#92400e", bg: "#fef9c3" },
};

function buildEmailHtml(
  storeName: string,
  orderNumber: string,
  customerName: string,
  customerLevel: string,
  items: OrderItem[],
  formaPagamento: string,
  total: number,
  totalDesconto?: number,
  observacao?: string,
  comprovanteUrl?: string,
  parcelas?: number,
  entrada?: number,
  valorParcela?: number,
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

  const level = levelLabels[customerLevel] || levelLabels.bronze;

  const itemsHtml = items
    .map((item) => {
      const hasDiscount = item.desconto_valor && item.desconto_valor > 0;
      const priceCell = hasDiscount
        ? `<span style="text-decoration:line-through;color:#999;font-size:12px">${formatPrice(item.preco_original || item.preco_unitario + (item.desconto_valor || 0) / item.quantidade)}</span><br>${formatPrice(item.preco_unitario)}`
        : formatPrice(item.preco_unitario);
      const discountBadge = hasDiscount
        ? `<br><span style="display:inline-block;margin-top:4px;background:#dcfce7;color:#166534;font-size:10px;font-weight:600;padding:2px 6px;border-radius:4px">🏷️ ${item.desconto_nome || "Desconto"}: -${formatPrice(item.desconto_valor!)}</span>`
        : "";
      return `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333">${item.nome}${discountBadge}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:center">${item.quantidade}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:right">${priceCell}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#555;text-align:right;font-weight:600">${formatPrice(item.preco_total)}</td>
      </tr>`;
    })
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

  let paymentDetailsHtml = `
    <tr>
      <td style="padding:8px 0;font-size:14px;color:#666">Forma de pagamento:</td>
      <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${paymentLabels[formaPagamento] || formaPagamento}</td>
    </tr>`;

  if (parcelas && parcelas > 1 && entrada !== undefined && valorParcela !== undefined) {
    paymentDetailsHtml += `
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#666">Entrada (Pix):</td>
      <td style="padding:6px 0;font-size:13px;color:#333;text-align:right;font-weight:600">${formatPrice(entrada)}</td>
    </tr>
    <tr>
      <td style="padding:6px 0;font-size:13px;color:#666">Parcelas:</td>
      <td style="padding:6px 0;font-size:13px;color:#333;text-align:right;font-weight:600">${parcelas}x de ${formatPrice(valorParcela)}</td>
    </tr>`;
  }

  let deliveryHtml = "";
  if (formaEntrega) {
    deliveryHtml = `
    <tr>
      <td style="padding:8px 0;font-size:14px;color:#666">Forma de entrega:</td>
      <td style="padding:8px 0;font-size:14px;color:#333;text-align:right;font-weight:600">${deliveryLabels[formaEntrega] || formaEntrega}</td>
    </tr>`;
  }

  // Discount summary
  let discountSummaryHtml = "";
  if (totalDesconto && totalDesconto > 0) {
    discountSummaryHtml = `
    <tr>
      <td style="padding:8px 0;font-size:14px;color:#166534;font-weight:600">🏷️ Desconto total:</td>
      <td style="padding:8px 0;font-size:14px;color:#166534;text-align:right;font-weight:700">-${formatPrice(totalDesconto)}</td>
    </tr>`;
  }

  let comprovanteHtml = "";
  if (comprovanteUrl) {
    const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(comprovanteUrl);
    comprovanteHtml = `
        <tr>
          <td style="padding:20px 32px 0">
            <div style="padding:16px 20px;background:#f0fdf4;border-radius:8px;border-left:3px solid #22c55e">
              <p style="margin:0;font-size:12px;color:#166534;font-weight:600;text-transform:uppercase;letter-spacing:0.5px">📎 Comprovante de Pagamento</p>
              ${isImage ? `<div style="margin-top:12px"><img src="${comprovanteUrl}" alt="Comprovante" style="max-width:100%;border-radius:6px;border:1px solid #dcfce7" /></div>` : ""}
              <p style="margin:8px 0 0"><a href="${comprovanteUrl}" target="_blank" style="color:#16a34a;font-size:13px;font-weight:600;text-decoration:underline">Visualizar comprovante</a></p>
            </div>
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
        <!-- Header -->
        <tr>
          <td style="background:#1a1a2e;padding:28px 32px;text-align:center">
            <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700">${storeName}</h1>
            <p style="margin:6px 0 0;color:#a0a0b8;font-size:13px">Novo pedido recebido</p>
          </td>
        </tr>
        <!-- Order info -->
        <tr>
          <td style="padding:28px 32px 0">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:#f0f4ff;border-radius:8px;padding:16px 20px">
                  <table width="100%">
                    <tr>
                      <td>
                        <span style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Pedido</span><br>
                        <span style="font-size:20px;font-weight:700;color:#1a1a2e">#${orderNumber}</span>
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
        <!-- Customer -->
        <tr>
          <td style="padding:20px 32px 0">
            <p style="margin:0;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.5px">Cliente</p>
            <p style="margin:4px 0 0;font-size:16px;font-weight:600;color:#333">
              ${customerName}
              <span style="display:inline-block;margin-left:8px;background:${level.bg};color:${level.color};font-size:11px;font-weight:700;padding:3px 8px;border-radius:10px;vertical-align:middle">${level.emoji} ${level.label}</span>
            </p>
          </td>
        </tr>
        <!-- Items -->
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
        <!-- Payment & Total -->
        <tr>
          <td style="padding:20px 32px">
            <table width="100%">
              ${paymentDetailsHtml}
              ${deliveryHtml}
              ${discountSummaryHtml}
              <tr>
                <td style="padding:12px 0;font-size:18px;font-weight:700;color:#1a1a2e;border-top:2px solid #e8e8e8">Total:</td>
                <td style="padding:12px 0;font-size:22px;font-weight:700;color:#16a34a;text-align:right;border-top:2px solid #e8e8e8">${formatPrice(total)}</td>
              </tr>
            </table>
            ${observacao ? `<div style="margin-top:12px;padding:12px 16px;background:#fefce8;border-radius:8px;border-left:3px solid #eab308"><p style="margin:0;font-size:12px;color:#92400e;font-weight:600;text-transform:uppercase;letter-spacing:0.5px">Observação</p><p style="margin:4px 0 0;font-size:14px;color:#78350f">${observacao}</p></div>` : ""}
          </td>
        </tr>
        <!-- Comprovante -->
        ${comprovanteHtml}
        <!-- Footer -->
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
    const {
      company_id, order_number, customer_name, customer_level, items, forma_pagamento,
      total, total_desconto, observacao, comprovante_url, parcelas, entrada, valor_parcela, forma_entrega
    } = body;

    if (!company_id) {
      return new Response(
        JSON.stringify({ error: "company_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch store config for store name and legacy email_pedidos
    const { data: storeConfig, error: storeConfigError } = await supabase
      .from("company_store_config")
      .select("email_pedidos, nome_loja")
      .eq("company_id", company_id)
      .single();

    if (storeConfigError) {
      console.error("Failed to fetch store config:", storeConfigError);
      return new Response(
        JSON.stringify({ error: "Failed to fetch store config" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch email_notifications config from companies table
    const { data: companyData } = await supabase
      .from("companies")
      .select("configuracoes")
      .eq("id", company_id)
      .single();

    const emailNotifications = (companyData?.configuracoes as any)?.email_notifications;
    const pedidosSiteConfig = emailNotifications?.pedidos_site;

    // Build email list: prioritize new granular config, fallback to legacy email_pedidos
    let emailList: string[] = [];

    if (pedidosSiteConfig) {
      // If the event is explicitly disabled, skip sending
      if (pedidosSiteConfig.enabled === false) {
        return new Response(
          JSON.stringify({ success: true, skipped: true, reason: "pedidos_site notifications disabled" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Collect emails from the specific recipients list
      if (Array.isArray(pedidosSiteConfig.emails_destinatarios) && pedidosSiteConfig.emails_destinatarios.length > 0) {
        emailList = [...pedidosSiteConfig.emails_destinatarios];
      }

      // If notify_company is true, also add legacy email_pedidos from store config
      if (pedidosSiteConfig.notify_company && storeConfig?.email_pedidos) {
        const legacyEmails = storeConfig.email_pedidos.split(",").map((e: string) => e.trim()).filter((e: string) => e.length > 0);
        emailList = [...new Set([...emailList, ...legacyEmails])];
      }
    } else {
      // Legacy fallback: use email_pedidos from store config
      const emailRaw = storeConfig?.email_pedidos;
      if (emailRaw) {
        emailList = emailRaw.split(",").map((e: string) => e.trim()).filter((e: string) => e.length > 0);
      }
    }

    if (emailList.length === 0) {
      return new Response(
        JSON.stringify({ success: true, skipped: true, reason: "no valid email configured" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const storeName = storeConfig?.nome_loja || "Loja Virtual";
    const html = buildEmailHtml(
      storeName,
      order_number || "N/A",
      customer_name || "Cliente",
      customer_level || "bronze",
      items || [],
      forma_pagamento || "pix",
      total || 0,
      total_desconto,
      observacao,
      comprovante_url,
      parcelas,
      entrada,
      valor_parcela,
      forma_entrega
    );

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
        subject: `🛒 Novo Pedido #${order_number || "N/A"} — ${customer_name || "Cliente"}`,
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
      JSON.stringify({ success: true, id: resendData.id, email_sent_to: emailList }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("notify-store-order error:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
