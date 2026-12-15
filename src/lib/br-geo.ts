/** Centróides aproximados dos estados brasileiros (para mapas e gráficos geográficos). */
export interface UfInfo {
  sigla: string;
  nome: string;
  regiao: string;
  lat: number;
  lng: number;
}

export const UF_LIST: UfInfo[] = [
  { sigla: "AC", nome: "Acre", regiao: "Norte", lat: -9.02, lng: -70.81 },
  { sigla: "AL", nome: "Alagoas", regiao: "Nordeste", lat: -9.57, lng: -36.78 },
  { sigla: "AP", nome: "Amapá", regiao: "Norte", lat: 1.41, lng: -51.77 },
  { sigla: "AM", nome: "Amazonas", regiao: "Norte", lat: -3.47, lng: -65.1 },
  { sigla: "BA", nome: "Bahia", regiao: "Nordeste", lat: -12.96, lng: -41.7 },
  { sigla: "CE", nome: "Ceará", regiao: "Nordeste", lat: -5.2, lng: -39.53 },
  { sigla: "DF", nome: "Distrito Federal", regiao: "Centro-Oeste", lat: -15.83, lng: -47.86 },
  { sigla: "ES", nome: "Espírito Santo", regiao: "Sudeste", lat: -19.19, lng: -40.34 },
  { sigla: "GO", nome: "Goiás", regiao: "Centro-Oeste", lat: -15.98, lng: -49.86 },
  { sigla: "MA", nome: "Maranhão", regiao: "Nordeste", lat: -5.42, lng: -45.44 },
  { sigla: "MT", nome: "Mato Grosso", regiao: "Centro-Oeste", lat: -12.64, lng: -55.42 },
  { sigla: "MS", nome: "Mato Grosso do Sul", regiao: "Centro-Oeste", lat: -20.51, lng: -54.54 },
  { sigla: "MG", nome: "Minas Gerais", regiao: "Sudeste", lat: -18.1, lng: -44.38 },
  { sigla: "PA", nome: "Pará", regiao: "Norte", lat: -3.79, lng: -52.48 },
  { sigla: "PB", nome: "Paraíba", regiao: "Nordeste", lat: -7.28, lng: -36.72 },
  { sigla: "PR", nome: "Paraná", regiao: "Sul", lat: -24.89, lng: -51.55 },
  { sigla: "PE", nome: "Pernambuco", regiao: "Nordeste", lat: -8.38, lng: -37.86 },
  { sigla: "PI", nome: "Piauí", regiao: "Nordeste", lat: -6.6, lng: -42.28 },
  { sigla: "RJ", nome: "Rio de Janeiro", regiao: "Sudeste", lat: -22.25, lng: -42.66 },
  { sigla: "RN", nome: "Rio Grande do Norte", regiao: "Nordeste", lat: -5.81, lng: -36.59 },
  { sigla: "RS", nome: "Rio Grande do Sul", regiao: "Sul", lat: -30.17, lng: -53.5 },
  { sigla: "RO", nome: "Rondônia", regiao: "Norte", lat: -10.83, lng: -63.34 },
  { sigla: "RR", nome: "Roraima", regiao: "Norte", lat: 1.99, lng: -61.33 },
  { sigla: "SC", nome: "Santa Catarina", regiao: "Sul", lat: -27.45, lng: -50.95 },
  { sigla: "SP", nome: "São Paulo", regiao: "Sudeste", lat: -22.19, lng: -48.79 },
  { sigla: "SE", nome: "Sergipe", regiao: "Nordeste", lat: -10.57, lng: -37.45 },
  { sigla: "TO", nome: "Tocantins", regiao: "Norte", lat: -10.17, lng: -48.29 },
];

export const UF_MAP: Record<string, UfInfo> = Object.fromEntries(
  UF_LIST.map((u) => [u.sigla, u])
);
