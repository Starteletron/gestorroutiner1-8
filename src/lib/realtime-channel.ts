/**
 * Gera um tópico de canal Realtime único por instância de componente.
 *
 * O Supabase devolve o MESMO canal quando o tópico já existe; se um segundo
 * componente (ou uma remontagem do React) tentar registrar `postgres_changes`
 * nesse canal já inscrito, o Realtime lança:
 *   "cannot add 'postgres_changes' callbacks for realtime:<topico> after 'subscribe()'".
 *
 * Use sempre que o canal for criado dentro de um `useEffect` de componente:
 *   supabase.channel(uniqueChannelTopic(`minha-tela-${id}`))
 */
let counter = 0;

export function uniqueChannelTopic(base: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${base}-${counter}-${rand}`;
}

export default uniqueChannelTopic;
