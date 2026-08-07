# Data Safety / Declarações Play Console (texto pronto)

Cole/adapte na Play Console → **Política do app → Segurança dos dados**.
Só finalize depois de abrir a conta Console.

## Coleta de dados — sim

| Dado | Coletado? | Compartilhado com terceiros? | Finalidade | Obrigatório? |
|------|-----------|------------------------------|------------|--------------|
| Nome | Sim | Não (só no seu servidor) | Conta / perfil | Sim para conta |
| E-mail | Sim | Não* | Conta / login / suporte | Sim |
| Telefone / WhatsApp | Sim (anunciante) | Visível a clientes no match | Contato comercial | Sim para anunciante |
| Localização aproximada | Sim (se o usuário autorizar) | Não | Mostrar anúncios perto | Não (pode negar GPS) |
| CPF/CNPJ | Sim (anunciante) | Não | Antifraude / unicidade | Sim para anunciante |
| Fotos do anúncio | Sim | Visíveis no feed | Divulgação | Sim para anunciar |
| Compras no app | Sim (via Google Play / RevenueCat) | Google processa o pagamento | Taxa, cotas, IA, impulso | Não (só quem compra) |
| Mensagens de suporte | Sim | Não | Atendimento | Não |

\*E-mail do anunciante **não** vai no feed público (código já remove). WhatsApp/links do anúncio são o canal de contato.

## Segurança

- Dados em trânsito: **HTTPS** na versão de loja (API na nuvem).
- Dados em repouso: SQLite no servidor; CPF/CNPJ **criptografados** (AES).
- Usuários podem pedir **exclusão de conta** no app (perfil).

## Compras

- Declara: **Sim, o app usa o sistema de faturamento do Google Play** para recursos da plataforma (taxa mensal, cotas, impulsos, imagens IA).
- **Não** processa pagamento entre cliente e anunciante.

## Localização

- Uso: proximidade de anúncios.
- Pedir só em runtime; explicar na ficha: “para mostrar negócios perto de você”.

## Crianças

- Público-alvo sugerido: **18+** (já nos Termos). Não voltado a crianças.
