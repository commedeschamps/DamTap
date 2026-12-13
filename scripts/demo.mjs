// A dedicated read-only demo stack: no credentials or access to an existing database.
const backendPort = process.env.DEMO_BACKEND_PORT || '8081';
Object.assign(process.env, {
  DAMTAP_DEMO: 'true',
  BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  FRONTEND_PORT: process.env.DEMO_FRONTEND_PORT || '3001',
  PORT: backendPort,
  SPRING_PROFILES_ACTIVE: 'dev',
  DB_URL: 'jdbc:h2:mem:damtap-presentation;DB_CLOSE_DELAY=-1',
  DB_USER: 'sa',
  DB_PASSWORD: '',
  SEED_DEMO: 'true',
  DEMO_MINIMUM_DURATION_HOURS: '720',
  ADMIN_API_KEY: '',
  CUSTOMER_JWT_ISSUER: '',
  CUSTOMER_JWT_AUDIENCE: '',
});
await import('./dev.mjs');
