// Pont RADIUS Nuvex ASTRAL Connect
// -----------------------------------------------------------------------
// Fait le lien entre le routeur (DD-WRT + CoovaChilli, sur le Linksys
// WRT54GL) et la table `vouchers` de Supabase. CoovaChilli envoie une
// requête RADIUS (Access-Request) quand quelqu'un saisit un code voucher
// sur la page de connexion WiFi ; ce pont vérifie le code dans la base de
// données réelle de l'application et répond Access-Accept ou Access-Reject.
//
// À lancer sur une machine qui reste allumée et sur le même réseau local
// que le Linksys (ex. ce PC portable). Voir README.md pour la marche à
// suivre complète. La logique de validation (testable sans réseau) vit
// dans logic.js — voir test.js pour la vérifier.
//
// ⚠️ Point à vérifier lors du premier essai réel : le mapping exact des
// champs envoyés par CoovaChilli (nom d'utilisateur / mot de passe) peut
// varier selon la configuration de chilli.conf. Ce pont suppose :
//   - User-Name   = le code du voucher (visible, imprimé sur le carnet)
//   - User-Password = le secret du voucher (cas d'un formulaire à 2 champs)
// Si la page de connexion n'a qu'un seul champ, le secret sera simplement
// absent : la validation se rabat alors sur le code seul (moins strict,
// mais fonctionnel pour un premier essai).
require('dotenv').config();
const dgram = require('node:dgram');
const radius = require('radius');
const { createClient } = require('@supabase/supabase-js');
const { handleAuth } = require('./logic');

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  RADIUS_SHARED_SECRET,
  RADIUS_AUTH_PORT = '1812',
  RADIUS_ACCT_PORT = '1813',
} = process.env;

for (const [name, value] of Object.entries({ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RADIUS_SHARED_SECRET })) {
  if (!value) {
    console.error(`[config] Variable d'environnement manquante : ${name}. Copie .env.example en .env et renseigne-la.`);
    process.exit(1);
  }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function attr(decoded, name) {
  const v = decoded.attributes[name];
  if (v == null) return undefined;
  return Buffer.isBuffer(v) ? v.toString('utf8') : String(v);
}

// -------------------------------------------------------------- Authentification (port 1812)
const authSocket = dgram.createSocket('udp4');

authSocket.on('message', async (msg, rinfo) => {
  let decoded;
  try {
    decoded = radius.decode({ packet: msg, secret: RADIUS_SHARED_SECRET });
  } catch (err) {
    console.error(`[radius] Paquet rejeté depuis ${rinfo.address}:${rinfo.port} —`, err.message);
    return;
  }

  if (decoded.code !== 'Access-Request') return;

  const userName = attr(decoded, 'User-Name') ?? '';
  const userPassword = attr(decoded, 'User-Password');

  let result;
  try {
    result = await handleAuth(supabase, userName, userPassword);
  } catch (err) {
    console.error('[radius] Erreur interne pendant la validation :', err);
    result = { ok: false, reason: 'Erreur serveur' };
  }

  const response = radius.encode_response({
    packet: decoded,
    code: result.ok ? 'Access-Accept' : 'Access-Reject',
    secret: RADIUS_SHARED_SECRET,
    attributes: [
      ['Reply-Message', result.ok ? 'Connexion autorisée' : result.reason],
      ...(result.ok && result.sessionTimeoutSeconds ? [['Session-Timeout', result.sessionTimeoutSeconds]] : []),
    ],
  });

  authSocket.send(response, 0, response.length, rinfo.port, rinfo.address);
  console.log(`[radius] ${userName || '(vide)'} depuis ${rinfo.address} → ${result.ok ? 'ACCEPT' : `REJECT (${result.reason})`}`);
});

authSocket.on('error', (err) => console.error('[radius] Erreur socket authentification :', err));
authSocket.bind(Number(RADIUS_AUTH_PORT), () => {
  console.log(`[radius] Serveur d'authentification à l'écoute sur le port UDP ${RADIUS_AUTH_PORT}`);
});

// -------------------------------------------------------------- Accounting (port 1813)
// Répond systématiquement (obligatoire pour que CoovaChilli ne re-tente pas indéfiniment),
// et enregistre la consommation de temps/données quand elle est fournie.
// Limitation connue : la coupure automatique par volume de données n'est pas
// encore appliquée (seul le temps l'est, via Session-Timeout) — amélioration
// possible une fois le premier essai validé.
const acctSocket = dgram.createSocket('udp4');

acctSocket.on('message', async (msg, rinfo) => {
  let decoded;
  try {
    decoded = radius.decode({ packet: msg, secret: RADIUS_SHARED_SECRET });
  } catch (err) {
    console.error(`[radius-acct] Paquet rejeté depuis ${rinfo.address}:${rinfo.port} —`, err.message);
    return;
  }
  if (decoded.code !== 'Accounting-Request') return;

  const response = radius.encode_response({ packet: decoded, code: 'Accounting-Response', secret: RADIUS_SHARED_SECRET });
  acctSocket.send(response, 0, response.length, rinfo.port, rinfo.address);

  try {
    const userName = attr(decoded, 'User-Name');
    const sessionTime = Number(attr(decoded, 'Acct-Session-Time') ?? 0);
    const inputOctets = Number(attr(decoded, 'Acct-Input-Octets') ?? 0);
    const outputOctets = Number(attr(decoded, 'Acct-Output-Octets') ?? 0);
    const dataMb = Math.round((inputOctets + outputOctets) / (1024 * 1024));
    if (userName) {
      await supabase
        .from('vouchers')
        .update({ time_used_minutes: Math.round(sessionTime / 60), data_used_mb: dataMb, status: 'in_use' })
        .eq('code', userName.trim().toUpperCase())
        .in('status', ['activated', 'in_use']);
    }
  } catch (err) {
    console.error('[radius-acct] Erreur de mise à jour de la consommation :', err);
  }
});

acctSocket.on('error', (err) => console.error('[radius-acct] Erreur socket accounting :', err));
acctSocket.bind(Number(RADIUS_ACCT_PORT), () => {
  console.log(`[radius-acct] Serveur d'accounting à l'écoute sur le port UDP ${RADIUS_ACCT_PORT}`);
});
