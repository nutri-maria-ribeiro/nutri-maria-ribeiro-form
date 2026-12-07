# Formulário — Nutri Maria Ribeiro

Formulário próprio (substituto do Tally) com salvamento progressivo, Meta Pixel e dashboard de leads, pronto para GitHub e Vercel.

- **Formulário:** introdução + nome + WhatsApp (+55 Brasil) + objetivos + desafios + Sim/Não sobre investir.
- **Salvamento progressivo:** ao avançar da pergunta de WhatsApp, o lead já é criado como **parcial** no Supabase. Cada etapa atualiza o mesmo registro (`session_id`). Quem abandona aparece no dashboard para recuperação.
- **Pixel Meta:** conjunto de dados `1011928334024884`. Eventos: `PageView`, `ViewContent`, `FormStep` (cada etapa), `LeadParcial` (nome + WhatsApp), `Lead` (completou), `LeadQualificado` (Sim), `Contact` / `WhatsAppClick` (botão final Sim).
- **Conversions API (CAPI):** os eventos de valor (`LeadParcial`, `Lead`, `LeadQualificado`, `Contact`/`WhatsAppClick`) também são enviados pelo servidor, com telefone e nome criptografados em SHA-256, `fbp`/`fbc` e `fbclid`. O navegador e o servidor usam o mesmo `event_id`, para a Meta deduplicar. Sem `META_CAPI_ACCESS_TOKEN` na Vercel, a CAPI fica desligada e só o Pixel dispara. Confirme em `https://SEU-PROJETO.vercel.app/api/meta` — `configured` deve ser `true`.
- **Dashboard:** `/dashboard`, protegido por senha. KPIs, funil por etapa, tabela de leads com filtros Todos / Parciais / Sim / Não, busca, botão para chamar no WhatsApp e exportação CSV.
- **Fase 1 — venda no WhatsApp de volta para o Meta:** o botão “Falar com a Nutri” monta o link com o código do lead (ex.: `NR-8F3K2A`) no texto pré-preenchido, para identificar a conversa. No dashboard, o botão “Venda fechada” grava o pacote (trimestral R$ 960, semestral R$ 1.800, anual R$ 2.160 ou avulso) e envia um evento `Purchase` pela CAPI com `action_source: business_messaging` e `messaging_channel: whatsapp`, com telefone em SHA-256 e `fbp`/`fbc`/`fbclid` guardados no lead. O evento principal da campanha continua sendo o `Lead`. Nada lê o WhatsApp: a venda é marcada por uma pessoa. Se o envio à Meta falhar, a venda fica gravada e o dashboard mostra “Meta pendente” com botão de reenvio (mesmo `event_id`, sem duplicar).
- **Grupo VIP:** ainda não existe. A tela final do caminho **Não** não tem botão quebrado — mostra apenas “Grupo VIP em breve”. Veja abaixo como ativar depois.

## 1. Criar o banco no Supabase (grátis)

1. Crie uma conta/projeto em https://supabase.com (plano gratuito).
2. No projeto, vá em **SQL Editor > New query**.
3. Cole o conteúdo inteiro de `supabase/schema.sql` e clique em **Run**.
   Isso cria as tabelas `leads` e `form_events`, índices, trigger de `updated_at` e as políticas RLS do MVP.
4. Em **Project Settings > API**, copie:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Sem o Supabase configurado, o formulário continua funcionando (não quebra): o progresso fica guardado em `localStorage` no navegador e a API responde `stored: "local-only"`. Mas os leads só aparecem no dashboard depois que o Supabase estiver ligado.

## 2. Subir para o GitHub

```bash
cd nutri-maria-ribeiro-form
git init
git add .
git commit -m "Formulário Nutri Maria Ribeiro com Pixel, Supabase e dashboard"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/nutri-maria-ribeiro-form.git
git push -u origin main
```

> O `git init` já foi feito localmente neste projeto. Falta só criar o repositório no GitHub e apontar o `remote` acima.

## 3. Deploy na Vercel

1. Em https://vercel.com, **Add New > Project**, importe o repositório do GitHub.
2. Framework: **Next.js** (detectado automaticamente). Não mude o comando de build (`npm run build`).
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL` = URL do projeto Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon key do Supabase
   - `NEXT_PUBLIC_PIXEL_ID` = `1011928334024884`
   - `DASHBOARD_PASSWORD` = uma senha forte, só sua (ex.: gerada num gerenciador de senhas)
   - `META_CAPI_ACCESS_TOKEN` = token da API de Conversões (veja a seção 6). Sem ele, a CAPI fica desligada.
4. Clique em **Deploy**. O formulário fica em `https://SEU-PROJETO.vercel.app` e o dashboard em `https://SEU-PROJETO.vercel.app/dashboard`.

### Rodar localmente

```bash
cp .env.example .env.local   # preencha com os valores reais
npm install
npm run dev                  # http://localhost:3000
npm run build                # confere se o build passa
```

## 4. Como trocar o link do Grupo VIP depois

Quando o Grupo VIP existir:

1. Abra `lib/config.ts`.
2. Em `VIP_GROUP_URL`, troque `''` pelo link de convite do grupo, por exemplo:
   ```ts
   export const VIP_GROUP_URL = 'https://chat.whatsapp.com/SEU-CODIGO-DO-GRUPO';
   ```
3. Faça commit + push. A Vercel redeploya sozinha e o botão **“Entrar no Grupo VIP”** passa a aparecer na tela final do caminho **Não**.
4. Nunca use o placeholder `https://wa.me/SEU_LINK_AQUI` — ele era o link quebrado do Tally original.

## 6. Ativar a Conversions API (CAPI)

1. No Gerenciador de Eventos da Meta, abra o conjunto de dados `1011928334024884` > **Configurações** > **API de Conversões** > **Gerar token de acesso**. Copie o token.
2. Na Vercel, vá em **Settings > Environment Variables** e adicione `META_CAPI_ACCESS_TOKEN` com esse token (Production). **Nunca** coloque esse token no código, no GitHub ou com prefixo `NEXT_PUBLIC_`.
3. Faça um redeploy (**Deployments > … > Redeploy**).
4. Para testar sem afetar as campanhas, copie o **código de evento de teste** em Gerenciador de Eventos > **Testar eventos** e adicione `META_TEST_EVENT_CODE` na Vercel também. Depois do teste, remova essa variável e redeploye.
5. Confirme: abra `https://SEU-PROJETO.vercel.app/api/meta` — deve mostrar `"configured": true`. Depois preencha o formulário de teste e veja os eventos chegando em **Testar eventos** com origem **navegador + servidor** e o selo de deduplicação.

O que a CAPI envia: telefone com DDI e nome, sempre em SHA-256 (nunca em texto), mais `fbp`, `fbc` e `fbclid` quando existirem. `ViewContent` e `FormStep` continuam só no Pixel, porque ainda não há telefone para melhorar o match.

Anti-duplicata e anti-travamento: `LeadParcial` e `Lead` disparam só uma vez por sessão, mesmo que o usuário volte e avance de novo. O envio para a CAPI é fire-and-forget com `keepalive` (a tela final e o link do WhatsApp não esperam a Meta responder), e no servidor a CAPI roda em paralelo com o Supabase, com timeout de 4 s.

## 5. Como trocar a senha do dashboard

1. Na Vercel, vá em **Settings > Environment Variables**, edite `DASHBOARD_PASSWORD`.
2. Faça um redeploy (**Deployments > … > Redeploy**).
3. A senha antiga deixa de funcionar imediatamente após o redeploy.

## Estrutura

```
app/page.tsx            Formulário (intro + 5 perguntas + telas finais Sim/Não)
app/dashboard/page.tsx  Dashboard protegido por senha
app/api/leads/route.ts  POST upsert do lead (progressivo) / GET lista p/ dashboard
app/api/events/route.ts POST eventos do funil (ViewContent, FormStep, LeadParcial…)
lib/config.ts           Pixel, WhatsApp, Grupo VIP, cores, perguntas e opções
lib/pixel.ts            Carregamento do Pixel e eventos
lib/supabase.ts         Cliente Supabase + tipos das tabelas
lib/utils.ts            Sessão, UTMs/fbclid, máscara e validação de celular BR
supabase/schema.sql     Tabelas leads e form_events
public/logo.png         Logo da Maria Ribeiro (com fallback para a URL original)
```

## Observações

- O campo de WhatsApp já abre com **+55 Brasil** e máscara `(00) 00000-0000`, com validação de celular brasileiro (DDD + 9 dígitos). No Tally original ele abria com +1 (EUA) e rejeitava números brasileiros.
- O lead parcial **não** dispara o evento padrão `Lead` do Meta — dispara `LeadParcial` (customizado), para não poluir a otimização dos anúncios. `Lead` só dispara quando o formulário é completado.
- Os 2 envios de teste feitos no Tally durante o mapeamento (nome TESTE, WhatsApp fictício) ficam apenas no Tally — não migraram para este projeto.
