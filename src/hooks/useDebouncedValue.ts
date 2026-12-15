import { useEffect, useState } from "react";

/**
 * Retorna o valor apenas depois que o usuário parar de digitar por `delay` ms.
 * Evita uma consulta ao banco por tecla pressionada.
 */
export function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

export default useDebouncedValue;
