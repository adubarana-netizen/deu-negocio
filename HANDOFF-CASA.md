# Deu Negócio — handoff para o PC de casa (Cursor)

Leia este arquivo no início de qualquer chat novo neste projeto.
Projeto: intermediário de contatos (cliente ↔ anunciante). Package Android: `com.deunegocio.app`.

## Pasta a abrir no Cursor

Abra a raiz do projeto (não só `app` ou `mobile`):

`Deu Negocio/`

Fonte canônica da UI do app: `app/nw-app/` (espelhar em `app/src/` e `mobile/www` quando rebuildar APK).
Admin desktop: `admin/` (NW.js em `admin/nw-app/`).
Backend: `backend/src/` (Express + SQLite local, porta **3333**).
Worker IA (Cloudflare): `workers/ai-image/` → `https://deu-negocio-ai.adubarana.workers.dev`.

## Como o app funciona (arquitetura)

1. **APK no celular** = só a interface (Capacitor). Não hospeda servidor.
2. **Backend no PC** (`npm run backend`) = API real (login, perfil, tickets, denúncias, confirmação de compra, proxy IA).
3. Celular na **mesma Wi‑Fi** usa `API_BASE_URL=http://IP-DO-PC:3333` no `.env` → depois `npm run env:generate`.
4. Se o PC desliga ou o processo para → app não fala com API.
5. **Para usuários reais / Play Store**: backend precisa ir para a **nuvem 24h** (Railway/Render/VPS etc.), não ficar no PC de casa.

Secrets: arquivo `.env` na raiz (não versionar). Client-safe sai em `data/env.generated.js` via `npm run env:generate`.

Comandos úteis:
- `npm run backend` — API
- `npm run admin` — painel admin
- `npm run env:generate` — regenera config do app a partir do `.env`
- Rebuild APK: sync Capacitor + build Android em `mobile/` (mudança de UI exige novo APK)

## O que já está feito

- Cadastro com escolha **Cliente | Anunciante** (`perfil_definido`, `PATCH /api/auth/perfil`)
- Tickets/denúncias app ↔ admin via API (`ADMIN_TOKEN`)
- Login Google fake removido/oculto
- Mensagens de rede em português; olhinho de senha
- Anúncios de **demonstração removidos** (`app/nw-app/data/demo.js` = `[]`; admin seed vazio `deu-negocio-admin-v2`)
- IAP Combo Turbinar R$ 1 via RevenueCat (`combo_turbinar_1real`)
- `ALLOW_PREVIEW_SIMULATE=false` (sem compra fake no preview)
- Backend recusa confirmação `store=preview` / `simulate`
- Webhook RevenueCat preparado (`/webhooks/revenuecat`)
- Cleartext HTTP LAN no Android (só para teste local)
- Worker IA com secret; app chama `/api/ia/generate`, não o Worker direto

## O que falta (prioridade)

### Bloqueado / pausado (precisa dinheiro Play Console)
- Criar app na Play Console
- Produto IAP `combo_turbinar_1real` + link RevenueCat
- Trocar chave teste `test_...` por chave produção `goog_...` no `.env`
- Data Safety / políticas da loja
- Assinatura / build AAB de produção

### Infra para app “sempre no ar”
- Hospedar backend na nuvem (SQLite ou Postgres)
- `API_BASE_URL=https://...` público
- Desligar cleartext HTTP em produção
- Webhook RC precisa de URL pública (PC local na LAN não recebe sozinho)

### Opcional / incompleto
- SMTP Gmail (confirmação de e-mail) — usuário ainda não configurou; `EMAIL_DEV_CODE` ainda útil em local
- Taxa mensal **R$ 10** (cota anunciante) ainda não é IAP Google; fluxo local/admin — separado do Combo R$ 1
- `REVENUECAT_SECRET_API_KEY` / `REVENUECAT_WEBHOOK_AUTH` para validação forte em produção

## Arquivos-chave

- App: `app/nw-app/app.js`, `index.html`, `data/api.js`, `data/billing.js`, `data/billing-config.js`, `data/demo.js`
- Backend: `backend/src/index.js`, `config.js`, `routes/auth.js`, `billing.js`, `tickets.js`, `denuncias.js`, `admin.js`, `webhooks.js`, `ia.js`
- Mobile: `mobile/capacitor.config.json`, `mobile/www/`, package `com.deunegocio.app`
- Env: `.env` + `.env.example` + `scripts/generate-runtime-config.mjs`

## Ao abrir neste PC (casa)

1. Copiar/abrir a pasta **inteira** `Deu Negocio` (incluir `.env` se quiser as chaves).
2. Ajustar `API_BASE_URL` para o IP Wi‑Fi **deste** PC.
3. `npm install` se necessário; `npm run env:generate`; `npm run backend`.
4. Firewall liberar porta 3333.
5. Rebuild APK se o IP ou a UI mudaram.

## Conversa anterior

O chat longo deste projeto estava **local** no outro PC (não confiar em sync automático do histórico). Use este arquivo + o código como fonte da verdade.

## Regra para o agente

- Responder em português.
- Não inventar Play Console / IAP como “já publicado”.
- Não commitar `.env` nem secrets.
- Fonte UI: preferir editar `app/nw-app/` e espelhar para `mobile/www` / assets ao rebuildar.
