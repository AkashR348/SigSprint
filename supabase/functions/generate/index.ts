import { handle } from '../_shared/handler.ts';

Deno.serve((request) => handle(request, (name) => Deno.env.get(name), { fetcher: fetch }));
