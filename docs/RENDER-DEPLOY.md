# =============================================================================
# Deploy no Render — o que JÁ está pronto no projeto + o que SÓ VOCÊ clica
# =============================================================================

## Já preparado no código (não precisa mexer)

- backend escuta em 0.0.0.0 (obrigatório no Render)
- SQLite em backend/data/ (caminho certo no monorepo e no Render)
- Dockerfile (Node 22)
- render.yaml (Blueprint)
- /health para health check
- script: node scripts/gerar-secrets-render.cjs

## Conta Render

Você já criou. Próximo passo: criar o Web Service.

### Opção A — Blueprint (mais fácil se o código estiver no GitHub)

1. Instale o Git (se ainda não tiver): https://git-scm.com/download/win
2. Crie um repositório privado no GitHub com o código deste projeto
3. No Render: New → Blueprint → conecte o repositório
4. Confirme o serviço deu-negocio-api e Create
5. Copie a URL pública (ex.: https://deu-negocio-api.onrender.com)
6. Teste no navegador: https://SUA-URL.onrender.com/health
   Deve responder algo como {"ok":true} ou status 200

### Opção B — Web Service manual (sem Blueprint)

1. New → Web Service → conecte o GitHub (mesmo requisito de repo)
2. Root Directory: backend
3. Runtime: Node
4. Build: npm install
5. Start: npm start
6. Instance: Free (dorme após ~15 min sem uso) ou Starter (~US$ 7, 24h)
7. Em Environment, cole as variáveis (gere com o comando abaixo)

## Gerar secrets no seu PC

Na pasta do projeto, no terminal:

  node scripts/gerar-secrets-render.cjs

Copie cada linha Key=Value para Environment no Render.
Guarde o ADMIN_TOKEN — o painel Admin do PC usa esse valor.

Variáveis importantes além dos secrets:
- PRIVACY_POLICY_URL=https://detudoumpoucomais.com.br/privacidade
- ALLOW_PREVIEW_SIMULATE=false
- EMAIL_DEV_CODE=true  (mude para false quando tiver SMTP real)
- CORS_ORIGINS=*

## Depois que a API subir

Anote a URL HTTPS do Render. Nas próximas etapas apontamos o app
(API_BASE_URL) e o Admin para essa URL — isso eu faço no código quando você
me passar o link.

## Aviso Free

No plano Free o serviço “dorme”. O primeiro acesso após dormir pode demorar
~30–60s. Para Play Store em produção, o ideal é Starter (sempre ligado).
