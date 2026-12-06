// POST /api/sync-subscription
// Fonte única da verdade sobre a assinatura do usuário logado.
//  - Exige o access token do Supabase (Authorization: Bearer <token>).
//  - Com { sessionId }: valida no Stripe que o checkout foi pago e vincula ao usuário
//    (funciona mesmo se ele pagou com outro e-mail).
//  - Sem sessionId: procura no Stripe assinaturas do e-mail do login (só se o e-mail
//    estiver confirmado, para ninguém "herdar" a assinatura de outra pessoa).
//  - Grava o resultado em public.profiles com a service key (o app não consegue mais).
const {
  COMP_ACCESS_EMAILS,
  stripe,
  isServerConfigured,
  getUserFromRequest,
  getProfileByUserId,
  customerLinkedToOtherUser,
  subscriptionToState,
  findSubscriptionByEmail,
  writeProfileSubscription,
  promoteDefaultPaymentMethod,
} = require('./_lib/billing');

function stateFromProfile(profile) {
  return {
    isSubscribed: Boolean(profile && profile.is_subscribed),
    status: (profile && profile.subscription_status) || 'inactive',
    plan: (profile && profile.subscription_plan) || null,
    currentPeriodEnd: (profile && profile.subscription_current_period_end) || null,
  };
}

function respond(res, status, state, source) {
  return res.status(status).json({
    isSubscribed: Boolean(state.isSubscribed),
    status: state.status || 'inactive',
    plan: state.plan || null,
    currentPeriodEnd: state.currentPeriodEnd || null,
    source,
  });
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!isServerConfigured()) return res.status(500).json({ error: 'Server billing env not configured' });

  try {
    const user = await getUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';

    // 0. Acesso cortesia
    if (user.email && COMP_ACCESS_EMAILS.has(user.email) && user.emailConfirmed) {
      const state = { isSubscribed: true, status: 'active', plan: 'comp' };
      await writeProfileSubscription(user, state);
      return respond(res, 200, state, 'comp');
    }

    // 1. Retorno do checkout com session_id: prova de pagamento
    if (sessionId && /^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
      const s = await stripe(`/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`);
      const session = s.data || {};
      const paid =
        s.status === 200 &&
        session.status === 'complete' &&
        (session.payment_status === 'paid' || session.payment_status === 'no_payment_required');
      if (paid && session.client_reference_id && session.client_reference_id !== user.id) {
        return res.status(409).json({ error: 'checkout_belongs_to_another_account' });
      }
      if (paid) {
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer && session.customer.id;
        if (customerId && (await customerLinkedToOtherUser(customerId, user.id))) {
          return res.status(409).json({ error: 'checkout_already_linked_to_another_account' });
        }
        const sub = session.subscription && typeof session.subscription === 'object' ? session.subscription : null;
        const state = sub
          ? subscriptionToState(sub, customerId)
          : { isSubscribed: true, status: 'active', customerId, subscriptionId: session.subscription || null };
        if (!state.plan && session.metadata && session.metadata.plan_id) state.plan = session.metadata.plan_id;
        await writeProfileSubscription(user, state);
        await promoteDefaultPaymentMethod(customerId, state.subscriptionId);
        return respond(res, 200, state, 'checkout_session');
      }
      // session inválida/não paga → segue para a verificação normal
    }

    const profile = await getProfileByUserId(user.id);

    // 2. Já vinculado a um cliente Stripe → consulta as assinaturas dele
    if (profile && profile.stripe_customer_id) {
      const subs = await stripe(
        `/v1/subscriptions?customer=${encodeURIComponent(profile.stripe_customer_id)}&status=all&limit=10`
      );
      if (subs.status === 200) {
        const list = (subs.data && subs.data.data) || [];
        const best =
          list.find((x) => x.status === 'active') ||
          list.find((x) => x.status === 'trialing') ||
          list.sort((a, b) => (b.created || 0) - (a.created || 0))[0];
        const state = best
          ? subscriptionToState(best, profile.stripe_customer_id)
          : { isSubscribed: false, status: 'inactive', customerId: profile.stripe_customer_id };
        await writeProfileSubscription(user, state);
        return respond(res, 200, state, 'stripe_customer');
      }
      return respond(res, 200, stateFromProfile(profile), 'profile_cache');
    }

    // 3. Busca pelo e-mail do login. Só liga a compra à conta se a pessoa provou que é dona
    //    do e-mail (entrou por link/código enviado ao e-mail). O Supabase confirma e-mail
    //    sozinho no cadastro, então sem essa prova qualquer um poderia criar conta com o
    //    e-mail de quem pagou e ficar com a assinatura.
    if (user.email) {
      const found = await findSubscriptionByEmail(user.email);
      if (found && found.customerId && (await customerLinkedToOtherUser(found.customerId, user.id))) {
        return respond(res, 200, { isSubscribed: false, status: 'inactive' }, 'linked_elsewhere');
      }
      if (found && found.isSubscribed && !user.emailProven) {
        return respond(res, 200, { isSubscribed: false, status: 'inactive' }, 'email_proof_required');
      }
      if (found && user.emailProven) {
        await writeProfileSubscription(user, found);
        return respond(res, 200, found, 'stripe_email');
      }
    }

    // 4. Nada a ligar: devolve o que o servidor já gravou
    return respond(res, 200, stateFromProfile(profile), 'profile_cache');
  } catch (err) {
    console.error('[sync-subscription] error:', err);
    return res.status(502).json({ error: 'Subscription sync failed' });
  }
};
