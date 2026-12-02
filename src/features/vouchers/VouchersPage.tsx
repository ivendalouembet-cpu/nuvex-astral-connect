import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import {
  getMyOrganizations,
  createOrganization,
  listPlans,
  createPlan,
  listBatches,
  createVoucherBatch,
  listVouchers,
  type NewVoucher,
} from './vouchers.functions';

const PLAN_KINDS = [
  { value: 'time', label: 'Temporel (durée)' },
  { value: 'data', label: 'Volume de données' },
  { value: 'combo', label: 'Combo (temps + données)' },
  { value: 'unlimited', label: 'Illimité' },
  { value: 'promo', label: 'Promotionnel' },
] as const;

export function VouchersPage({ session }: { session: Session }) {
  const qc = useQueryClient();
  const [orgId, setOrgId] = useState<string | null>(null);

  const orgsQuery = useQuery({ queryKey: ['organizations'], queryFn: () => getMyOrganizations() });
  const organizations = orgsQuery.data ?? [];
  const activeOrgId = orgId ?? organizations[0]?.id ?? null;

  const createOrgMutation = useMutation({
    mutationFn: (name: string) => createOrganization({ data: { name } }),
    onSuccess: (org) => {
      qc.invalidateQueries({ queryKey: ['organizations'] });
      setOrgId(org.id);
    },
  });

  return (
    <div>
      <header className="topbar">
        <div className="brand">
          <span className="mark">Nuvex</span> ASTRAL Connect
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="muted" style={{ fontSize: 13 }}>{session.user.email}</span>
          <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>
            Déconnexion
          </button>
        </div>
      </header>

      <div className="shell">
        {orgsQuery.isLoading && <p className="muted">Chargement des organisations…</p>}

        {!orgsQuery.isLoading && organizations.length === 0 && (
          <CreateOrgCard busy={createOrgMutation.isPending} error={createOrgMutation.error} onCreate={(name) => createOrgMutation.mutate(name)} />
        )}

        {organizations.length > 0 && activeOrgId && (
          <>
            <div className="field" style={{ maxWidth: 320, marginBottom: 24 }}>
              <label htmlFor="org">Organisation</label>
              <select id="org" value={activeOrgId} onChange={(e) => setOrgId(e.target.value)}>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} — {o.role}
                  </option>
                ))}
              </select>
            </div>
            <OrgDashboard organizationId={activeOrgId} />
          </>
        )}
      </div>
    </div>
  );
}

function CreateOrgCard({ onCreate, busy, error }: { onCreate: (name: string) => void; busy: boolean; error: unknown }) {
  const [name, setName] = useState('');
  return (
    <div className="card" style={{ maxWidth: 420, margin: '64px auto' }}>
      <h2 style={{ fontSize: 18 }}>Créer votre organisation</h2>
      <p className="muted" style={{ fontSize: 13.5 }}>
        Chaque revendeur Internet / point de vente gère ses propres plans et vouchers dans son organisation.
      </p>
      {error instanceof Error && <div className="error-banner">{error.message}</div>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length >= 2) onCreate(name.trim());
        }}
      >
        <div className="field">
          <label htmlFor="orgname">Nom de l'organisation</label>
          <input id="orgname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Nuvex Connect Libreville" required minLength={2} />
        </div>
        <button type="submit" disabled={busy}>
          {busy ? 'Création…' : 'Créer'}
        </button>
      </form>
    </div>
  );
}

function OrgDashboard({ organizationId }: { organizationId: string }) {
  const qc = useQueryClient();
  const plansQuery = useQuery({ queryKey: ['plans', organizationId], queryFn: () => listPlans({ data: { organization_id: organizationId } }) });
  const batchesQuery = useQuery({ queryKey: ['batches', organizationId], queryFn: () => listBatches({ data: { organization_id: organizationId } }) });
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);
  const [lastMinted, setLastMinted] = useState<NewVoucher[] | null>(null);

  const createPlanMutation = useMutation({
    mutationFn: (input: Parameters<typeof createPlan>[0]['data']) => createPlan({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plans', organizationId] }),
  });

  const createBatchMutation = useMutation({
    mutationFn: (input: Parameters<typeof createVoucherBatch>[0]['data']) => createVoucherBatch({ data: input }),
    onSuccess: ({ vouchers, batch }) => {
      setLastMinted(vouchers);
      setSelectedBatch(batch.id);
      qc.invalidateQueries({ queryKey: ['batches', organizationId] });
    },
  });

  const plans = plansQuery.data ?? [];
  const batches = batchesQuery.data ?? [];

  return (
    <div className="grid" style={{ gap: 24 }}>
      <section className="card">
        <h2 style={{ fontSize: 16 }}>Plans</h2>
        {plans.length === 0 && <p className="muted" style={{ fontSize: 13.5 }}>Aucun plan pour l'instant — créez-en un ci-dessous.</p>}
        {plans.length > 0 && (
          <table style={{ marginBottom: 16 }}>
            <thead>
              <tr>
                <th>Nom</th>
                <th>Type</th>
                <th>Prix</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{PLAN_KINDS.find((k) => k.value === p.kind)?.label ?? p.kind}</td>
                  <td className="mono">
                    {(p.price_minor / 100).toLocaleString('fr-FR')} {p.currency}
                  </td>
                  <td>
                    <span className={`badge ${p.status === 'active' ? 'ok' : ''}`}>{p.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <NewPlanForm busy={createPlanMutation.isPending} error={createPlanMutation.error} onCreate={(input) => createPlanMutation.mutate({ organization_id: organizationId, ...input })} />
      </section>

      <section className="card">
        <h2 style={{ fontSize: 16 }}>Créer un lot de vouchers</h2>
        {plans.length === 0 ? (
          <p className="muted" style={{ fontSize: 13.5 }}>Créez d'abord un plan.</p>
        ) : (
          <NewBatchForm
            plans={plans}
            busy={createBatchMutation.isPending}
            error={createBatchMutation.error}
            onCreate={(input) => createBatchMutation.mutate({ organization_id: organizationId, ...input })}
          />
        )}
      </section>

      {lastMinted && <MintedVouchers vouchers={lastMinted} onClose={() => setLastMinted(null)} />}

      <section className="card">
        <h2 style={{ fontSize: 16 }}>Lots</h2>
        {batches.length === 0 && <p className="muted" style={{ fontSize: 13.5 }}>Aucun lot pour l'instant.</p>}
        {batches.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Préfixe</th>
                <th>Plan</th>
                <th>Quantité</th>
                <th>Créé le</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="mono">{b.prefix}</td>
                  <td>{b.plan_name}</td>
                  <td>
                    {b.voucher_count} / {b.quantity}
                  </td>
                  <td className="muted">{new Date(b.created_at).toLocaleString('fr-FR')}</td>
                  <td>
                    <button className="btn-ghost" onClick={() => setSelectedBatch(b.id)}>
                      Voir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selectedBatch && <BatchVouchers batchId={selectedBatch} onClose={() => setSelectedBatch(null)} />}
    </div>
  );
}

function NewPlanForm({
  onCreate,
  busy,
  error,
}: {
  onCreate: (input: { name: string; kind: (typeof PLAN_KINDS)[number]['value']; price_minor: number; duration_minutes?: number; data_mb?: number }) => void;
  busy: boolean;
  error: unknown;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof PLAN_KINDS)[number]['value']>('time');
  const [price, setPrice] = useState('500');
  const [duration, setDuration] = useState('60');
  const [dataMb, setDataMb] = useState('1024');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate({
          name: name.trim(),
          kind,
          price_minor: Math.round(Number(price) * 100),
          duration_minutes: kind === 'time' || kind === 'combo' ? Number(duration) : undefined,
          data_mb: kind === 'data' || kind === 'combo' ? Number(dataMb) : undefined,
        });
        setName('');
      }}
    >
      {error instanceof Error && <div className="error-banner">{error.message}</div>}
      <div className="grid cols-3">
        <div className="field">
          <label htmlFor="pname">Nom</label>
          <input id="pname" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. 1h WiFi" />
        </div>
        <div className="field">
          <label htmlFor="pkind">Type</label>
          <select id="pkind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {PLAN_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pprice">Prix (FCFA)</label>
          <input id="pprice" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        {(kind === 'time' || kind === 'combo') && (
          <div className="field">
            <label htmlFor="pduration">Durée (minutes)</label>
            <input id="pduration" type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </div>
        )}
        {(kind === 'data' || kind === 'combo') && (
          <div className="field">
            <label htmlFor="pdata">Données (Mo)</label>
            <input id="pdata" type="number" min={1} value={dataMb} onChange={(e) => setDataMb(e.target.value)} />
          </div>
        )}
      </div>
      <button type="submit" disabled={busy || !name.trim()}>
        {busy ? 'Création…' : 'Ajouter le plan'}
      </button>
    </form>
  );
}

function NewBatchForm({
  plans,
  onCreate,
  busy,
  error,
}: {
  plans: { id: string; name: string }[];
  onCreate: (input: { plan_id: string; quantity: number; prefix?: string; code_length?: number }) => void;
  busy: boolean;
  error: unknown;
}) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [quantity, setQuantity] = useState('10');
  const [prefix, setPrefix] = useState('NXC');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!planId) return;
        onCreate({ plan_id: planId, quantity: Number(quantity), prefix: prefix.trim() || undefined });
      }}
    >
      {error instanceof Error && <div className="error-banner">{error.message}</div>}
      <div className="grid cols-3">
        <div className="field">
          <label htmlFor="bplan">Plan</label>
          <select id="bplan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="bqty">Quantité</label>
          <input id="bqty" type="number" min={1} max={5000} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="bprefix">Préfixe</label>
          <input id="bprefix" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} maxLength={8} />
        </div>
      </div>
      <button type="submit" disabled={busy || !planId}>
        {busy ? 'Génération…' : 'Générer le lot'}
      </button>
    </form>
  );
}

function MintedVouchers({ vouchers, onClose }: { vouchers: NewVoucher[]; onClose: () => void }) {
  const csv = () => {
    const header = 'code,secret,plan_id,status\n';
    const rows = vouchers.map((v) => `${v.code},${v.secret},${v.plan_id},${v.status}`).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vouchers-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: 16 }}>{vouchers.length} vouchers générés</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-ghost" onClick={csv}>
            Exporter en CSV
          </button>
          <button className="btn-ghost" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
      <p className="error-banner" style={{ marginTop: 10 }}>
        Les secrets ci-dessous ne sont affichés qu'une seule fois — notez-les ou exportez-les maintenant. Ils ne sont jamais stockés en clair.
      </p>
      <div style={{ maxHeight: 260, overflowY: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Secret</th>
            </tr>
          </thead>
          <tbody>
            {vouchers.map((v) => (
              <tr key={v.id}>
                <td className="mono">{v.code}</td>
                <td className="mono">{v.secret}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function BatchVouchers({ batchId, onClose }: { batchId: string; onClose: () => void }) {
  const query = useQuery({ queryKey: ['vouchers', batchId], queryFn: () => listVouchers({ data: { batch_id: batchId } }) });
  const vouchers = query.data ?? [];

  return (
    <section className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: 16 }}>Détail du lot</h2>
        <button className="btn-ghost" onClick={onClose}>
          Fermer
        </button>
      </div>
      {query.isLoading && <p className="muted">Chargement…</p>}
      {!query.isLoading && (
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Statut</th>
                <th>Créé le</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.map((v) => (
                <tr key={v.id}>
                  <td className="mono">{v.code}</td>
                  <td>
                    <span className={`badge ${v.status === 'activated' || v.status === 'in_use' ? 'ok' : v.status === 'blocked' || v.status === 'cancelled' ? 'err' : 'warn'}`}>{v.status}</span>
                  </td>
                  <td className="muted">{new Date(v.created_at).toLocaleString('fr-FR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
