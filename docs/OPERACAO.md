# VertiCam — operação do servidor

## Rotinas automáticas (Vercel Cron)

| Rotina | Quando | O que faz |
|---|---|---|
| `/api/cron?job=reconcile` | todo dia ~06h (Brasília) | Confere cada perfil com a Stripe e corrige o acesso se algum webhook se perdeu. Registra entregas de webhook que falharam nas últimas 24 h e perfis com acesso sem cliente Stripe (fora da cortesia). |
| `/api/cron?job=backup` | domingo ~06h | Exporta as tabelas do app e a lista de usuários para o bucket privado `backups` do Supabase (`verticam-AAAA-MM-DD.json.gz`). Mantém as 8 mais recentes. |

Protegidas pela variável `CRON_SECRET` (Vercel). Para rodar na mão:
`curl -H "Authorization: Bearer $CRON_SECRET" "https://verticam.vercel.app/api/cron?job=backup"`

Problemas aparecem em **Vercel → projeto → Logs** filtrando por `cron:`.

### Restaurar um backup
1. Supabase → Storage → `backups` → baixar o arquivo.
2. `gunzip verticam-AAAA-MM-DD.json.gz` → JSON com `tables.<tabela>` (linhas) e `auth_users`.
3. Reinserir só o que foi perdido (ex.: as linhas de um usuário) pelo SQL Editor ou pela API com a service key.
   As contas de login (senhas) não são exportadas: quem for restaurado entra por "esqueci a senha".

> Limite: o backup fica no próprio projeto Supabase. Protege contra apagar dados por engano ou uma
> migração ruim, não contra perder o projeto inteiro. No plano Pro o Supabase faz backups diários próprios.

## Exclusão de conta
Perfil → "Excluir conta" (também na tela de assinatura inativa) → `/api/delete-account`:
cancela a assinatura na hora (sem reembolso), apaga o cliente Stripe (cartão salvo), as imagens de
treino da IA e o usuário (o banco apaga perfil, avaliações e treinos em cascata). Faturas já emitidas
ficam na Stripe, como a lei fiscal exige.

## Ambiente de teste (cartões de teste da Stripe)
As prévias da Vercel (qualquer branch que não seja `main`) podem usar a Stripe em modo de teste:

1. Stripe → ative "Modo de teste" → Desenvolvedores → Chaves de API: copie `pk_test_...` e `sk_test_...`.
2. Vercel → Settings → Environment Variables:
   - `STRIPE_SECRET_KEY` = `sk_test_...` e `STRIPE_PUBLISHABLE_KEY` = `pk_test_...` **só em Preview**.
   - Em `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, marque também **Preview**.
3. Teste numa prévia com o cartão `4242 4242 4242 4242` (qualquer data futura e CVC).
   Use uma **conta de teste separada**: a prévia grava no mesmo banco de produção.
   Os preços de teste são criados sozinhos na primeira compra.

## E-mail próprio (recuperação de senha e link de acesso)
O envio padrão do Supabase no plano grátis manda poucos e-mails por hora.
1. Crie conta no Resend (ou similar), verifique um domínio e gere uma API key.
2. Supabase → Authentication → SMTP Settings → host `smtp.resend.com`, porta `465`,
   usuário `resend`, senha = API key, remetente `no-reply@seudominio`.
3. Supabase → Authentication → URL Configuration: `https://verticam.vercel.app` em Site URL e Redirect URLs.

## Alertas
- **Stripe:** Configurações → Comunicações → ative e-mails de "Webhook com falha".
- **Vercel:** Account Settings → Notifications → ative "Deployment failures" e alertas de erro.
- Além disso, a conciliação diária corrige sozinha acessos que um webhook perdido deixaria errados.
