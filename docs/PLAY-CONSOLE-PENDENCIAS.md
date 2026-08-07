# Pendências Play Console + segurança (engatilhadas)

O código já está preparado. Finalize estes itens **depois** de abrir a conta Google Play Console / hospedar a API.

## Precisa da Console / conta Google

1. **Política de Privacidade HTTPS**
   - Publique `docs/POLITICA-PRIVACIDADE.md` em um domínio com HTTPS.
   - `.env`: `PRIVACY_POLICY_URL=https://seu-dominio/...`
   - Rode: `node scripts/generate-runtime-config.mjs`
   - Cole a URL na ficha da Play.

2. **Produtos IAP**
   - `taxa_mensal_10` (R$ 10), `ia_imagens_5`, `cota_*`, `impulso_*`
   - Mesmos IDs no RevenueCat.

3. **Chaves RevenueCat de produção**
   - `REVENUECAT_API_KEY_GOOGLE` = chave real (não `test_`)
   - `REVENUECAT_SECRET_API_KEY` = secret **só no servidor**
   - `ALLOW_UNVERIFIED_IAP=false` (fecha o atalho de desenvolvimento)
   - `REVENUECAT_WEBHOOK_AUTH` = token do webhook

## Precisa de hospedagem (nuvem)

4. **API 24h com HTTPS** — passo a passo: `docs/HOSPEDAGEM-E-EMAIL.md`
5. **Capacitor release** — copiar `mobile/capacitor.config.production.json` → `capacitor.config.json` antes do AAB
6. **Exclusão de conta** — já no app; se a Console pedir URL web, publique instrução
7. **Data Safety** — texto pronto: `docs/DATA-SAFETY-PLAY.md`
8. **SMTP real** — `docs/HOSPEDAGEM-E-EMAIL.md` + `EMAIL_DEV_CODE=false`

## Já feito no código (não depende da Console)

- Bloqueio de alguém editar anúncio de outro (IDOR)
- Rate limit em login/cadastro/código de e-mail
- Saldo de pagamento só para o próprio usuário (ou admin)
- Feed público sem e-mail do anunciante
- `preview_local` bloqueado
- Exclusão de conta no servidor
- Taxa R$ 10 via IAP (`taxa_mensal_10`)
- Android release sem HTTP claro no Manifest

## Seus atalhos de teste (LAN)

Continuam iguais enquanto o `.env` local usar HTTP da LAN e `ALLOW_UNVERIFIED_IAP` não for `false`.
Só mude essas flags no **build de loja**, não no dia a dia.
