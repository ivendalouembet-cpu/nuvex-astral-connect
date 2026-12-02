import { QueryClient } from '@tanstack/react-query';
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';

import appCss from '../styles.css?url';

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="shell" style={{ textAlign: 'center', paddingTop: 96 }}>
      <h1>{title}</h1>
      {children}
    </div>
  );
}

function NotFoundComponent() {
  return (
    <Shell title="404 — Page introuvable">
      <p className="muted">Cette page n'existe pas.</p>
      <p>
        <Link to="/">Retour à l'accueil</Link>
      </p>
    </Shell>
  );
}

function ErrorComponent({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <Shell title="Une erreur est survenue">
      <p className="muted">Réessayez ou revenez à l'accueil.</p>
      <p>
        <Link to="/">Retour à l'accueil</Link>
      </p>
    </Shell>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Nuvex ASTRAL Connect' },
      {
        name: 'description',
        content: "Plateforme de commercialisation d'accès Internet : vouchers, plans, revendeurs — Nuvex Technology.",
      },
      { name: 'theme-color', content: '#0b0e14' },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return <Outlet />;
}
