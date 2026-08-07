# Ficha Google Play — Deu Negócio (texto pronto para colar)

Use estes textos na Play Console ao publicar. Ajuste nomes/contato se precisar.

---

## Título curto (até ~30 caracteres)
Deu Negócio

## Descrição curta (até 80 caracteres)
Intermediário local: descubra comércios perto de você e fale no WhatsApp.

## Descrição completa (colar na ficha)

O Deu Negócio é um aplicativo de intermediação e divulgação de anúncios locais. Você desliza (swipe) pelos comércios, serviços e oportunidades da sua cidade e, quando tiver interesse, inicia o contato direto com o anunciante.

Importante — o que o app É e o que NÃO É:

• O Deu Negócio NÃO vende produtos ou serviços dos anunciantes.
• O Deu Negócio NÃO processa pagamento, entrega nem garantia entre cliente e anunciante.
• Toda negociação, contratação e pagamento entre as partes ocorre FORA do app (WhatsApp ou outros canais escolhidos pelo anunciante).

Links opcionais no perfil do anunciante (Instagram, TikTok, Shopee, Mercado Livre etc.) existem apenas como vitrine: para o cliente visualizar o trabalho ou a loja do anunciante. Preencher esses campos é opcional e não caracteriza compra dentro do Deu Negócio.

Recursos do app (para anunciantes e clientes):
• Feed por proximidade e categorias
• Interesse, favoritos e contato via WhatsApp
• Painel do anunciante com anúncios e estatísticas
• Planos/recursos da própria plataforma (cota, impulso, imagens com IA), quando disponíveis, cobrados pela Google Play

Ao usar o app, você concorda com os Termos de Uso e a Política de Privacidade disponíveis no cadastro.

---

## Categoria sugerida
Negócios / Estilo de vida (ou a mais próxima na Console)

## Conteúdo / público
Livre (sem conteúdo adulto). Anúncios são moderáveis e há canal de denúncia.

## Declarações úteis na Console
- App de intermediação / classificados locais
- Compras no app: sim (só planos/recursos da plataforma via Play Billing / RevenueCat)
- Anúncios de terceiros: divulgação; venda entre usuários fora do app

---

## Checklist técnico (billing)
1. Produtos IAP na Play Console com os mesmos `productId` do app:
   - `taxa_mensal_10` (R$ 10 — cota base do mês)
   - `ia_imagens_5`, `cota_*`, `impulso_*`
2. App vinculado ao RevenueCat com chave de **produção** Google (não `test_`).
3. No servidor: `REVENUECAT_SECRET_API_KEY` + webhook auth (reembolso revoga taxa).
4. Conta de teste licenciada para validar compras antes do release.
5. `PRIVACY_POLICY_URL` HTTPS pública na ficha (ver `docs/PLAY-CONSOLE-PENDENCIAS.md`).
6. `API_BASE_URL` HTTPS em build de loja; release Android sem cleartext HTTP.
