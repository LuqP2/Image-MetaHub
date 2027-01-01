# Painel privado

O Worker serve a interface e executa consultas específicas de leitura nos dois D1 existentes. O vínculo D1 fica isolado neste Worker e as rotas não aceitam SQL. O painel não executa migrações nem grava nos bancos existentes.

## Publicação

1. No Cloudflare Zero Trust, crie uma aplicação Access para o hostname do painel. Adicione uma regra Allow restrita ao e-mail autorizado. Copie o domínio da equipe e o Audience Tag.
2. No GitHub, configure o ambiente `dashboard-production`. Use os segredos `CLOUDFLARE_API_TOKEN` e `ACCESS_EMAIL`. Configure as variáveis `CLOUDFLARE_ACCOUNT_ID`, `DASHBOARD_HOST`, `DASHBOARD_ZONE`, `ACCESS_ISSUER` (URL HTTPS do domínio da equipe), `ACCESS_AUDIENCE`, `SURVEY_D1_ID` e `LICENSE_D1_ID`. O hostname e os dois D1 precisam estar na mesma conta Cloudflare.
3. Execute **Deploy dashboard** na main. A configuração desativa `workers.dev` e previews. Todas as requisições, inclusive arquivos estáticos, passam pela validação do JWT do Access no Worker.
4. No hostname publicado, confirme que a conta autorizada consegue abrir o painel e que uma sessão anônima ou conta diferente fica bloqueada. Verifique também `/api/survey`.

## Validação local

- `node --test packages/dashboard/tests/*.test.mjs`
- `npx --no-install vite build packages/dashboard`

Os testes usam dados sintéticos. As respostas do painel têm `Cache-Control: private, no-store`.
