export const serve = (handler: (req: Request) => Response | Promise<Response>) => Deno.serve(handler);
