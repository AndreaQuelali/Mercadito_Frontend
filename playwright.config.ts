import { defineConfig, devices } from '@playwright/test';
import * as os from 'os';
import * as path from 'path';

// Shared with e2e/run.mjs, which starts the database and Redis
// eslint-disable-next-line @typescript-eslint/no-var-requires
const stack = require('./e2e/stack.json') as {
  apiPort: number;
  appPort: number;
  databaseUrl: string;
  redisPort: number;
  jwtSecret: string;
};

const backendDir = path.resolve(process.env['MERCADITO_BACKEND_DIR'] ?? '../Mercadito_Backend');

// Uses the Google Chrome that is already installed. For a machine without it:
//   E2E_BROWSER=chromium npx playwright install chromium
const useBundledChromium = process.env['E2E_BROWSER'] === 'chromium';

export default defineConfig({
  testDir: './e2e/tests',
  // One shared backend and database: run files one after another, each test creates its own data
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${stack.appPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], ...(useBundledChromium ? {} : { channel: 'chrome' }) },
    },
  ],
  webServer: [
    {
      // Real backend on its own port, database and Redis (see docker-compose.e2e.yaml)
      command: 'npx ts-node src/main.ts',
      cwd: backendDir,
      url: `http://localhost:${stack.apiPort}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        PORT: String(stack.apiPort),
        DATABASE_URL: stack.databaseUrl,
        REDIS_HOST: 'localhost',
        REDIS_PORT: String(stack.redisPort),
        JWT_SECRET: stack.jwtSecret,
        CORS_ORIGIN: `http://localhost:${stack.appPort}`,
        NODE_ENV: 'test',
        SMTP_HOST: '',
        // Semantic search without Voyage: deterministic embeddings, and a low limit so the 429 test is quick
        EMBEDDINGS_PROVIDER: 'fake',
        SEARCH_RATE_LIMIT_PER_MIN: '8',
        // Visitors are limited per IP (SPEC 19); trusting the proxy header lets each test use its own IP
        SEARCH_RATE_LIMIT_PER_MIN_IP: '4',
        TRUST_PROXY: '1',
        // Image uploads (SPEC 14): files in a temp folder, a low limit so the 429 test is quick
        STORAGE_DRIVER: 'local',
        LOCAL_UPLOADS_DIR: path.join(os.tmpdir(), 'mercadito-e2e-uploads'),
        UPLOAD_RATE_LIMIT_PER_MIN: '5',
        // Shopping assistant without OpenAI: a scripted model (SPEC 09)
        LLM_PROVIDER: 'fake',
        ASSISTANT_RATE_LIMIT_PER_MIN: '30',
        // Abuse limits (SPEC 23) must not get in the way of a test run that logs in from one machine
        GLOBAL_RATE_LIMIT_PER_MIN: '100000',
        AUTH_RATE_LIMIT_PER_MIN: '100000',
      },
    },
    {
      command: `npx ng serve --configuration e2e --port ${stack.appPort}`,
      url: `http://localhost:${stack.appPort}`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
