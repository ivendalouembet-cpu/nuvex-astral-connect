import { createStart, createCsrfMiddleware, createMiddleware } from '@tanstack/react-start';
import { attachSupabaseAuth } from '@/lib/auth-attacher';

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error(error);
    throw error;
  }
});

// Start installe ce middleware automatiquement quand src/start.ts est absent ; le définir ici
// désactive l'auto-install, donc on le rajoute explicitement pour protéger les server functions
// contre les requêtes cross-site.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
