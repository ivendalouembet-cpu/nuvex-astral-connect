import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export function AuthGate({ children }: { children: (session: Session) => ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div className="shell" style={{ textAlign: 'center', paddingTop: 96 }}>
        <p className="muted">Chargement…</p>
      </div>
    );
  }
  if (session === null) return <SignInForm />;
  return <>{children(session)}</>;
}

function SignInForm() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else {
        const { error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        setNotice('Compte créé. Si la confirmation par e-mail est activée, vérifiez votre boîte de réception.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell" style={{ maxWidth: 380, paddingTop: 96 }}>
      <div className="brand" style={{ justifyContent: 'center', marginBottom: 24, fontSize: 20 }}>
        <span className="mark">Nuvex</span> ASTRAL Connect
      </div>
      <div className="card">
        <h2 style={{ fontSize: 18 }}>{mode === 'signin' ? 'Connexion' : 'Créer un compte'}</h2>
        {error && <div className="error-banner">{error}</div>}
        {notice && <p className="muted" style={{ fontSize: 13.5 }}>{notice}</p>}
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </div>
          <button type="submit" disabled={busy} style={{ width: '100%' }}>
            {busy ? 'Patientez…' : mode === 'signin' ? 'Se connecter' : "S'inscrire"}
          </button>
        </form>
        <p className="muted" style={{ fontSize: 13, marginTop: 14, textAlign: 'center' }}>
          {mode === 'signin' ? (
            <>
              Pas de compte ?{' '}
              <a href="#" onClick={(e) => { e.preventDefault(); setMode('signup'); setError(null); }}>
                Créer un compte
              </a>
            </>
          ) : (
            <>
              Déjà un compte ?{' '}
              <a href="#" onClick={(e) => { e.preventDefault(); setMode('signin'); setError(null); }}>
                Se connecter
              </a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
