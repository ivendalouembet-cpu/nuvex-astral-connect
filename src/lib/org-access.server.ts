// Vérifie l'appartenance / le rôle d'un utilisateur dans une organisation, côté serveur.
// S'utilise après `requireSupabaseAuth` (qui fournit `userId`), avec le client admin
// (service_role) pour lire org_members sans dépendre des policies RLS du caller.
import { supabaseAdmin } from './supabase.server';
import type { Enums } from './database.types';

export type AppRole = Enums<'app_role'>;

export class ForbiddenError extends Error {
  constructor(message = "Accès refusé : vous n'êtes pas membre de cette organisation.") {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** Lève une ForbiddenError si l'utilisateur n'appartient pas à l'organisation. Renvoie son rôle sinon. */
export async function requireOrgMember(userId: string, organizationId: string): Promise<AppRole> {
  const { data, error } = await supabaseAdmin
    .from('org_members')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(`Erreur de vérification d'appartenance : ${error.message}`);
  if (!data) throw new ForbiddenError();
  return data.role;
}

/** Lève une ForbiddenError si l'utilisateur n'a pas l'un des rôles autorisés dans l'organisation. */
export async function requireOrgRole(
  userId: string,
  organizationId: string,
  allowed: AppRole[],
): Promise<AppRole> {
  const role = await requireOrgMember(userId, organizationId);
  if (!allowed.includes(role)) {
    throw new ForbiddenError(`Accès refusé : rôle requis parmi [${allowed.join(', ')}], rôle actuel « ${role} ».`);
  }
  return role;
}
