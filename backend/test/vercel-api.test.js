import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { deleteApp, getApps } from 'firebase-admin/app';
import handler from '../../api/index.mjs';
import appDirHandler from '../../MeusProjetos/meu-app-react/api/index.mjs';
import { resolveFirebaseAdminConfig } from '../src/firebase-admin.js';

test('resolves Firebase Admin credentials from JSON, base64, split env vars, and ADC', () => {
  const sampleAccount = {
    project_id: 'demo-project',
    client_email: 'svc@demo-project.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nLINE\\n-----END PRIVATE KEY-----\\n',
  };

  const fromJson = resolveFirebaseAdminConfig({
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(sampleAccount),
  });
  assert.equal(fromJson.projectId, 'demo-project');
  assert.equal(fromJson.credentialType, 'serviceAccountJson');
  assert.equal(fromJson.serviceAccount.private_key, '-----BEGIN PRIVATE KEY-----\nLINE\n-----END PRIVATE KEY-----\n');

  const fromBase64 = resolveFirebaseAdminConfig({
    FIREBASE_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify(sampleAccount), 'utf8').toString('base64'),
  });
  assert.equal(fromBase64.projectId, 'demo-project');
  assert.equal(fromBase64.credentialType, 'serviceAccountJson');

  const fromRawGac = resolveFirebaseAdminConfig({
    GOOGLE_APPLICATION_CREDENTIALS: JSON.stringify(sampleAccount),
  });
  assert.equal(fromRawGac.projectId, 'demo-project');
  assert.equal(fromRawGac.credentialType, 'serviceAccountJson');

  const fromFileGac = resolveFirebaseAdminConfig({
    FIREBASE_ADMIN_PROJECT_ID: 'file-project',
    GOOGLE_APPLICATION_CREDENTIALS: '/path/to/service-account.json',
  });
  assert.equal(fromFileGac.projectId, 'file-project');
  assert.equal(fromFileGac.credentialType, 'applicationDefault');

  const fromSplit = resolveFirebaseAdminConfig({
    FIREBASE_ADMIN_PROJECT_ID: 'split-project',
    FIREBASE_ADMIN_CLIENT_EMAIL: 'svc@split.iam.gserviceaccount.com',
    FIREBASE_ADMIN_PRIVATE_KEY: 'key-line-1\\nkey-line-2',
  });
  assert.equal(fromSplit.projectId, 'split-project');
  assert.equal(fromSplit.credentialType, 'splitEnv');
  assert.equal(fromSplit.serviceAccount.privateKey, 'key-line-1\nkey-line-2');

  const fromEmulator = resolveFirebaseAdminConfig({
    FIREBASE_ADMIN_PROJECT_ID: 'emu-project',
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  });
  assert.equal(fromEmulator.credentialType, 'emulator');

  assert.throws(() => resolveFirebaseAdminConfig({}), /FIREBASE_ADMIN_PROJECT_ID/);
});

test('Vercel API handler serves /api/health and returns JSON errors with X-Forwarded-For', async (t) => {
  const previousProjectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const previousEmulator = process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIREBASE_ADMIN_PROJECT_ID;
  delete process.env.FIRESTORE_EMULATOR_HOST;

  assert.equal(handler, appDirHandler);

  const server = http.createServer(handler);
  server.listen(0);
  await once(server, 'listening');

  t.after(async () => {
    if (previousProjectId === undefined) delete process.env.FIREBASE_ADMIN_PROJECT_ID;
    else process.env.FIREBASE_ADMIN_PROJECT_ID = previousProjectId;
    if (previousEmulator === undefined) delete process.env.FIRESTORE_EMULATOR_HOST;
    else process.env.FIRESTORE_EMULATOR_HOST = previousEmulator;

    for (const app of getApps()) {
      await deleteApp(app);
    }

    const closed = new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    server.closeAllConnections();
    await closed;
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const unconfigured = await fetch(`${baseUrl}/api/doacoes`, {
    headers: { 'X-Forwarded-For': '203.0.113.10' },
  });
  assert.equal(unconfigured.status, 500);
  const unconfiguredBody = await unconfigured.json();
  assert.equal(unconfiguredBody.error.code, 'API_CONFIG_ERROR');

  process.env.FIREBASE_ADMIN_PROJECT_ID = 'vercel-test-project';
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';

  const unauthorized = await fetch(`${baseUrl}/api/doacoes`, {
    headers: { 'X-Forwarded-For': '203.0.113.10' },
  });
  assert.equal(unauthorized.status, 401);
  assert.deepEqual(await unauthorized.json(), {
    error: {
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Entre no sistema para continuar.',
    },
  });
});
