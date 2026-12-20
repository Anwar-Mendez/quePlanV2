// Tipos mínimos del runtime de Supabase Edge Functions para que `tsc` pueda
// revisar las funciones sin depender de Deno instalado en CI.
declare namespace Supabase {
  namespace ai {
    class Session {
      constructor(model: string);
      run(
        input: string,
        options?: { mean_pool?: boolean; normalize?: boolean },
      ): Promise<ArrayLike<number>>;
    }
  }
}

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
