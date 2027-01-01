import { writeFileSync } from 'node:fs';

const { DASHBOARD_HOST, DASHBOARD_ZONE, ACCESS_ISSUER, ACCESS_AUDIENCE, ACCESS_EMAIL, SURVEY_D1_ID, LICENSE_D1_ID } = process.env;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
if (!DASHBOARD_ZONE || !DASHBOARD_HOST?.endsWith('.' + DASHBOARD_ZONE) ||
    !/^[a-z0-9.-]+$/.test(DASHBOARD_HOST) || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(ACCESS_ISSUER) ||
    !/^[a-f0-9]{64}$/i.test(ACCESS_AUDIENCE) || !/^[^\s@]+@[^\s@]+$/.test(ACCESS_EMAIL) ||
    !uuid.test(SURVEY_D1_ID) || !uuid.test(LICENSE_D1_ID)) throw new Error('Configuração incompleta do dashboard.');
const config = {
  name: 'imh-dashboard',
  main: 'worker/index.mjs',
  compatibility_date: '2026-12-22',
  workers_dev: false,
  preview_urls: false,
  observability: { enabled: false },
  routes: [{ pattern: DASHBOARD_HOST, custom_domain: true, zone_name: DASHBOARD_ZONE }],
  assets: { directory: './dist', binding: 'ASSETS', run_worker_first: true },
  vars: { ACCESS_ISSUER, ACCESS_AUDIENCE, ACCESS_EMAIL },
  d1_databases: [{ binding: 'SURVEY_DB', database_id: SURVEY_D1_ID, database_name: 'imh-survey' }, { binding: 'LICENSE_DB', database_id: LICENSE_D1_ID, database_name: 'image-metahub-licenses' }],
};
writeFileSync(new URL('./wrangler.deploy.json', import.meta.url), JSON.stringify(config, null, 2));
