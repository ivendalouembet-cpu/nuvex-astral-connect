// Nuvex ASTRAL Connect — Interface administrateur (page statique servie en edge function).
// Toute la logique vit côté navigateur (supabase-js + RLS) : cette fonction ne fait
// que distribuer le fichier HTML. Aucune clé secrète n'est exposée ici.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const html = await Deno.readTextFile(new URL("./admin.html", import.meta.url));

Deno.serve(async (_req: Request) => {
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
});
