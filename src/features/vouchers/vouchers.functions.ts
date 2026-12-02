import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/lib/auth-middleware';
import { requireOrgMember, requireOrgRole, type AppRole } from '@/lib/org-access.server';
import { supabaseAdmin } from '@/lib/supabase.server';
import { generateVoucherCode, generateVoucherSecret, hashSecret } from './codegen';
import type { Tables } from '@/lib/database.types';

const CAN_MANAGE: AppRole[] = ['owner', 'admin', 'sales_manager', 'agent'];

// ---------------------------------------------------------------- organisations
export type MyOrganization = { id: string; name: string; slug: string; role: AppRole };

export const getMyOrganizations = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyOrganization[]> => {
    const { data, error } = await supabaseAdmin
      .from('org_members')
      .select('role, organizations(id, name, slug)')
      .eq('user_id', context.userId);
    if (error) throw new Error(error.message);
    return (data ?? [])
      .filter((r): r is typeof r & { organizations: NonNullable<(typeof r)['organizations']> } => r.organizations != null)
      .map((r) => ({ id: r.organizations.id, name: r.organizations.name, slug: r.organizations.slug, role: r.role }));
  });

const slugify = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60) || 'organisation';

// Permet à un premier utilisateur authentifié de créer son organisation (il en devient owner).
// La création d'organisations supplémentaires par un non-owner sera restreinte une fois la
// console d'administration RBAC en place (phase ultérieure, hors périmètre « vouchers de base »).
export const createOrganization = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ name: z.string().trim().min(2).max(120) }))
  .handler(async ({ data, context }): Promise<MyOrganization> => {
    const base = slugify(data.name);
    let slug = base;
    for (let i = 1; i <= 50; i++) {
      const { data: existing } = await supabaseAdmin.from('organizations').select('id').eq('slug', slug).maybeSingle();
      if (!existing) break;
      slug = `${base}-${i + 1}`;
    }
    const { data: org, error } = await supabaseAdmin.from('organizations').insert({ name: data.name, slug }).select('id, name, slug').single();
    if (error) throw new Error(error.message);
    const { error: memberError } = await supabaseAdmin
      .from('org_members')
      .insert({ organization_id: org.id, user_id: context.userId, role: 'owner' });
    if (memberError) throw new Error(memberError.message);
    return { id: org.id, name: org.name, slug: org.slug, role: 'owner' };
  });

// ---------------------------------------------------------------- plans
export type PlanRow = Tables<'plans'>;

export const listPlans = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ organization_id: z.uuid() }))
  .handler(async ({ data, context }): Promise<PlanRow[]> => {
    await requireOrgMember(context.userId, data.organization_id);
    const { data: rows, error } = await supabaseAdmin
      .from('plans')
      .select('*')
      .eq('organization_id', data.organization_id)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const planInput = z.object({
  organization_id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(['time', 'data', 'combo', 'unlimited', 'promo']),
  description: z.string().trim().max(500).optional(),
  price_minor: z.number().int().min(0),
  currency: z.string().trim().length(3).optional(),
  duration_minutes: z.number().int().min(1).optional(),
  data_mb: z.number().int().min(1).optional(),
  download_kbps: z.number().int().min(1).optional(),
  upload_kbps: z.number().int().min(1).optional(),
  max_devices: z.number().int().min(1).max(20).optional(),
  max_concurrent_sessions: z.number().int().min(1).max(20).optional(),
});

export const createPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(planInput)
  .handler(async ({ data, context }): Promise<PlanRow> => {
    await requireOrgRole(context.userId, data.organization_id, CAN_MANAGE);
    const { organization_id, ...rest } = data;
    const { data: plan, error } = await supabaseAdmin
      .from('plans')
      .insert({ organization_id, ...rest, status: 'active' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return plan;
  });

// ---------------------------------------------------------------- vouchers
export type VoucherBatchRow = Tables<'voucher_batches'> & { plan_name: string; voucher_count: number };

export const listBatches = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ organization_id: z.uuid() }))
  .handler(async ({ data, context }): Promise<VoucherBatchRow[]> => {
    await requireOrgMember(context.userId, data.organization_id);
    const { data: rows, error } = await supabaseAdmin
      .from('voucher_batches')
      .select('*, plans(name), vouchers(count)')
      .eq('organization_id', data.organization_id)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: any) => ({
      ...r,
      plan_name: r.plans?.name ?? '—',
      voucher_count: r.vouchers?.[0]?.count ?? 0,
      plans: undefined,
      vouchers: undefined,
    }));
  });

export type VoucherRow = Omit<Tables<'vouchers'>, 'secret_hash'>;
export type NewVoucher = VoucherRow & { secret: string };

const createBatchInput = z.object({
  organization_id: z.uuid(),
  plan_id: z.uuid(),
  quantity: z.number().int().min(1).max(5000),
  prefix: z.string().trim().max(8).optional(),
  code_length: z.number().int().min(6).max(16).optional(),
  notes: z.string().trim().max(500).optional(),
});

/**
 * Crée un lot de vouchers. Les secrets en clair ne sont renvoyés QU'À LA CRÉATION
 * (pour export/impression immédiate) et ne sont jamais persistés : seul leur hash SHA-256 l'est.
 */
export const createVoucherBatch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(createBatchInput)
  .handler(async ({ data, context }): Promise<{ batch: Tables<'voucher_batches'>; vouchers: NewVoucher[] }> => {
    await requireOrgRole(context.userId, data.organization_id, CAN_MANAGE);

    const { data: plan, error: planError } = await supabaseAdmin
      .from('plans')
      .select('id, organization_id, status')
      .eq('id', data.plan_id)
      .eq('organization_id', data.organization_id)
      .maybeSingle();
    if (planError) throw new Error(planError.message);
    if (!plan) throw new Error("Plan introuvable pour cette organisation.");

    const prefix = (data.prefix ?? 'NXC').trim();
    const codeLength = data.code_length ?? 10;

    const { data: batch, error: batchError } = await supabaseAdmin
      .from('voucher_batches')
      .insert({
        organization_id: data.organization_id,
        plan_id: data.plan_id,
        quantity: data.quantity,
        prefix,
        code_length: codeLength,
        notes: data.notes ?? null,
        created_by: context.userId,
      })
      .select('*')
      .single();
    if (batchError) throw new Error(batchError.message);

    // Génère des codes uniques (retry en cas de collision, improbable mais vérifiée).
    const seen = new Set<string>();
    const plainVouchers: { code: string; secret: string }[] = [];
    while (plainVouchers.length < data.quantity) {
      const code = generateVoucherCode(prefix, codeLength);
      if (seen.has(code)) continue;
      seen.add(code);
      plainVouchers.push({ code, secret: generateVoucherSecret() });
    }

    const rows = await Promise.all(
      plainVouchers.map(async (v) => ({
        organization_id: data.organization_id,
        plan_id: data.plan_id,
        batch_id: batch.id,
        code: v.code,
        secret_hash: await hashSecret(v.secret),
        status: 'available' as const,
      })),
    );

    const { data: inserted, error: insertError } = await supabaseAdmin.from('vouchers').insert(rows).select('*');
    if (insertError) {
      // Nettoyage best-effort du lot si l'insertion des vouchers échoue en partie.
      await supabaseAdmin.from('voucher_batches').delete().eq('id', batch.id);
      throw new Error(insertError.message);
    }

    const secretByCode = new Map(plainVouchers.map((v) => [v.code, v.secret]));
    const vouchers: NewVoucher[] = (inserted ?? []).map((row) => {
      const { secret_hash: _secret_hash, ...rest } = row;
      return { ...rest, secret: secretByCode.get(row.code) ?? '' };
    });

    await supabaseAdmin.from('audit_logs').insert({
      organization_id: data.organization_id,
      actor_id: context.userId,
      action: 'voucher_batch.create',
      entity: 'voucher_batches',
      entity_id: batch.id,
      meta: { quantity: data.quantity, plan_id: data.plan_id },
    });

    return { batch, vouchers };
  });

export const listVouchers = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ batch_id: z.uuid() }))
  .handler(async ({ data, context }): Promise<VoucherRow[]> => {
    const { data: batch, error: batchError } = await supabaseAdmin
      .from('voucher_batches')
      .select('organization_id')
      .eq('id', data.batch_id)
      .maybeSingle();
    if (batchError) throw new Error(batchError.message);
    if (!batch) throw new Error('Lot introuvable.');
    await requireOrgMember(context.userId, batch.organization_id);

    const { data: rows, error } = await supabaseAdmin
      .from('vouchers')
      .select('id, organization_id, plan_id, batch_id, code, status, created_at, sold_at, activated_at, activation_deadline, first_connected_at, expires_at, device_limit, session_limit, data_limit_mb, data_used_mb, time_limit_minutes, time_used_minutes')
      .eq('batch_id', data.batch_id)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// ---------------------------------------------------------------- rédemption (base — le portail captif viendra en phase ultérieure)
export const redeemVoucher = createServerFn({ method: 'POST' })
  .validator(z.object({ code: z.string().trim().min(4).max(64), secret: z.string().trim().min(4).max(64) }))
  .handler(async ({ data }): Promise<{ ok: true; plan_id: string } | { ok: false; reason: string }> => {
    const { data: voucher, error } = await supabaseAdmin
      .from('vouchers')
      .select('id, plan_id, status, secret_hash, expires_at')
      .eq('code', data.code.trim().toUpperCase())
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!voucher) return { ok: false, reason: 'Code introuvable.' };

    const submittedHash = await hashSecret(data.secret.trim().toUpperCase());
    if (submittedHash !== voucher.secret_hash) return { ok: false, reason: 'Secret invalide.' };
    if (!['available', 'sold'].includes(voucher.status)) return { ok: false, reason: `Voucher non utilisable (statut : ${voucher.status}).` };
    if (voucher.expires_at && new Date(voucher.expires_at).getTime() < Date.now()) return { ok: false, reason: 'Voucher expiré.' };

    // Idempotent : une activation déjà enregistrée ne régresse pas le voucher.
    const { error: updateError } = await supabaseAdmin
      .from('vouchers')
      .update({ status: 'activated', activated_at: new Date().toISOString(), first_connected_at: new Date().toISOString() })
      .eq('id', voucher.id)
      .in('status', ['available', 'sold']);
    if (updateError) throw new Error(updateError.message);

    await supabaseAdmin.from('voucher_redemptions').insert({ voucher_id: voucher.id });
    return { ok: true, plan_id: voucher.plan_id };
  });
