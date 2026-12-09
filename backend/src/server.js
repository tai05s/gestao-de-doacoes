import dotenv from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initFirebaseAdmin } from './firebase-admin.js';

const backendDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(backendDir, '../../.env') });

initFirebaseAdmin();

const { default: app } = await import('./app.js');
const port = Number(process.env.API_PORT) || 3000;
app.listen(port, () => {
  console.log(`API de Gestão de Doações disponível na porta ${port}.`);
});
