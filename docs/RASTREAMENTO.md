# Rastreamento de origem das vendas (sem pixel)

O VertiCam registra por conta própria de onde vem cada visita e cada venda. O pixel da Meta
continua funcionando à parte (só para quem aceita cookies), mas **os números do painel não
dependem dele**.

Painel: **https://verticam.vercel.app/admin** (entre no app com a conta do dono antes).

## Links para usar

### Orgânico (bio)

| Onde | Link |
|---|---|
| Bio do TikTok | `https://verticam.vercel.app/tt` |
| Bio do Instagram | `https://verticam.vercel.app/ig` |
| Links do canal do YouTube | `https://verticam.vercel.app/yt` |

Cada link curto redireciona para o site com `utm_source=<rede>&utm_medium=organic&utm_campaign=bio&ab=1`.

### Teste A/B: quiz x landing page

Os links da bio dividem as visitas: metade vai para o quiz (`/`) e metade para a landing page
(`/lp`). O sorteio é guardado no navegador, então a mesma pessoa sempre vê o mesmo funil.
Links fixos, se precisar: `https://verticam.vercel.app/lp` (só landing) e
`https://verticam.vercel.app/` (só quiz). Para anúncios pagos entrarem no teste, use como
destino `https://verticam.vercel.app/?ab=1`.

O painel mostra o comparativo "Quiz x Landing page" e filtra tudo por funil.
A landing está em português, italiano e inglês (`src/locales/landingTranslations.ts`).
Depoimentos reais entram em `TESTIMONIALS` nesse arquivo; vazio = seção escondida.

Visitas sem link marcado também são reconhecidas quando possível: navegador interno do
TikTok/Instagram/Facebook, ou site de origem (instagram.com, youtube.com, google…).

### Pago: campo "Parâmetros de URL" do anúncio

**Meta Ads** (Facebook e Instagram) — cole em todo anúncio, no nível do anúncio:

```
utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&utm_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}&placement={{site_source_name}}
```

**TikTok Ads**:

```
utm_source=tiktok&utm_medium=paid&utm_campaign=__CAMPAIGN_NAME__&utm_term=__AID_NAME__&utm_content=__CID_NAME__&utm_id=__CAMPAIGN_ID__&adset_id=__AID__&ad_id=__CID__
```

URL de destino do anúncio: `https://verticam.vercel.app/` (sem o link curto).
Dê nomes claros às campanhas, conjuntos e anúncios: é o que aparece no painel.

## Como funciona

1. **Chegada** (`src/services/attribution.ts`): o app lê as UTMs da URL e guarda no navegador a
   primeira origem (180 dias) e a última (30 dias). Entrar direto depois não apaga a origem.
   Um id anônimo identifica o navegador; nada de nome, e-mail ou IP.
2. **Funil** (`/api/e` → tabela `funnel_events`): visita, início do quiz, oferta vista e
   checkout aberto. No máximo um registro por etapa, por visitante, por dia. Só o site oficial
   registra (prévias e localhost não).
3. **Compra** (`/api/create-checkout-session`): a origem vai na metadata do checkout e da
   assinatura da Stripe (chaves `vc_*`). O webhook grava em `sale_attributions`.
4. **Dinheiro** (webhook `invoice.paid` → `revenue_events`): primeira cobrança, renovações e,
   pela rotina diária, reembolsos. Valores em BRL como caíram na Stripe (bruto, taxa, líquido).
   A rotina diária (`/api/cron?job=reconcile`) confere os últimos 4 dias caso algum webhook falhe.
5. **Painel** (`/admin` → `/api/admin-metrics` → função `admin_metrics` no Supabase): só o id do
   dono (`ADMIN_USER_IDS` na Vercel para liberar outros).

Renovações e reembolsos herdam a origem da venda original.

## Limitações

- TikTok e Instagram não aceitam link por vídeo: o orgânico aparece por rede, não por vídeo.
- Quem clica num celular e compra em outro aparelho (ou limpa o navegador) aparece como "Direto".
- Assinaturas reativadas pela tela "Assinatura inativa" herdam a origem da primeira compra do cliente.
- Gasto com anúncios (custo por venda, ROAS) ainda não entra: próximo passo quando o tráfego pago começar.
