# Worker AI — Deu Negócio (protegido)

Proxy da Cloudflare Workers AI. **Exige** `Authorization: Bearer <AI_WORKER_SECRET>`.

O app móvel **não** chama este Worker diretamente — só o backend (`/api/ia/generate`).

## Credenciais (.env na raiz)

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `AI_WORKER_SECRET` (mesmo valor no backend e no Worker)
- `AI_WORKER_ENDPOINT`
- `API_BASE_URL` (URL do backend para o app)

## Deploy

```bash
npm install
# Preencha .env
npm run deploy:ai
```

## Custo

Auth/rate-limit: **R$ 0**.  
Workers AI: só cobra ao gerar imagem (já existente). Sem serviço pago novo.
