// Nuvex ASTRAL Connect — API du portail captif.
// Lecture seule : vérifie un code voucher et renvoie son statut, son forfait et
// le temps restant, SANS jamais renvoyer le secret ni son empreinte (secret_hash).
// L'authentification réelle (qui ouvre l'accès Internet) se fait toujours via
// CoovaChilli → le pont RADIUS → cette même base de données, pas ici.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS_HEADERS, "content-type": "application/json; charset=utf-8" },
    });

  if (!code) return json({ found: false, message: "Code manquant." }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: voucher, error } = await supabase
    .from("vouchers")
    .select("status, time_limit_minutes, time_used_minutes, expires_at, plans(name, duration_minutes)")
    .eq("code", code)
    .maybeSingle();

  if (error) return json({ found: false, message: "Erreur serveur." }, 500);
  if (!voucher) return json({ found: false, message: "Code inconnu." });

  const expired = voucher.expires_at ? new Date(voucher.expires_at).getTime() < Date.now() : false;
  const durationMinutes = voucher.time_limit_minutes ?? voucher.plans?.duration_minutes ?? null;
  const remainingMinutes = durationMinutes != null
    ? Math.max(0, durationMinutes - (voucher.time_used_minutes ?? 0))
    : null;

  return json({
    found: true,
    status: voucher.status,
    expired,
    planName: voucher.plans?.name ?? null,
    remainingMinutes,
  });
});
