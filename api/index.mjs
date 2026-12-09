import app from '../backend/src/app.js';
import { initFirebaseAdmin } from '../backend/src/firebase-admin.js';

export default function handler(req, res) {
  const pathname = (req.url || '').split('?')[0];

  if (pathname !== '/api/health') {
    try {
      initFirebaseAdmin();
    } catch (error) {
      console.error('[api:init-error]', error);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({
        error: {
          code: 'API_CONFIG_ERROR',
          message: 'Erro na configuração da API. Verifique as variáveis de ambiente do Firebase Admin na Vercel.',
        },
      }));
      return;
    }
  }

  return app(req, res);
}
