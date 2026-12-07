# Formulário — Maria Ribeiro (Nutricionista)

Formulário de captação de leads com salvamento progressivo e dashboard de recuperação, feito para substituir o Tally. O formulário é público; o dashboard é protegido por senha.

- Formulário: https://forms-nutrimariaribeiro.vercel.app
- Dashboard: https://forms-nutrimariaribeiro.vercel.app/dashboard
- Deploy: Vercel (projeto `forms-nutrimariaribeiro`, Root Directory `nutri-maria-ribeiro-form/nutri-maria-ribeiro-form`)
- Banco: Supabase (`leads`, `form_events`) — tabela e colunas em `supabase/schema.sql`

## O que o formulário faz

- 5 etapas: nome → WhatsApp → objetivos → desafios → investir (Sim/Não).
- **Salvamento progressivo:** a partir do WhatsApp, o lead já é salvo, mesmo que abandone depois — o dashboard mostra em qual etapa cada lead parou.
- **Sim = lead pronto:** vai para o WhatsApp da Nutri (+55 21 99751-4370) pelo botão "Falar com a Nutri" (link direto, não pop-up). **Não:** só agradecimento e aviso de Grupo VIP em breve (o grupo ainda não existe).
- Logo 200px de altura (arquivo original sem alteração) e GIF final (coração + jóia, 350ms por foto).
- Botão "← Voltar ao início" em todas as etapas, com os dados digitados preservados.

## Dashboard (`/dashboard`)

- Senha: variável `DASHBOARD_PASSWORD` na Vercel (a mesma senha vale para o dashboard e para a rota de venda).
- Funil 3D clicável: clicar numa etapa mostra os leads que pararam ali (5 por página, com busca e ordenação).
- Por lead: nome, telefone, respostas, etapa em que parou, botão WhatsApp com mensagem pronta editável (sem emoji) e roteiro de conversa recolhido.
- Exportação CSV e lixeira por lead (modal pede digitar `EXCLUIR` para confirmar).

## Fase 1 — venda no WhatsApp de volta para o Meta (07/12/2026)

Hoje o rastreamento morre no clique em "Falar com a Nutri": não há visibilidade do que vira venda dentro do WhatsApp. A Fase 1 fecha esse buraco **sem ler o WhatsApp** — é a Maria (ou quem atende) quem marca a venda no dashboard, e o site avisa a Meta:

- **No dashboard:** botão "Venda fechada" na linha do lead e no painel dele. Modal com plano (Trimestral R$ 960, Semestral R$ 1.800, Anual R$ 2.160, Avulso com valor livre) e valor editável.
- **Identificação:** a Maria identifica o lead pelo número do WhatsApp, que aparece na conversa. Não há código de lead no link (removido a pedido de Rodrigo em 07/12/2026).
- **O que vai para a Meta:** evento `Purchase` via Conversions API com `action_source: business_messaging` e `messaging_channel: whatsapp`, valor em BRL, telefone e nome em SHA-256, `fbp`/`fbc`/`fbclid` guardados no lead (para atribuir ao anúncio mesmo dias depois). A venda também vira um evento no funil (`step='venda'`).
- **Se a Meta falhar:** a venda continua gravada no dashboard com "Meta pendente" e botão "Reenviar p/ Meta" (mesmo `event_id`, sem duplicar).
- **Rota:** `POST /api/leads/sale` — exige a senha do dashboard no header `x-dashboard-password`; devolve 409 se a venda já estiver marcada.
- **Migration:** `supabase/migration-fase1-vendas.sql` (idempotente — pode rodar de novo sem duplicar nada).
- **O evento principal da campanha continua sendo o Lead.** O Purchase só alimenta o aprendizado da Meta sobre quem fecha — não vira otimização agora.

## Tagueamento Meta

- Pixel (dataset `1011928334024884`) + Conversions API, com o mesmo `event_id` nos dois lados para a Meta deduplicar.
- Vão para a Meta só: `PageView`, `ViewContent`, `Lead` (com `lead_status`: `preparado` no Sim, `nao_preparado` no Não), `Contact` (clique em "Falar com a Nutri") e `Purchase` (Fase 1). `FormStep`, `LeadParcial`, `LeadQualificado` e `WhatsAppClick` ficam só no Supabase/dashboard — o funil não perde nada.
- Telefone e nome vão em SHA-256; `fbp`/`fbc`/`fbclid` acompanham os eventos.
- Eventos automáticos da Meta desligados no Gerenciador de Eventos (o interruptor geral "Eventos automáticos") — eles disparavam Leads duplicados nos cliques de avançar.
- Diagnóstico: `GET /api/meta` (diz se a CAPI está configurada e qual o pixel).
- Variáveis de ambiente na Vercel: `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` (Secret), `DASHBOARD_PASSWORD`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Secret).

## Desenvolvimento

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
```
