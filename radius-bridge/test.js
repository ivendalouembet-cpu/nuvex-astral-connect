// Auto-test du pont RADIUS, sans réseau réel ni clé Supabase :
//   1) logique métier (logic.js) contre un faux client Supabase en mémoire
//   2) protocole RADIUS réel (paquets UDP encodés/décodés comme en prod)
// Lancer avec : node test.js
const assert = require('node:assert');
const dgram = require('node:dgram');
const radius = require('radius');
const { handleAuth, sha256Hex } = require('./logic');

const SECRET = 'TESTSECRET1';
const now = new Date().toISOString();
const future = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

const VOUCHERS = {
  TESTCODE1: {
    id: 'v1', plan_id: 'p1', status: 'available', secret_hash: sha256Hex(SECRET),
    expires_at: future, time_limit_minutes: 10, time_used_minutes: 0, plans: { duration_minutes: 10 },
  },
  DEJAACTIF: {
    id: 'v2', plan_id: 'p1', status: 'activated', secret_hash: sha256Hex('AUTRESECRET'),
    expires_at: future, time_limit_minutes: 60, time_used_minutes: 15, plans: { duration_minutes: 60 },
  },
  EXPIRE001: {
    id: 'v3', plan_id: 'p1', status: 'available', secret_hash: sha256Hex('PEUIMPORTE'),
    expires_at: past, time_limit_minutes: 60, time_used_minutes: 0, plans: { duration_minutes: 60 },
  },
};

function fakeSupabase() {
  const updates = [];
  return {
    _updates: updates,
    from(table) {
      return {
        select: () => ({
          eq: (_col, value) => ({
            maybeSingle: async () => ({ data: VOUCHERS[value] ? { ...VOUCHERS[value] } : null, error: null }),
          }),
        }),
        update: (patch) => ({
          eq: (_col, id) => ({
            in: async (_col2, _statuses) => {
              updates.push({ table, id, patch });
              return { error: null };
            },
          }),
        }),
        insert: async (row) => {
          updates.push({ table, row });
          return { error: null };
        },
      };
    },
  };
}

async function testLogic() {
  // Code + secret corrects → accepté, Session-Timeout = (10 - 0) * 60
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'testcode1', SECRET);
    assert.equal(r.ok, true);
    assert.equal(r.sessionTimeoutSeconds, 600);
    assert.ok(db._updates.some((u) => u.table === 'vouchers' && u.patch.status === 'activated'));
    assert.ok(db._updates.some((u) => u.table === 'voucher_redemptions'));
  }
  // Mauvais secret → refusé
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'TESTCODE1', 'MAUVAIS');
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'Secret invalide');
  }
  // Code inconnu → refusé
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'NEXISTEPAS', 'xxx');
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'Code inconnu');
  }
  // Déjà actif → accepté (ré-authentification), sans nouvelle transition de statut
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'DEJAACTIF', 'AUTRESECRET');
    assert.equal(r.ok, true);
    assert.equal(r.sessionTimeoutSeconds, (60 - 15) * 60);
    assert.equal(db._updates.length, 0);
  }
  // Expiré → refusé
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'EXPIRE001', 'PEUIMPORTE');
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'Voucher expiré');
  }
  // Sans secret (mode champ unique) → accepté si le code existe et est valide
  {
    const db = fakeSupabase();
    const r = await handleAuth(db, 'TESTCODE1', undefined);
    assert.equal(r.ok, true);
  }
  console.log('✅ logic.js : 6/6 cas valident');
}

// ---- Protocole RADIUS réel (paquets UDP) ----------------------------------
function startStubRadiusServer(port, secret, db) {
  const sock = dgram.createSocket('udp4');
  sock.on('message', async (msg, rinfo) => {
    const decoded = radius.decode({ packet: msg, secret });
    const userName = decoded.attributes['User-Name'];
    const userPasswordRaw = decoded.attributes['User-Password'];
    const userPassword = Buffer.isBuffer(userPasswordRaw) ? userPasswordRaw.toString('utf8') : userPasswordRaw;
    const result = await handleAuth(db, userName, userPassword);
    const response = radius.encode_response({
      packet: decoded,
      code: result.ok ? 'Access-Accept' : 'Access-Reject',
      secret,
      attributes: [
        ['Reply-Message', result.ok ? 'OK' : result.reason],
        ...(result.ok && result.sessionTimeoutSeconds ? [['Session-Timeout', result.sessionTimeoutSeconds]] : []),
      ],
    });
    sock.send(response, 0, response.length, rinfo.port, rinfo.address);
  });
  return new Promise((resolve) => sock.bind(port, () => resolve(sock)));
}

function sendRequest(port, secret, userName, password) {
  return new Promise((resolve, reject) => {
    const client = dgram.createSocket('udp4');
    const packet = radius.encode({
      code: 'Access-Request',
      secret,
      attributes: [
        ['User-Name', userName],
        ...(password ? [['User-Password', password]] : []),
      ],
    });
    const timeout = setTimeout(() => { client.close(); reject(new Error('timeout')); }, 2000);
    client.on('message', (msg) => {
      clearTimeout(timeout);
      const decoded = radius.decode({ packet: msg, secret });
      const verified = radius.verify_response({ request: packet, response: msg, secret });
      client.close();
      resolve({ decoded, verified });
    });
    client.send(packet, 0, packet.length, port, '127.0.0.1');
  });
}

async function testWireProtocol() {
  const PORT = 18812;
  const db = fakeSupabase();
  const server = await startStubRadiusServer(PORT, SECRET, db);
  try {
    const accept = await sendRequest(PORT, SECRET, 'TESTCODE1', SECRET);
    assert.equal(accept.verified, true, "l'authenticator de réponse doit être valide");
    assert.equal(accept.decoded.code, 'Access-Accept');
    assert.equal(Number(accept.decoded.attributes['Session-Timeout']), 600);

    const reject = await sendRequest(PORT, SECRET, 'TESTCODE1', 'FAUXSECRET');
    assert.equal(reject.decoded.code, 'Access-Reject');

    // Sans attribut Message-Authenticator, un Access-Request ne peut pas être authentifié
    // à la réception (propriété connue du protocole RADIUS) : un secret partagé différent
    // ne fait donc pas échouer le décodage, mais la réponse doit être rejetée à la
    // vérification cryptographique (verify_response) — c'est ce qui compte en pratique,
    // puisqu'un NAS strict ignore toute réponse dont l'authenticator ne vérifie pas.
    const wrongSharedSecret = await sendRequest(PORT, 'AUTRECLEPARTAGEE', 'TESTCODE1', SECRET);
    assert.equal(wrongSharedSecret.verified, false, "une réponse chiffrée avec un autre secret ne doit jamais être vérifiable");

    console.log('✅ protocole RADIUS (paquets UDP réels) : accept/reject conformes, mauvais secret partagé détecté à la vérification');
  } finally {
    server.close();
  }
}

(async () => {
  await testLogic();
  await testWireProtocol();
  console.log('\n✅ Tous les tests passent.');
})().catch((err) => {
  console.error('\n❌ Échec du test :', err);
  process.exit(1);
});
