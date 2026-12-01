// The two Deno APIs the functions use, so the editor and `tsc` check them without the Deno plugin.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};
