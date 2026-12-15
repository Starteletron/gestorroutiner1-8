import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify authentication
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      console.error('Missing or invalid Authorization header');
      return new Response(
        JSON.stringify({ error: 'Não autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const jwtClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await jwtClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      console.error('Token validation failed:', claimsError?.message);
      return new Response(
        JSON.stringify({ error: 'Token inválido' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Authenticated user:', claimsData.claims.sub);

    const { transactions, categories, rules, images } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    // If images are provided (PDF converted to images), use vision to extract transactions
    if (images && images.length > 0) {
      console.log(`Processing ${images.length} images from PDF`);
      
      const extractionPrompt = `Você é um especialista em leitura de extratos bancários.

Sua tarefa é extrair TODAS as linhas de transação visíveis nesta(s) imagem(ns), SEM EXCEÇÃO e SEM AGRUPAR/DEDUPLICAR.

REGRA CRÍTICA DE NÃO-DEDUPLICAÇÃO:
- Cada linha do extrato é uma transação independente, mesmo que tenha descrição, valor, data ou código IDÊNTICOS a outra linha.
- Se "TARIFA BANCARIA" aparece 5 vezes, retorne 5 itens no array.
- Se houver duas linhas "PIX RECEBIDO 100,00" no mesmo dia, retorne as DUAS.
- NUNCA omita uma linha por achar que é repetida — repetições são reais e devem ser preservadas.
- Conte mentalmente quantas linhas de transação existem em cada página e garanta que o array final tenha esse total.

Para cada transação retorne:
- descricao: texto exato do histórico
- valor: número (positivo = crédito/entrada, negativo = débito/saída)
- data: YYYY-MM-DD (se a linha não tiver data, herde da linha anterior com data; ano padrão 2026)
- codigo: número do documento / Dcto / ID, se houver (pode repetir entre linhas — está OK)

Inclua TUDO: tarifas bancárias, IOF, impostos, PIX, TED, DOC, cestas de serviço, juros, estornos, rendimentos, resgates.

NÃO inclua: linhas de "SALDO ANTERIOR", "SALDO DO DIA", "SALDO FINAL", subtotais e cabeçalhos.

Responda APENAS com um JSON array puro, sem markdown, sem comentários, exemplo:
[{"descricao":"PIX RECEBIDO","valor":1500.00,"data":"2026-05-04","codigo":"12345"},{"descricao":"TARIFA BANCARIA","valor":-6.38,"data":"2026-05-04","codigo":null}]`;

      const messageContent: any[] = [{ type: 'text', text: extractionPrompt }];
      
      for (const imageBase64 of images) {
        messageContent.push({
          type: 'image_url',
          image_url: { url: imageBase64 }
        });
      }

      const extractionResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'google/gemini-2.5-pro',
          messages: [{ role: 'user', content: messageContent }],
        }),
      });

      if (!extractionResponse.ok) {
        const errorText = await extractionResponse.text();
        console.error('AI extraction error:', errorText);
        
        if (extractionResponse.status === 429) {
          return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }), {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        if (extractionResponse.status === 402) {
          return new Response(JSON.stringify({ error: 'Payment required. Please add credits.' }), {
            status: 402,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        throw new Error('Failed to extract transactions from images');
      }

      const extractionData = await extractionResponse.json();
      const extractedContent = extractionData.choices?.[0]?.message?.content || '[]';
      
      let extractedTransactions;
      try {
        extractedTransactions = JSON.parse(extractedContent.replace(/```json\n?|\n?```/g, ''));
      } catch {
        console.error('Failed to parse extracted transactions:', extractedContent);
        return new Response(JSON.stringify({ 
          error: 'Não foi possível extrair transações da imagem. Tente um arquivo mais nítido.' 
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Now categorize the extracted transactions
      const categorizedAnalysis = await categorizeTransactions(
        extractedTransactions, 
        categories, 
        rules, 
        LOVABLE_API_KEY
      );

      return new Response(JSON.stringify({ 
        extractedTransactions,
        analysis: categorizedAnalysis 
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Standard flow: categorize provided transactions
    const analysis = await categorizeTransactions(transactions, categories, rules, LOVABLE_API_KEY);

    return new Response(JSON.stringify({ analysis }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Error in analyze-bank-statement:', err);
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function categorizeTransactions(
  transactions: any[], 
  categories: any[], 
  rules: any[] | undefined,
  apiKey: string
) {
  // First, apply manual rules if provided
  const rulesApplied = transactions.map((t: any) => {
    if (rules && rules.length > 0) {
      const descLower = t.descricao.toLowerCase();
      const transactionTipo = t.valor > 0 ? 'receita' : 'despesa';
      const transactionMovimento = t.valor > 0 ? 'entrada' : 'saida';
      const absVal = Math.abs(t.valor);
      const sortedRules = [...rules].sort((a, b) => (b.prioridade || 0) - (a.prioridade || 0));
      let blockedByConditions = false;
      let blockedConditionsLabel = '';

      for (const rule of sortedRules) {
        if (!rule.ativo) continue;
        if (!descLower.includes(rule.termo_busca.toLowerCase())) continue;

        const condicaoTipo = rule.condicao_tipo || 'qualquer';
        const condicaoMov = rule.condicao_movimento || 'qualquer';
        const condicaoValor = rule.condicao_valor || 'qualquer';
        const valMin = rule.valor_min != null ? Number(rule.valor_min) : null;
        const valMax = rule.valor_max != null ? Number(rule.valor_max) : null;

        const conditions = [];
        if (condicaoTipo !== 'qualquer') conditions.push(`tipo: ${condicaoTipo}`);
        if (condicaoMov !== 'qualquer') conditions.push(`mov: ${condicaoMov}`);
        if (condicaoValor === 'acima') conditions.push(`valor > ${valMin}`);
        if (condicaoValor === 'abaixo') conditions.push(`valor < ${valMin}`);
        if (condicaoValor === 'igual') conditions.push(`valor = ${valMin}`);
        if (condicaoValor === 'entre') conditions.push(`valor ${valMin}-${valMax}`);

        const tipoMatches = condicaoTipo === 'qualquer' || condicaoTipo === transactionTipo;
        const movimentoMatches = condicaoMov === 'qualquer' || condicaoMov === transactionMovimento;
        const valorMatches = condicaoValor === 'qualquer'
          || (condicaoValor === 'acima' && valMin != null && absVal > valMin)
          || (condicaoValor === 'abaixo' && valMin != null && absVal < valMin)
          || (condicaoValor === 'igual' && valMin != null && Math.abs(absVal - valMin) <= 0.01)
          || (condicaoValor === 'entre' && valMin != null && valMax != null && absVal >= valMin && absVal <= valMax);

        if (!tipoMatches || !movimentoMatches || !valorMatches) {
          blockedByConditions = true;
          blockedConditionsLabel = conditions.join(', ');
          continue;
        }

        return {
          ...t,
          ruleMatched: true,
          ruleBlocked: false,
          tipo: rule.tipo,
          categoria_id: rule.categoria_id,
          categoria_nome: rule.categoria_nome,
          natureza_contabil: rule.natureza_contabil || 'operacional',
          confianca: 1.0,
          justificativa: `Regra automática: "${rule.termo_busca}"${conditions.length ? ` (${conditions.join(', ')})` : ''}`,
        };
      }

      if (blockedByConditions) {
        return {
          ...t,
          ruleMatched: false,
          ruleBlocked: true,
          confianca: 0,
          justificativa: `Lançamento fora das condições da regra${blockedConditionsLabel ? ` (${blockedConditionsLabel})` : ''}`,
        };
      }
    }

    return { ...t, ruleMatched: false, ruleBlocked: false };
  });

  // Separate transactions that need AI categorization
  const needsAI = rulesApplied.filter((t: any) => !t.ruleMatched && !t.ruleBlocked);
  
  if (needsAI.length === 0) {
    return rulesApplied.map((t: any) => ({
      tipo: t.tipo || (t.valor > 0 ? 'receita' : 'despesa'),
      categoria_id: t.categoria_id || null,
      categoria_nome: t.categoria_nome || null,
      confianca: t.confianca || 0.5,
      justificativa: t.justificativa || 'Sem correspondência',
    }));
  }

  // Use AI for remaining transactions
  const prompt = `Você é um assistente de categorização de transações bancárias.
    
Categorias disponíveis:
${categories.map((c: any) => `- ${c.nome} (${c.tipo}) - ID: ${c.id}`).join('\n')}

Transações para categorizar:
${needsAI.map((t: any, i: number) => `${i + 1}. "${t.descricao}" - R$ ${t.valor}`).join('\n')}

Para cada transação, retorne um JSON array com objetos contendo:
- tipo: "receita" ou "despesa"
- categoria_id: ID da categoria mais adequada ou null
- categoria_nome: nome da categoria ou null
- confianca: número de 0 a 1 indicando confiança
- justificativa: breve explicação

Responda APENAS com o JSON array, sem markdown.`;

  const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'google/gemini-2.0-flash-exp',
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    console.error('AI categorization failed:', await response.text());
    // Return default categorization
    return rulesApplied.map((t: any) => ({
      tipo: t.tipo || (t.valor > 0 ? 'receita' : 'despesa'),
      categoria_id: t.categoria_id || null,
      categoria_nome: t.categoria_nome || null,
      confianca: t.confianca || 0.3,
      justificativa: t.justificativa || 'Categorização automática',
    }));
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '[]';
  
  let aiAnalysis;
  try {
    aiAnalysis = JSON.parse(content.replace(/```json\n?|\n?```/g, ''));
  } catch {
    aiAnalysis = needsAI.map((t: any) => ({
      tipo: t.valor > 0 ? 'receita' : 'despesa',
      categoria_id: null,
      categoria_nome: null,
      confianca: 0.3,
      justificativa: 'Categorização automática falhou',
    }));
  }

  // Merge results maintaining original order
  let aiIndex = 0;
  return rulesApplied.map((t: any) => {
    if (t.ruleMatched) {
      return {
        tipo: t.tipo,
        categoria_id: t.categoria_id,
        categoria_nome: t.categoria_nome,
        confianca: t.confianca,
        justificativa: t.justificativa,
      };
    }
    const aiResult = aiAnalysis[aiIndex++] || {
      tipo: t.valor > 0 ? 'receita' : 'despesa',
      categoria_id: null,
      categoria_nome: null,
      confianca: 0.3,
      justificativa: 'Sem categorização',
    };
    return aiResult;
  });
}