// Middleware client : attache le token Supabase de la session courante à chaque appel
// de server function, pour que `requireSupabaseAuth` puisse authentifier la requête côté serveur.
// Doit être enregistré dans `functionMiddleware` dans src/start.ts.
import { createMiddleware } from '@tanstack/react-start';
import { supabase } from './supabase';

export const attachSupabaseAuth = createMiddleware({ type: 'function' }).client(async ({ next }) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
});
