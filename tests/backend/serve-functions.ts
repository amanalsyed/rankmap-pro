// Runs the real edge functions in one Deno process, routed by name like the hosted gateway.
const root = new URL('../../supabase/functions/', import.meta.url);
const handlers = new Map<string, (req: Request) => Response | Promise<Response>>();
const realServe = Deno.serve;

for (const entry of Deno.readDirSync(root)) {
  if (!entry.isDirectory || entry.name.startsWith('_')) continue;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (handler: any) => handlers.set(entry.name, handler);
  await import(new URL(`${entry.name}/index.ts`, root).href);
}

realServe({ port: Number(Deno.env.get('FUNCTIONS_PORT')), hostname: '127.0.0.1' }, (req) => {
  const handler = handlers.get(new URL(req.url).pathname.split('/')[1]);
  return handler ? handler(req) : new Response('not found', { status: 404 });
});
console.log('functions ready:', [...handlers.keys()].sort().join(', '));
