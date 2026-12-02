// Middleware serveur : vérifie le bearer token Supabase sur chaque server function qui l'utilise,
// et expose { supabase, userId, claims } dans le contexte. Ne jamais faire confiance à un userId
// envoyé par le client — toujours celui validé ici, à partir du token.
import { createMiddleware } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase';

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith('sb_publishable_') || value.startsWith('sb_secret_');
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isNewSupabaseApiKey(supabaseKey) && headers.get('Authorization') === `Bearer ${supabaseKey}`) {
      headers.delete('Authorization');
    }
    headers.set('apikey', supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

export const requireSupabaseAuth = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const request = getRequest();
  if (!request?.headers) {
    throw new Error('Unauthorized: aucun en-tête de requête disponible');
  }

  const authHeader = request.headers.get('authorization');
  if (!authHeader) {
    throw new Error('Unauthorized: en-tête Authorization manquant');
  }
  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized: seul le schéma Bearer est accepté');
  }

  const token = authHeader.replace('Bearer ', '');
  if (!token || token.split('.').length !== 3) {
    throw new Error('Unauthorized: token invalide');
  }

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) {
    throw new Error('Unauthorized: token invalide ou expiré');
  }

  return next({
    context: {
      supabase,
      userId: data.claims.sub as string,
      claims: data.claims,
    },
  });
});
