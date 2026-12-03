// Logique de validation des vouchers, séparée du transport RADIUS/UDP pour
// pouvoir être testée sans serveur RADIUS réel ni clé Supabase (voir test.js).
const crypto = require('node:crypto');

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/** @param {import('@supabase/supabase-js').SupabaseClient} supabase */
async function handleAuth(supabase, code, secret) {
  const cleanCode = (code ?? '').trim().toUpperCase();
  if (!cleanCode) return { ok: false, reason: 'Code manquant' };

  const { data: voucher, error } = await supabase
    .from('vouchers')
    .select('id, plan_id, status, secret_hash, expires_at, time_limit_minutes, time_used_minutes, plans(duration_minutes)')
    .eq('code', cleanCode)
    .maybeSingle();

  if (error) return { ok: false, reason: 'Erreur serveur' };
  if (!voucher) return { ok: false, reason: 'Code inconnu' };

  if (secret) {
    const submittedHash = sha256Hex(secret.trim().toUpperCase());
    if (submittedHash !== voucher.secret_hash) return { ok: false, reason: 'Secret invalide' };
  }

  if (voucher.expires_at && new Date(voucher.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: 'Voucher expiré' };
  }

  const alreadyActive = voucher.status === 'activated' || voucher.status === 'in_use';
  const activable = voucher.status === 'available' || voucher.status === 'sold';
  if (!alreadyActive && !activable) {
    return { ok: false, reason: `Voucher non utilisable (statut : ${voucher.status})` };
  }

  if (activable) {
    await supabase
      .from('vouchers')
      .update({ status: 'activated', activated_at: new Date().toISOString(), first_connected_at: new Date().toISOString() })
      .eq('id', voucher.id)
      .in('status', ['available', 'sold']);
    await supabase.from('voucher_redemptions').insert({ voucher_id: voucher.id });
  }

  const durationMinutes = voucher.time_limit_minutes ?? voucher.plans?.duration_minutes ?? null;
  let sessionTimeoutSeconds;
  if (durationMinutes != null) {
    const remainingMinutes = Math.max(1, durationMinutes - (voucher.time_used_minutes ?? 0));
    sessionTimeoutSeconds = remainingMinutes * 60;
  }

  return { ok: true, voucherId: voucher.id, sessionTimeoutSeconds };
}

module.exports = { sha256Hex, handleAuth };
