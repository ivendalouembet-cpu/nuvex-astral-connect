-- Nuvex ASTRAL Connect — comptes clients (abonnés) + pièces justificatives (KYC)
-- Ajoute la brique "opérateur Internet" : clients enregistrés, numéro de compte
-- auto-généré, documents justificatifs, au-dessus du module vouchers existant.

create type public.customer_status as enum ('pending_review', 'active', 'suspended', 'closed');

create type public.document_type as enum ('id_card', 'proof_of_address', 'utility_bill', 'other');

-- Compteur de numéros de compte, un par organisation, pour un chiffrement
-- stable et sans collision même avec plusieurs organisations.
create table public.account_number_counters (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  next_value bigint not null default 1
);

create or replace function public.generate_account_number(p_organization_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_slug text;
  v_next bigint;
  v_prefix text;
begin
  select slug into v_org_slug from public.organizations where id = p_organization_id;
  if v_org_slug is null then
    raise exception 'Organisation introuvable';
  end if;

  insert into public.account_number_counters (organization_id, next_value)
  values (p_organization_id, 1)
  on conflict (organization_id) do nothing;

  update public.account_number_counters
    set next_value = next_value + 1
    where organization_id = p_organization_id
    returning next_value - 1 into v_next;

  -- Chiffrement Nuvex : NVX-<3 lettres org>-<6 chiffres>, ex. NVX-NXC-000123
  v_prefix := 'NVX-' || upper(left(regexp_replace(v_org_slug, '[^a-zA-Z]', '', 'g'), 3));
  return v_prefix || '-' || lpad(v_next::text, 6, '0');
end;
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_number text not null unique,
  full_name text not null,
  phone text,
  email text,
  address text,
  plan_id uuid references public.plans(id) on delete set null,
  status public.customer_status not null default 'pending_review',
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index customers_organization_id_idx on public.customers(organization_id);
create index customers_status_idx on public.customers(status);

create table public.customer_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  doc_type public.document_type not null,
  storage_path text not null,
  file_name text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  verified boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz
);

create index customer_documents_customer_id_idx on public.customer_documents(customer_id);

-- updated_at automatique
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger customers_touch_updated_at
  before update on public.customers
  for each row execute function public.touch_updated_at();

alter table public.customers enable row level security;
alter table public.customer_documents enable row level security;
alter table public.account_number_counters enable row level security;

create policy "members can read customers"
  on public.customers for select
  using (public.is_org_member(organization_id));

create policy "staff can create customers"
  on public.customers for insert
  with check (public.has_org_role(organization_id, array['owner','admin']::public.app_role[]));

create policy "staff can update customers"
  on public.customers for update
  using (public.has_org_role(organization_id, array['owner','admin']::public.app_role[]));

create policy "members can read documents"
  on public.customer_documents for select
  using (public.is_org_member(organization_id));

create policy "staff can manage documents"
  on public.customer_documents for insert
  with check (public.has_org_role(organization_id, array['owner','admin']::public.app_role[]));

create policy "staff can update documents"
  on public.customer_documents for update
  using (public.has_org_role(organization_id, array['owner','admin']::public.app_role[]));

create policy "members can read counters"
  on public.account_number_counters for select
  using (public.is_org_member(organization_id));

-- Stockage des pièces justificatives : bucket privé, un dossier par organisation.
insert into storage.buckets (id, name, public)
values ('kyc-documents', 'kyc-documents', false)
on conflict (id) do nothing;

create policy "org members read kyc docs"
  on storage.objects for select
  using (
    bucket_id = 'kyc-documents'
    and public.is_org_member((storage.foldername(name))[1]::uuid)
  );

create policy "org staff upload kyc docs"
  on storage.objects for insert
  with check (
    bucket_id = 'kyc-documents'
    and public.has_org_role((storage.foldername(name))[1]::uuid, array['owner','admin']::public.app_role[])
  );

-- Permet au tout premier utilisateur authentifié de « réclamer » une
-- organisation qui n'a encore aucun membre (cas du bootstrap initial :
-- l'organisation a été créée par script avant la création du compte).
create or replace function public.claim_organization(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_count int;
begin
  select count(*) into v_existing_count from public.org_members where organization_id = p_organization_id;
  if v_existing_count > 0 then
    raise exception 'Cette organisation a déjà des membres — contactez un administrateur existant.';
  end if;
  insert into public.org_members (organization_id, user_id, role)
  values (p_organization_id, auth.uid(), 'owner');
end;
$$;
