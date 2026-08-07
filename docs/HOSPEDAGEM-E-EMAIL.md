# Hospedagem da API + e-mail (engatilhado)

Estes passos **você** finaliza quando tiver conta/domínio. O app já está pronto para apontar.

## 1) API 24h com HTTPS (escolha 1)

Opções simples (qualquer uma):

- **Railway / Render / Fly.io** — sobe o Node do `backend/`, porta `PORT`, volume ou SQLite persistente.
- **VPS** (Contabo, DigitalOcean, etc.) — Node + Nginx + certificado Let’s Encrypt.

No `.env` do **build de loja** (não precisa mudar o de teste da LAN agora):

```env
NODE_ENV=production
API_BASE_URL=https://api.seu-dominio.com
CORS_ORIGINS=capacitor://localhost,https://localhost
ALLOW_UNVERIFIED_IAP=false
ALLOW_PREVIEW_SIMULATE=false
EMAIL_DEV_CODE=false
REVENUECAT_SECRET_API_KEY=sk_...
REVENUECAT_API_KEY_GOOGLE=goog_ou_appl_producao
```

Depois: `node scripts/generate-runtime-config.mjs` e sync do `mobile/www`.

## 2) E-mail real (SMTP)

Exemplo Gmail:

1. Conta Google → Senhas de app.
2. No `.env`:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu@gmail.com
SMTP_PASS=senha-de-app
SMTP_FROM=Deu Negocio <seu@gmail.com>
EMAIL_DEV_CODE=false
```

Reinicie o backend. Cadastro passa a exigir o código no e-mail (sem código na resposta da API).

## 3) Capacitor release

Antes de gerar o AAB da loja:

```text
copiar mobile/capacitor.config.production.json → mobile/capacitor.config.json
```

No dia a dia (teste LAN), mantenha o `capacitor.config.json` atual com cleartext.

## O que NÃO muda nos seus atalhos de teste

Enquanto o `.env` local continuar com:

- `API_BASE_URL=http://SEU-IP:3333`
- `ALLOW_UNVERIFIED_IAP=true` (padrão se omitido)
- `ALLOW_PREVIEW_SIMULATE=false` ou `true` só se quiser simular compra no PC
- `EMAIL_DEV_CODE=true`

…os atalhos **Admin**, **backend** e o preview do app no PC/celular na mesma rede continuam iguais.
