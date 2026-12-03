# Pont RADIUS — Nuvex ASTRAL Connect

Lien entre un routeur DD-WRT (CoovaChilli/Hotspot) et la table `vouchers` de
Supabase : valide les codes vouchers en temps réel, applique la durée
restante (`Session-Timeout`), et enregistre la consommation via Accounting.

**Pour l'utilisateur final, voir `LISEZ-MOI.txt`** — ce README est la
version technique (pour toute reprise ou maintenance du code).

## Démarrage

```bash
npm install
cp .env.example .env   # puis renseigner SUPABASE_SERVICE_ROLE_KEY et RADIUS_SHARED_SECRET
node test.js            # vérifie la logique et le protocole RADIUS sans réseau réel
npm start
```

## Fichiers

- `logic.js` — validation d'un voucher (code + secret), pure logique métier,
  testable sans RADIUS ni réseau (voir `test.js`).
- `server.js` — transport : écoute UDP 1812 (auth) et 1813 (accounting),
  décode/encode les paquets RADIUS, appelle `logic.js`.
- `test.js` — auto-test : 6 cas de logique + round-trip RADIUS réel sur
  socket UDP local (paquets chiffrés/déchiffrés comme en production).

## Hypothèse à vérifier au premier essai réel

CoovaChilli envoie `User-Name` = code du voucher. `User-Password` = secret du
voucher **si** la page de connexion a deux champs ; si un seul champ, le mot
de passe est absent et la validation se rabat sur le code seul (moins
strict). À ajuster dans `logic.js`/`server.js` selon le comportement observé.

## Limitation connue

La coupure automatique par volume de données n'est pas encore appliquée
(seule la durée l'est, via `Session-Timeout`). Amélioration possible une
fois le premier essai réel validé.
