// Busca de clientes no PDV: sem diferença de acento, maiúscula, espaço extra ou pontuação de documento/telefone.

export interface SearchableCustomer {
  nome?: string | null; cpf_cnpj?: string | null; telefone?: string | null; email?: string | null;
  endereco_cidade?: string | null; endereco_uf?: string | null;
}

const fold = (s?: string | null) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const digits = (s?: string | null) => (s ?? "").replace(/\D/g, "");

/** Texto em que a busca procura: nome, documento, cidade, telefone e e-mail, mais documento e telefone só com números. */
export function customerSearchText(c: SearchableCustomer) {
  return [fold(c.nome), fold(c.cpf_cnpj), fold(c.endereco_cidade), fold(c.endereco_uf), fold(c.telefone), fold(c.email), digits(c.cpf_cnpj), digits(c.telefone)]
    .filter(Boolean).join(" ");
}

/** Todas as palavras digitadas precisam aparecer, em qualquer ordem; números valem com ou sem pontuação. */
export function matchesCustomerSearch(text: string, search: string) {
  const tokens = fold(search).split(" ").filter(Boolean);
  return tokens.every((t) => {
    if (text.includes(t)) return true;
    const d = digits(t);
    return d.length >= 2 && /^[\d.\-/()+]+$/.test(t) && text.includes(d);
  });
}

/** Mesma pessoa em dois cadastros: pelo documento ou, sem documento, pelo nome. */
export function customerIdentityKey(c: SearchableCustomer) {
  const doc = digits(c.cpf_cnpj);
  return doc ? `doc:${doc}` : `nome:${fold(c.nome)}`;
}

/** Junta ao PDV os cadastros de nota de serviço que ainda não existem como cliente do PDV, em ordem de nome. */
export function mergeCustomers<A extends SearchableCustomer, B extends SearchableCustomer>(pdv: A[], extras: B[]): (A | B)[] {
  const seen = new Set(pdv.map(customerIdentityKey));
  const out: (A | B)[] = [...pdv];
  for (const e of extras) {
    const k = customerIdentityKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out.sort((a, b) => fold(a.nome).localeCompare(fold(b.nome)));
}
