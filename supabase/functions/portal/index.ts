// Nuvex ASTRAL Connect — portail captif (page statique servie en edge function).
// Appelée par CoovaChilli (DD-WRT) quand un appareil rejoint le WiFi sans être
// authentifié. Le formulaire soumet ensuite directement au NAS local
// (http://<uamip>:<uamport>/logon) — c'est CoovaChilli, via le pont RADIUS
// local, qui valide réellement le voucher. Cette page ne fait qu'afficher et
// soumettre ; elle ne contient aucune clé secrète.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const html = await Deno.readTextFile(new URL("./portal.html", import.meta.url));

Deno.serve(async (_req: Request) => {
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
});
