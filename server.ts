import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/api';
import { VaultService } from './server/vault';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Derive stable local vault key in dev if VAULT_ENCRYPTION_KEY is not explicitly set,
// while honoring process.env.VAULT_ENCRYPTION_KEY in production.
const dataDir = path.resolve(process.cwd(), '.data');
const vaultFilePath = path.join(dataDir, 'gigbounty-vault.json');

function resolveRuntimeSecret(envVar: string | undefined, fallbackSalt: string): string {
  if (envVar && envVar.trim().length >= 16) {
    return envVar.trim();
  }
  // Ephemeral-safe deterministic machine key for local dev restarts when env var is unset
  return crypto
    .createHash('sha256')
    .update(`gigbounty-dev-local:${process.cwd()}:${fallbackSalt}`)
    .digest('hex');
}

const encryptionSecret = resolveRuntimeSecret(process.env.VAULT_ENCRYPTION_KEY, 'vault-aes');
const sessionSecret = process.env.PIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const firebaseProjectId = (process.env.FIREBASE_PROJECT_ID || 'gigbounty---answer').trim();
const adminEmails = (process.env.ADMIN_EMAILS || 'sharmiltejani@gmail.com')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

const vault = new VaultService({
  storagePath: vaultFilePath,
  encryptionSecret,
  sessionSecret,
  adminEmails,
  adminPasscodeEnv: process.env.ADMIN_PASSCODE,
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Mount API routes
  app.use('/api', createApiRouter({ vault, firebaseProjectId }));

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GigBounty 3D Reward Passport server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GigBounty server:', err);
  process.exit(1);
});
