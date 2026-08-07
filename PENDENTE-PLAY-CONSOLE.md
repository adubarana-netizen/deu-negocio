# ⏸ PENDENTE — Play Console / nuvem (não mexer até você finalizar)

> **Status: AGUARDANDO VOCÊ**  
> Esta seção fica **congelada** no repositório até você abrir a conta Play Console e (se quiser publicar na loja) hospedar a API.  
> O app **já funciona** nos atalhos de teste (PC + celular na LAN).  
> Detalhes técnicos: `docs/PLAY-CONSOLE-PENDENCIAS.md` · `docs/HOSPEDAGEM-E-EMAIL.md` · `docs/DATA-SAFETY-PLAY.md`

---

## O que ainda depende de você

| # | Item | Precisa de site completo? |
|---|------|---------------------------|
| 1 | Conta **Google Play Console** | Não |
| 2 | **URL HTTPS** da Política de Privacidade | **Não** — só **uma página** pública (ver abaixo) |
| 3 | Produtos IAP + chave RevenueCat de produção | Não |
| 4 | API 24h com **HTTPS** (quando for publicar na loja) | Não é “site”, é o **servidor do app** |
| 5 | SMTP (e-mail real) + Data Safety na Console | Não |

---

## Precisa criar um site?

**Não é obrigatório criar um site institucional / landing page.**

A Google Play **exige** um link **HTTPS público** da **Política de Privacidade** (e às vezes da exclusão de conta). Isso pode ser:

- Uma **única página** (HTML ou Markdown publicado)
- **Google Sites**, Notion público, Carrd, GitHub Pages — grátis e simples
- Ou uma pasta no seu domínio futuro, se tiver

**Não precisa** de loja online, blog, nem site bonito de marketing só por causa da Play.

A **API** (backend) na nuvem também **não é um site**: é o endereço `https://api...` que o celular chama. Só é necessário quando for **sair da LAN** e publicar o app na loja para o mundo.

---

## Enquanto isto estiver PENDENTE

- Continuar testando com os **atalhos** e o `.env` local (HTTP da rede).
- **Não** colocar `ALLOW_UNVERIFIED_IAP=false` nem chave de produção até a Console estar pronta.
- Quando finalizar, avise no chat: aí trocamos este título para **CONCLUÍDO** e preenchemos as URLs/chaves.

---

*Arquivo âncora do repositório — mantenha no topo / raiz. Não apagar.*
