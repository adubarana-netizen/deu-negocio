# Deu Negócio

Aplicativo intermediário de contatos (estilo Tinder) que conecta **clientes** a **anunciantes**.  
Não é um app de compras diretas — o objetivo é gerar interesse e contato.

## ⏸ PENDENTE — Play Console / nuvem

**Não alterar até você finalizar.** Ver arquivo âncora na raiz: [`PENDENTE-PLAY-CONSOLE.md`](./PENDENTE-PLAY-CONSOLE.md).  
Os atalhos de teste (PC/LAN) continuam normais.

## Quem pode anunciar

- Lojistas
- Restaurantes
- Prestadores de serviço
- Autônomos
- Venda de itens usados

## Regras de negócio

| Regra | Detalhe |
|-------|---------|
| Taxa mensal | R$ 10,00 por anunciante |
| Cota de anúncios | Até **10 anúncios** por mês pago |
| Localização | Filtros por **Região**, **Estado** e **Cidade** |
| Swipe direita | **Me Interessei** |
| Swipe esquerda | **Não Me Interessei** |

## Estrutura do projeto

```
Deu Negocio/
├── admin/          # Painel desktop (NW.js) — gestão e moderação
├── app/            # App cliente (swipe / contatos)
├── backend/        # API e regras de negócio
└── shared/         # Schema e constantes compartilhadas
```

## Atalhos na Área de Trabalho

| Atalho | Abre |
|--------|------|
| **Deu Negocio Admin** | Painel desktop |
| **Deu Negocio App (Celular)** | Preview do app mobile |

Sempre que modificar o projeto, rode:

```bat
scripts\atualizar-atalhos.bat
```

Isso sincroniza os arquivos para `admin\nw-app` / `app\nw-app` e recria os atalhos (direto no `nw.exe`, sem tela preta).

## Admin (NW.js)

Pasta pronta: `admin\nw-app` (atalho aponta para o `nw.exe` dela).

## Painel administrativo

- Gerenciar usuários (clientes e anunciantes)
- Validar pagamento da taxa de R$ 10,00
- Controlar saldo de anúncios (créditos mensais)
- Moderar anúncios por categoria e localização
