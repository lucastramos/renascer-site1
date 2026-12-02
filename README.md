# Gráfica & Impressão 3D — Sistema Web

Site completo para pedidos online de **banners**, **adesivos** e **impressão 3D**, com dois tipos de acesso:

- **Cliente**: cadastro/login, configurador com preço automático por m², envio da arte, carrinho, checkout (entrega ou retirada), resumo via WhatsApp e acompanhamento dos pedidos.
- **Proprietário (admin)**: dashboard de vendas, gestão de pedidos (status, pagamento, preço de itens sob orçamento, download das artes), produtos/preços e clientes.

**Stack:** React + TypeScript + Vite · Tailwind CSS · Supabase (Postgres, Auth, Storage) · Recharts · lucide-react

---

## Estrutura de pastas

```
grafica-web/
├── supabase/
│   └── schema.sql            # Banco completo: tabelas, RLS, triggers, RPCs, bucket e produtos iniciais
├── src/
│   ├── components/           # Header, Footer, Logo, ProtectedRoute, configurador, lista de itens, timeline, UI base
│   ├── contexts/             # AuthContext (sessão + perfil) e CartContext (carrinho por usuário)
│   ├── hooks/useAsync.ts     # Carregamento / erro / recarregar
│   ├── lib/                  # supabase, config, formatação, datas, preços, WhatsApp, erros, categorias
│   ├── services/             # products, orders, storage, metrics, customers, payment (futuro)
│   ├── pages/
│   │   ├── auth/             # Login, Cadastro, Esqueci a senha, Redefinir senha
│   │   ├── admin/            # Layout, Dashboard, Pedidos, Detalhe do pedido, Produtos, Clientes
│   │   └── *.tsx             # Início, Produtos, Carrinho, Checkout, Meus Pedidos, Detalhe, Contato
│   ├── types/                # Tipos do domínio
│   ├── App.tsx               # Rotas
│   └── main.tsx
├── .env.example
├── tailwind.config.js        # Paleta: amarelo ouro (brand) + grafite (ink)
└── vercel.json               # Rewrite para SPA
```

## Rotas

| Rota | Acesso |
|---|---|
| `/`, `/produtos/banners`, `/produtos/adesivos`, `/produtos/impressao-3d`, `/contato`, `/carrinho` | Público |
| `/entrar`, `/cadastro`, `/esqueci-senha`, `/redefinir-senha` | Público |
| `/checkout`, `/meus-pedidos`, `/meus-pedidos/:id` | Cliente logado |
| `/admin`, `/admin/pedidos`, `/admin/pedidos/:id`, `/admin/produtos`, `/admin/clientes` | Somente admin |

---

## 1. Configurar o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
   Isso cria tabelas, políticas de segurança (RLS), o bucket privado `artes` e os produtos iniciais
   (Banner R$ 60,00/m², Adesivo R$ 50,00/m², Impressão 3D sob orçamento).
3. Em **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:5173` (depois troque pela URL de produção)
   - **Redirect URLs**: adicione `http://localhost:5173/**` e, depois, `https://SEU-DOMINIO/**`
4. Em **Project Settings → API**, copie a **Project URL** e a **anon public key**.

> Em **Authentication → Providers → Email** você pode desativar "Confirm email" para testes. Em produção, mantenha ativado.

## 2. Rodar localmente

Requisitos: Node.js 18+.

```bash
npm install
cp .env.example .env      # no Windows: copy .env.example .env
```

Preencha o `.env`:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key
VITE_BUSINESS_NAME=Nome da Gráfica
VITE_WHATSAPP_NUMBER=55DDDNUMERO     # só números, com 55 + DDD
VITE_CONTACT_EMAIL=contato@exemplo.com
VITE_CONTACT_ADDRESS=Rua..., Cidade - UF
VITE_CONTACT_HOURS=Seg a Sex, 8h às 18h
```

Itens de contato vazios simplesmente não aparecem no site (nada de dados fictícios).

```bash
npm run dev     # http://localhost:5173
```

## 3. Criar o primeiro admin (proprietário)

1. Cadastre-se normalmente pelo site em `/cadastro`.
2. No Supabase, abra o **SQL Editor** e rode (com o seu e-mail):

```sql
update public.profiles set role = 'admin' where email = 'seu-email@exemplo.com';
```

3. Saia e entre de novo no site: aparecerá o botão **Painel** e você será levado a `/admin`.

> Por segurança, o papel (`role`) não pode ser alterado pelo site — só pelo SQL Editor do Supabase.

## 4. Deploy na Vercel

1. Suba o projeto para um repositório no GitHub (o `.env` fica fora pelo `.gitignore`).
2. Na [Vercel](https://vercel.com), **Add New → Project** e importe o repositório (framework: Vite, detectado automaticamente).
3. Em **Environment Variables**, adicione as mesmas variáveis do `.env`.
4. **Deploy**. O `vercel.json` já garante que rotas como `/admin/pedidos` funcionem ao recarregar a página.
5. Volte ao Supabase (**Authentication → URL Configuration**) e coloque a URL da Vercel em **Site URL** e **Redirect URLs**.

---

## Como funciona

**Preços.** O navegador mostra uma prévia, mas o valor oficial é calculado no banco pela função `create_order`,
com o preço vigente do produto (o cliente não consegue alterar valores). Cada item guarda o preço da época,
então mudar o preço depois não altera pedidos antigos.

**Impressão 3D.** As peças são vendidas pelo Catálogo 3D, com o Valor que o proprietário cadastra no painel
(obrigatório; peças sem valor não aparecem no site). Rode `supabase/014_3d_sem_orcamento.sql` para desativar o
antigo produto "Impressão 3D sob orçamento". Pedidos antigos com itens sem valor ainda podem ser precificados
no detalhe do pedido.

**Status.** Recebido → Em análise → Aguardando pagamento → Em produção → Pronto → Enviado → Concluído (ou Cancelado).
Toda mudança fica registrada com data/hora em `order_status_history`. O cliente pode cancelar enquanto o pedido estiver "Recebido".

**Arquivos.** As artes vão para o bucket privado `artes`, na pasta do próprio cliente. Só o dono e o admin conseguem baixar,
por meio de links temporários (10 minutos). Formatos aceitos: PDF, PNG, JPG e STL, até 50 MB.

**Métricas.** Faturamento de hoje, últimos 7 dias e mês atual; e, para o período escolhido: faturamento, pedidos,
ticket médio, vendas por dia, faturamento por categoria, produtos mais vendidos e pedidos por status.
Pedidos cancelados não entram no faturamento.

**Pagamento online (futuro).** A tabela `orders` já tem `payment_status`, `payment_method` e `payment_reference`,
e `src/services/paymentService.ts` descreve como integrar um provedor via Supabase Edge Function, sem expor chaves secretas.

---

## Atualização: comprovante de pagamento (PIX)

1. Rode `supabase/002_comprovante_pagamento.sql` no SQL Editor do Supabase (uma vez).
2. Adicione `VITE_PIX_KEY` e `VITE_PIX_NAME` no `.env` e na Vercel.

Fluxo: o cliente paga via PIX e envia o comprovante na página do pedido → o proprietário confere no painel
(Confirmar / Recusar) → só então o pedido pode ir para "Em produção". A trava também é aplicada no banco.

## Pagamento pelo site: Mercado Pago (Pix, crédito e débito)

Quando o Mercado Pago está configurado, o cliente paga na página do pedido, sem sair do site:
cartão de crédito (até 12x), cartão de débito ou Pix (QR Code e copia e cola). O pagamento aprovado
marca o pedido como **pago** sozinho, e aí ele pode ir para "Em produção". Não há mais pagamento na entrega.
Sem a configuração, o site continua com o Pix manual e o envio do comprovante.

Como funciona por dentro:
- o formulário do cartão é do Mercado Pago (o número do cartão não passa pelo site);
- `api/mp-pagar.ts` (Vercel) cria a cobrança com a chave secreta, sempre com o total do pedido no banco;
- `api/mp-webhook.ts` recebe o aviso do Mercado Pago (Pix pago, estorno), confere o pagamento na API
  e atualiza o pedido. O navegador não consegue marcar um pedido como pago.

Configuração (uma vez):
1. Rode `supabase/016_mercado_pago.sql` no SQL Editor do Supabase.
2. No Mercado Pago: **Suas integrações → Criar aplicação** (tipo "Pagamentos online", produto
   "Checkout Transparente"/"Checkout Bricks"). Em **Credenciais de produção** copie a *Public Key* e o *Access Token*.
   Para testar antes, use as **credenciais de teste** e os cartões de teste do Mercado Pago.
3. Em **Webhooks** da aplicação, cadastre `https://SEU-DOMINIO/api/mp-webhook` com o evento **Pagamentos**
   e copie a **assinatura secreta**.
4. Na Vercel → **Settings → Environment Variables** adicione:
   - `VITE_MP_PUBLIC_KEY` — Public Key
   - `MP_ACCESS_TOKEN` — Access Token (secreto)
   - `MP_WEBHOOK_SECRET` — assinatura secreta do webhook
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase → Project Settings → API → `service_role` (secreta)
   - `SITE_URL` — opcional, ex.: `https://www.seusite.com.br`
5. Faça um novo deploy (Deployments → Redeploy) para o site pegar as variáveis.

> As funções em `/api` só rodam na Vercel (ou com `vercel dev`); no `npm run dev` o formulário aparece,
> mas o pagamento não é enviado.

## Visual da marca

Tema preto e dourado. As artes dos serviços ficam em `public/servicos/` — para trocar por versões em alta
resolução, substitua os arquivos mantendo os mesmos nomes.
