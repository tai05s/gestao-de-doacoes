import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';

function parseServiceAccountJson(rawValue, { allowBase64 = false } = {}) {
  if (typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    if (!allowBase64) return null;
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (!decoded.startsWith('{')) return null;
      jsonText = decoded;
    } catch {
      return null;
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(`Credenciais JSON do Firebase Admin inválidas: ${error.message}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Credenciais JSON do Firebase Admin devem ser um objeto JSON.');
  }

  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }

  return parsed;
}

export function resolveFirebaseAdminConfig(env = process.env) {
  const serviceAccount =
    parseServiceAccountJson(env.FIREBASE_SERVICE_ACCOUNT_JSON, { allowBase64: true }) ||
    parseServiceAccountJson(env.FIREBASE_SERVICE_ACCOUNT, { allowBase64: true }) ||
    parseServiceAccountJson(env.GOOGLE_APPLICATION_CREDENTIALS_JSON, { allowBase64: true }) ||
    parseServiceAccountJson(env.GOOGLE_APPLICATION_CREDENTIALS, { allowBase64: false });

  const projectId =
    env.FIREBASE_ADMIN_PROJECT_ID ||
    env.GOOGLE_CLOUD_PROJECT ||
    serviceAccount?.project_id ||
    env.FIREBASE_PROJECT_ID ||
    env.VITE_FIREBASE_PROJECT_ID;

  if (!projectId) {
    throw new Error('Defina FIREBASE_ADMIN_PROJECT_ID nas variáveis de ambiente.');
  }

  if (env.FIRESTORE_EMULATOR_HOST) {
    return { projectId, credentialType: 'emulator', serviceAccount: null };
  }

  if (serviceAccount) {
    return { projectId, credentialType: 'serviceAccountJson', serviceAccount };
  }

  const clientEmail = env.FIREBASE_ADMIN_CLIENT_EMAIL || env.FIREBASE_CLIENT_EMAIL;
  const rawPrivateKey = env.FIREBASE_ADMIN_PRIVATE_KEY || env.FIREBASE_PRIVATE_KEY;

  if (clientEmail && rawPrivateKey) {
    return {
      projectId,
      credentialType: 'splitEnv',
      serviceAccount: {
        projectId,
        clientEmail,
        privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
      },
    };
  }

  return { projectId, credentialType: 'applicationDefault', serviceAccount: null };
}

export function initFirebaseAdmin(env = process.env) {
  if (getApps().length > 0) {
    return getApp();
  }

  const config = resolveFirebaseAdminConfig(env);

  if (config.credentialType === 'emulator') {
    return initializeApp({ projectId: config.projectId });
  }

  if (config.serviceAccount) {
    return initializeApp({
      credential: cert(config.serviceAccount),
      projectId: config.projectId,
    });
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId: config.projectId,
  });
}
