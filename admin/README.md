# Painel Admin — Deu Negócio (NW.js)

Desktop administrativo para gerenciar usuários, validar a taxa de **R$ 10,00/mês** e moderar anúncios por categoria e localização.

## Como rodar

```bash
cd admin
npm install
npm start
```

Isso baixa o runtime NW.js via pacote `nw` e abre a janela do painel.

### Alternativa com `nw.exe` local

Se você já tiver o NW.js instalado:

```bash
# PowerShell — ajuste o caminho do nw.exe
& "C:\caminho\para\nw.exe" .
```

## Funcionalidades

- **Dashboard** — KPIs, anúncios por categoria, pendências
- **Usuários** — listar, filtrar, suspender/reativar
- **Pagamentos** — validar taxa R$ 10 e liberar cota de 10 anúncios
- **Moderação** — aprovar/rejeitar/pausar por categoria, região, estado e cidade
- **Saldo de anúncios** — cota, usados e restantes por mês

Dados de demonstração ficam no `localStorage` do Chromium embutido no NW.js.
