declare module "https://deno.land/*";
declare module "https://deno.land/std@0.168.0/http/server.ts" {
  export function serve(
    handler: (req: Request) => Response | Promise<Response>,
  ): void;
}
declare module "https://esm.sh/*";
declare module "https://esm.sh/@supabase/supabase-js@2.7.1" {
  export function createClient(
    url: string,
    key: string,
    options?: any,
  ): any;
  export { createClient };
  const createClientDefault: typeof createClient;
  export default createClientDefault;
}

interface SupabaseClient {
  from(table: string): any;
}

declare module "https://esm.sh/@supabase/supabase-js@2.7.1" {
  export function createClient(
    url: string,
    key: string,
    options?: any,
  ): SupabaseClient;
}

declare global {
  const Deno: {
    env: {
      get(key: string): string | undefined;
    };
  };
}

export {};