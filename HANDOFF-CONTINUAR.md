# Deu Negócio — HANDOFF (continuar de outro PC)

**Data deste ponto:** 7 ago 2026  
**Leia este arquivo no 1º chat do Cursor no outro computador.**  
**Instrução ao Cursor:** tudo que der para fazer no código/terminal/GitHub a partir desta pasta, faça. O que exigir login em site externo (Render, Play, Gmail), explique em passos curtos e espere o usuário. Não peça o que já está feito abaixo.

---

## Como abrir no outro PC

1. Copiar a pasta **inteira** `Deu Negocio` (incluindo `.env`, `.git`, `node_modules` se tiver — ou rode `npm install` depois).
2. No Cursor: **File → Open Folder** → raiz `Deu Negocio/` (não só `app` ou `mobile`).
3. Colar no chat: *“Leia HANDOFF-CONTINUAR.md e continue de onde parei.”*

### Contas / links já existentes

| O quê | Valor |
|--------|--------|
| GitHub (código) | https://github.com/adubarana-netizen/deu-negocio |
| Usuário GitHub | `adubarana-netizen` |
| E-mail Git | `adubarana@gmail.com` / nome `Ademilson José` |
| Política de privacidade (HTTPS) | https://detudoumpoucomais.com.br/privacidade |
| Conta Render | **já criada** — falta criar o Web Service |
| Conta Play Console | **já criada** (etapa 1) |
| Package Android | `com.deunegocio.app` |
| API local | porta **3333** |
| UI canônica | `app/nw-app/` (espelhar em `app/src/` e `mobile/www`) |

**Importante:** o arquivo `.env` **não** está no GitHub. Leve a pasta com o `.env`, ou o outro PC não terá secrets locais.

---

## O que JÁ FOI FEITO (não refazer)

### Produto / app
- App intermediário de contatos (Capacitor + preview NW.js).
- Painel Admin: Auditoria Financeira, Config Globais, Lista Negra, Denúncias, Suporte.
- Período grátis: 30 dias desde cadastro; sem 1º contato de cliente → não cobra; no 1º contato → modal de plano (`backend/src/services/trialGratis.js`).
- WhatsApp/links com mensagem por tipo + UTM Shopee/ML + stats.
- Códigos de avaliação: cliente resgata; aviso no menu do anunciante.
- Dados de teste limpos (script `scripts/wipe-test-data.cjs`) — cache local do preview/celular pode ainda precisar limpar à mão.

### Jurídico / Play (parcial)
- Conta Play Console criada (usuário).
- Política HTTPS publicada: `https://detudoumpoucomais.com.br/privacidade` (Cloudflare Pages do projeto vizinho / domínio detudoumpoucomais).
- HTML fonte: `docs/privacidade.html`.

### Infra código (pronto no repo)
- Backend: `0.0.0.0`, SQLite em `backend/data/`, Node `>=22`, `/health`.
- `backend/Dockerfile`, `render.yaml`, `docs/RENDER-DEPLOY.md`.
- Script secrets: `node scripts/gerar-secrets-render.cjs`.
- `.env.example` com `PRIVACY_POLICY_URL` preenchida.

### Git / GitHub (feito neste PC)
- Repositório local + remote `origin`.
- Commit `fc7a956` na `main`, **já enviado** para o GitHub.
- Binários NW.js / `.env` / SQLite **fora** do Git (`.gitignore`).

---

## ONDE PAREMOS (próximo passo imediato)

**Etapa atual: criar o Web Service no Render e obter a URL HTTPS da API.**

O código já está no GitHub. Falta o usuário clicar no dashboard do Render.

---

## O QUE O USUÁRIO FAZ MANUALMENTE (detalhado)

### A) No outro PC (setup uma vez)
1. Instalar **Git** se não tiver: https://git-scm.com/download/win  
2. Instalar **Node 22+** se não tiver.  
3. Abrir a pasta no Cursor.  
4. Se a pasta veio **sem** `.git` (só cópia de arquivos):  
   `git clone https://github.com/adubarana-netizen/deu-negocio.git`  
   e copiar o `.env` antigo para dentro da pasta clonada.  
5. Se a pasta veio **com** `.git` (pendrive/HD com a pasta completa):  
   na raiz: `git status` → deve mostrar `main...origin/main`.  
6. Configurar identidade Git **só se** `git config user.name` estiver vazio:  
   - name: `Ademilson José`  
   - email: `adubarana@gmail.com`  
7. `npm install` na raiz (e `npm install` em `backend/` se necessário).  
8. Conectar GitHub no Cursor se for usar push/PR.

### B) Render — criar a API na nuvem (AGORA)
1. Login: https://dashboard.render.com  
2. **New → Blueprint** (preferido) **ou** **New → Web Service**.  
3. Conectar conta GitHub → autorizar → escolher `adubarana-netizen/deu-negocio`.  
4. Se Blueprint: confirmar serviço `deu-negocio-api` do `render.yaml` → Create.  
5. Se Web Service manual:  
   - **Root Directory:** `backend`  
   - **Runtime:** Node  
   - **Build Command:** `npm install`  
   - **Start Command:** `npm start`  
   - Plano: Free (dorme ~15 min) ou Starter (~US$ 7, 24h — melhor para loja).  
6. **Environment** — no PC, na pasta do projeto:  
   ```bash
   node scripts/gerar-secrets-render.cjs
   ```  
   Colar no Render cada `KEY=value`. Guardar o **ADMIN_TOKEN** (Admin do PC usa depois).  
   Garantir também:  
   - `PRIVACY_POLICY_URL=https://detudoumpoucomais.com.br/privacidade`  
   - `ALLOW_PREVIEW_SIMULATE=false`  
   - `NODE_ENV=production`  
   - `CORS_ORIGINS=*`  
7. Esperar o deploy ficar **Live**.  
8. Abrir no navegador: `https://SUA-URL.onrender.com/health` → deve responder OK.  
9. **Copiar a URL** e colar no chat do Cursor.

### C) Depois da URL do Render (usuário só valida; Cursor faz o código)
- Usuário testa `/health` e manda a URL.  
- Cursor: aponta `API_BASE_URL`, regenera env do app, ajusta Admin, cleartext Android produção, etc.  
- Usuário: no celular, instalar APK novo quando o Cursor pedir rebuild.

### D) SMTP (e-mail real) — quando quiser
- Criar senha de app no Gmail (ou outro SMTP).  
- Preencher no Render (e no `.env` local): `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.  
- Cursor: setar `EMAIL_DEV_CODE=false` em produção quando SMTP estiver ok.

### E) Play Store / IAP (mais tarde)
- Criar app na Play Console (ficha, Data Safety, link da política já pronta).  
- Produto IAP + RevenueCat com chave **produção** (`goog_...` / `appl_...`).  
- Assinar AAB e enviar.  
- Cursor: configs no código, `ALLOW_UNVERIFIED_IAP=false`, webhook URL pública do Render, sync Capacitor.

### F) Avisos Free do Render
- Primeiro request após “dormir” pode levar 30–60s.  
- Para loja de verdade, migrar para plano pago 24h.

---

## O QUE O CURSOR DEVE FAZER (sem esperar o usuário “programar”)

Sempre que o usuário estiver no chat e for possível:

1. **Assim que receber a URL do Render:**  
   - Atualizar `.env` / `.env.example` com `API_BASE_URL=https://...`  
   - Rodar `npm run env:generate`  
   - Ajustar Admin para a mesma API + lembrar `ADMIN_TOKEN`  
   - Revisar Android cleartext / network security para produção HTTPS  
   - Commit + push no GitHub se o usuário autorizar commit  
2. **Espelhar** mudanças de `app/nw-app/` → `app/src/` e `mobile/www` quando mexer na UI.  
3. **Não** inventar secrets; usar o script ou os que o usuário colar.  
4. **Não** commitar `.env`, SQLite, `.nw-userdata`, DLLs do NW.js.  
5. Se Git/GitHub falhar no outro PC: diagnosticar e corrigir (safe.directory em pasta de rede, remote, push).  
6. Continuar checklist Play (`PENDENTE-PLAY-CONSOLE.md`, `docs/PLAY-CONSOLE-PENDENCIAS.md`) item a item, fazendo o que for código/docs.

---

## Arquivos-chave

- Handoff antigo (contexto geral): `HANDOFF-CASA.md`  
- Deploy Render: `docs/RENDER-DEPLOY.md`  
- Play: `PENDENTE-PLAY-CONSOLE.md`, `docs/PLAY-CONSOLE-PENDENCIAS.md`  
- Backend: `backend/src/index.js`, `config.js`, `render.yaml`  
- App: `app/nw-app/`  
- Admin: `admin/`  
- Secrets locais: `.env` (só na pasta, fora do Git)

## Comandos úteis

```bash
npm run backend
npm run admin
npm run env:generate
node scripts/gerar-secrets-render.cjs
```

---

## Frase pronta para o próximo chat

> Li o HANDOFF-CONTINUAR.md. Pareamos no Render: conta criada, código no GitHub `adubarana-netizen/deu-negocio`. Vou criar o Web Service no Render; quando tiver a URL do /health, você aponta o app. Faça tudo que der no Cursor sem eu pedir de novo.
