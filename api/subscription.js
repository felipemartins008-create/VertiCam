// /api/subscription — gestão da assinatura do usuário logado (exige token do Supabase).
//
// GET  (ou POST { action: 'status' })      → estado completo: acesso, plano, troca agendada,
//                                              próxima cobrança, cartão salvo e preços na moeda dele.
// POST { action: 'resubscribe', planId }     → assina de novo com o cartão salvo (um clique).
//                                              Se ainda está no período pago e cancelou, só desfaz
//                                              o cancelamento (não cobra de novo).
//                                              Se o banco pedir confirmação (3D Secure) ou não houver
//                                              cartão, responde { needsCheckout: true } e o app abre
//                                              o checkout com o cartão salvo já listado.
// POST { action: 'change_plan', planId }     → troca de plano que vale NA PRÓXIMA RENOVAÇÃO
//                                              (subscription schedule). Escolher o plano atual de
//                                              novo cancela a troca agendada.
// POST { action: 'update_card' }             → URL do portal da Stripe direto na troca de cartão.
// POST { action: 'apply_retention_discount', reason, note }
//                                            → aplica cupom de 10% OFF na próxima renovação (uso único).
// POST { action: 'request_refund' }           → garantia: reembolsa o 1º pagamento (7 dias; 14 em euro),
//                                              uma vez por cliente, e encerra a assinatura na hora.
// POST { action: 'cancel_subscription', reason, note }
//                                            → cancela renovação ao fim do período pago registrando motivo.
const {
  COMP_ACCESS_EMAILS,
  ACTIVE_STATUSES,
  CURRENCY_PRICING,
  PLANS,
  stripe,
  isServerConfigured,
  getUserFromRequest,
  getProfileByUserId,
  isPlanId,
  normalizeCurrency,
  getPriceId,
  planFromPrice,
  planFromSubscription,
  getCustomerCard,
  subscriptionToState,
  findSubscriptionByEmail,
  customerLinkedToOtherUser,
  writeProfileSubscription,
  periodEndIso,
} = require('./_lib/billing');

const DEFAULT_SITE_URL = 'https://verticam.vercel.app';

function safeReturnUrl(req) {
  const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
  if (site) return `${site}/`;
  const origin = String(req.headers.origin || '');
  // Só aceita o domínio do VertiCam, as prévias deste projeto na Vercel ou localhost
  if (
    /^https:\/\/verticam\.vercel\.app$/i.test(origin) ||
    /^https:\/\/verticam-[a-z0-9-]+-felipemartinsequipe\.vercel\.app$/i.test(origin) ||
    /^https:\/\/([a-z0-9-]+\.)?verticam\.app$/i.test(origin) ||
    /^http:\/\/localhost(:\d+)?$/.test(origin)
  ) {
    return `${origin}/`;
  }
  return `${DEFAULT_SITE_URL}/`;
}

function stripeError(r) {
  const e = (r && r.data && r.data.error) || {};
  return { code: e.decline_code || e.code || 'stripe_error', message: e.message || 'Stripe error' };
}

async function listSubscriptions(customerId) {
  const r = await stripe(`/v1/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=20`);
  if (r.status !== 200) throw new Error('stripe_subscriptions_lookup_failed');
  return (r.data && r.data.data) || [];
}

/** Assinatura que hoje dá acesso (a mais nova entre active/trialing/past_due). */
function pickCurrent(subs) {
  return subs
    .filter((s) => ACTIVE_STATUSES.has(s.status))
    .sort((a, b) => (b.created || 0) - (a.created || 0))[0] || null;
}

async function getScheduledChange(sub) {
  const schedId = typeof sub.schedule === 'string' ? sub.schedule : sub.schedule && sub.schedule.id;
  if (!schedId) return null;
  const r = await stripe(`/v1/subscription_schedules/${encodeURIComponent(schedId)}?expand[]=phases.items.price`);
  if (r.status !== 200 || !r.data) return null;
  const now = Math.floor(Date.now() / 1000);
  const next = (r.data.phases || []).find((p) => (p.start_date || 0) > now);
  if (!next || !next.items || !next.items[0]) return null;
  const price = next.items[0].price;
  const plan = planFromPrice(typeof price === 'object' ? price : null);
  return plan ? { plan, at: new Date(next.start_date * 1000).toISOString(), scheduleId: schedId } : null;
}

async function resolveCustomer(profile) {
  if (!profile || !profile.stripe_customer_id) return null;
  const c = await stripe(`/v1/customers/${encodeURIComponent(profile.stripe_customer_id)}`);
  if (c.status !== 200 || !c.data || c.data.deleted) return null;
  return c.data;
}

function pricesFor(currency) {
  const cur = normalizeCurrency(currency);
  return { currency: cur, amounts: { ...CURRENCY_PRICING[cur] } };
}

// ── Garantia: reembolso pelo app ───────────────────────────────────────────────
// 7 dias a partir do 1º pagamento (14 dias para quem paga em euro — direito de arrependimento da UE).
// Só na 1ª assinatura do cliente e uma única vez (metadata guarantee_refund_used no cliente Stripe).
const GUARANTEE_DAYS_DEFAULT = 7;
const GUARANTEE_DAYS_BY_CURRENCY = { eur: 14 };

async function guaranteeInfo(customer, subs, current) {
  if (!customer || !current) return null;
  if (customer.metadata && customer.metadata.guarantee_refund_used === '1') return null;
  const older = subs.filter((s) => s.id !== current.id && (s.created || 0) < (current.created || 0));
  if (older.length) return null;

  const invs = await stripe(`/v1/invoices?subscription=${encodeURIComponent(current.id)}&status=paid&limit=100`);
  const list = (invs.status === 200 && invs.data && invs.data.data) || [];
  const first =
    list.find((i) => i.billing_reason === 'subscription_create') ||
    list.slice().sort((a, b) => (a.created || 0) - (b.created || 0))[0];
  if (!first || !(first.amount_paid > 0)) return null;

  const paidAt = (first.status_transitions && first.status_transitions.paid_at) || first.created;
  const currency = String(first.currency || current.currency || '').toLowerCase();
  const days = GUARANTEE_DAYS_BY_CURRENCY[currency] || GUARANTEE_DAYS_DEFAULT;
  const deadline = paidAt + days * 86400;
  if (Math.floor(Date.now() / 1000) > deadline) return null;

  const ip = await stripe(`/v1/invoice_payments?invoice=${encodeURIComponent(first.id)}&limit=5`);
  const pay = ((ip.status === 200 && ip.data && ip.data.data) || []).find(
    (x) => x.status === 'paid' && x.payment && typeof x.payment.payment_intent === 'string'
  );
  if (!pay) return null;
  const paymentIntent = pay.payment.payment_intent;
  const pi = await stripe(`/v1/payment_intents/${encodeURIComponent(paymentIntent)}?expand[]=latest_charge`);
  const charge = pi.status === 200 && pi.data && pi.data.latest_charge && typeof pi.data.latest_charge === 'object' ? pi.data.latest_charge : null;
  if (charge && (charge.amount_refunded > 0 || charge.refunded)) return null;

  return {
    deadline: new Date(deadline * 1000).toISOString(),
    amount: first.amount_paid,
    currency,
    paymentIntent,
    days,
  };
}

async function buildStatus(user, profile) {
  if (user.email && COMP_ACCESS_EMAILS.has(user.email) && user.emailConfirmed) {
    return { access: 'comp', status: 'active', plan: 'comp', card: null, hasCustomer: false, ...pricesFor(profile && profile.subscription_currency) };
  }
  const customer = await resolveCustomer(profile);
  if (!customer && !(profile && profile.is_subscribed) && user.email) {
    // Pagou antes de criar a conta e perdeu o vínculo da sessão (outro aparelho, aba fechada)?
    const found = await findSubscriptionByEmail(user.email);
    if (found && found.isSubscribed && found.customerId && !(await customerLinkedToOtherUser(found.customerId, user.id))) {
      if (user.emailProven) {
        await writeProfileSubscription(user, found);
        return buildStatus(user, await getProfileByUserId(user.id));
      }
      // Existe compra paga com este e-mail, mas a sessão não provou o e-mail: o app manda
      // um link de acesso para o e-mail e, ao entrar por ele, a assinatura é ligada.
      return { access: 'none', status: 'inactive', plan: null, card: null, hasCustomer: false, emailProofRequired: true, ...pricesFor(found.currency) };
    }
  }
  if (!customer) {
    return {
      access: profile && profile.is_subscribed ? 'active' : 'none',
      status: (profile && profile.subscription_status) || 'inactive',
      plan: (profile && profile.subscription_plan) || null,
      card: null,
      hasCustomer: false,
      ...pricesFor(profile && profile.subscription_currency),
    };
  }
  const subs = await listSubscriptions(customer.id);
  const current = pickCurrent(subs);
  const last = current || subs.sort((a, b) => (b.created || 0) - (a.created || 0))[0] || null;
  const card = await getCustomerCard(customer.id);
  const currency = (current && current.currency) || customer.currency || (last && last.currency) || (profile && profile.subscription_currency);

  // Mantém o perfil (que libera o acesso no banco) igual à Stripe
  const state = last ? subscriptionToState(last, customer.id) : { isSubscribed: false, status: 'inactive', customerId: customer.id };
  if (current) Object.assign(state, subscriptionToState(current, customer.id));
  await writeProfileSubscription(user, state);

  if (!current) {
    return {
      access: 'inactive',
      status: last ? last.status : 'inactive',
      plan: last ? planFromSubscription(last) : null,
      endedAt: last && last.ended_at ? new Date(last.ended_at * 1000).toISOString() : null,
      card,
      hasCustomer: true,
      ...pricesFor(currency),
    };
  }
  const canceling = Boolean(current.cancel_at_period_end || current.cancel_at);
  const scheduled = canceling ? null : await getScheduledChange(current);
  let guarantee = null;
  try {
    guarantee = await guaranteeInfo(customer, subs, current);
  } catch (err) {
    console.error('[subscription] guarantee check failed:', err && err.message);
  }
  return {
    refundEligible: Boolean(guarantee),
    refundDeadline: guarantee ? guarantee.deadline : null,
    refundAmount: guarantee ? guarantee.amount : null,
    refundCurrency: guarantee ? guarantee.currency : null,
    access: canceling ? 'canceling' : 'active',
    status: current.status,
    plan: planFromSubscription(current),
    currentPeriodEnd: periodEndIso(current),
    cancelAt: current.cancel_at ? new Date(current.cancel_at * 1000).toISOString() : canceling ? periodEndIso(current) : null,
    scheduledPlan: scheduled ? scheduled.plan : null,
    scheduledAt: scheduled ? scheduled.at : null,
    retentionDiscountUsed: Boolean(current.metadata && current.metadata.retention_discount_used === '1'),
    card,
    hasCustomer: true,
    ...pricesFor(currency),
  };
}

/** Agenda a troca para o fim do período atual (ou cancela a troca se planId = plano atual). */
async function schedulePlanChange(sub, planId, userId) {
  const currentPlan = planFromSubscription(sub);
  let schedId = typeof sub.schedule === 'string' ? sub.schedule : sub.schedule && sub.schedule.id;

  if (planId === currentPlan) {
    if (schedId) {
      const rel = await stripe(`/v1/subscription_schedules/${encodeURIComponent(schedId)}/release`, { method: 'POST', form: {} });
      if (rel.status >= 400) return { ok: false, ...stripeError(rel) };
    }
    return { ok: true, scheduledPlan: null };
  }

  if (!schedId) {
    const created = await stripe('/v1/subscription_schedules', { method: 'POST', form: { from_subscription: sub.id } });
    if (created.status >= 400 || !created.data) return { ok: false, ...stripeError(created) };
    schedId = created.data.id;
  }
  const sched = await stripe(`/v1/subscription_schedules/${encodeURIComponent(schedId)}`);
  if (sched.status !== 200 || !sched.data) return { ok: false, ...stripeError(sched) };
  const cp = sched.data.current_phase || {};
  const phase0 = (sched.data.phases || []).find((p) => p.start_date === cp.start_date) || (sched.data.phases || [])[0];
  if (!phase0 || !phase0.items || !phase0.items[0]) return { ok: false, code: 'schedule_without_phase', message: 'schedule_without_phase' };
  const currentPrice = typeof phase0.items[0].price === 'string' ? phase0.items[0].price : phase0.items[0].price.id;
  const newPrice = await getPriceId(planId, sub.currency);

  const form = {
      end_behavior: 'release',
      phases: [
        {
          items: [{ price: currentPrice, quantity: 1 }],
          start_date: phase0.start_date,
          end_date: phase0.end_date,
          proration_behavior: 'none',
          metadata: phase0.metadata && Object.keys(phase0.metadata).length ? phase0.metadata : undefined,
        },
        {
          items: [{ price: newPrice, quantity: 1 }],
          duration: { interval: 'month', interval_count: PLANS[planId].intervalCount },
          proration_behavior: 'none',
          metadata: { plan_id: planId, user_id: userId },
        },
      ],
  };
  const path = `/v1/subscription_schedules/${encodeURIComponent(schedId)}`;
  let upd = await stripe(path, { method: 'POST', form });
  if (upd.status === 400 && /duration/.test(String((upd.data && upd.data.error && upd.data.error.param) || ''))) {
    // Versão de API sem "duration": usa iterations (1 ciclo do plano novo e depois release)
    delete form.phases[1].duration;
    form.phases[1].iterations = 1;
    upd = await stripe(path, { method: 'POST', form });
  }
  if (upd.status >= 400) return { ok: false, ...stripeError(upd) };
  return { ok: true, scheduledPlan: planId, scheduledAt: new Date(phase0.end_date * 1000).toISOString() };
}

const RETENTION_COUPON_ID = 'verticam_retention_10';

async function ensureRetentionCoupon() {
  const existing = await stripe(`/v1/coupons/${encodeURIComponent(RETENTION_COUPON_ID)}`);
  if (existing.status === 200 && existing.data && existing.data.valid) return existing.data.id;
  const created = await stripe('/v1/coupons', {
    method: 'POST',
    form: {
      id: RETENTION_COUPON_ID,
      percent_off: 10,
      duration: 'once',
      name: 'VertiCam Retention 10% OFF',
    },
  });
  if (created.status === 200 && created.data && created.data.id) return created.data.id;
  if (created.status === 400 && /already exists/i.test(String((created.data && created.data.error && created.data.error.message) || ''))) {
    return RETENTION_COUPON_ID;
  }
  throw new Error(stripeError(created).message || 'coupon_creation_failed');
}

const REASON_TO_STRIPE_FEEDBACK = {
  too_expensive: 'too_expensive',
  no_time: 'unused',
  no_results: 'missing_features',
  injury: 'unused',
  other: 'other',
};

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!isServerConfigured()) return res.status(500).json({ error: 'Server billing env not configured' });

  try {
    const user = await getUserFromRequest(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    const body = req.method === 'POST' ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}) : {};
    const action = req.method === 'GET' ? 'status' : String(body.action || 'status');
    const profile = await getProfileByUserId(user.id);

    if (action === 'status') {
      return res.status(200).json(await buildStatus(user, profile));
    }

    if (action === 'update_card') {
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(404).json({ error: 'no_customer' });
      const portal = await stripe('/v1/billing_portal/sessions', {
        method: 'POST',
        form: {
          customer: customer.id,
          return_url: safeReturnUrl(req),
          flow_data: { type: 'payment_method_update' },
        },
      });
      if (portal.status >= 400 || !portal.data || !portal.data.url) return res.status(502).json({ error: stripeError(portal).message });
      return res.status(200).json({ url: portal.data.url });
    }

    const planId = isPlanId(body.planId) ? body.planId : null;

    if (action === 'change_plan') {
      if (!planId) return res.status(400).json({ error: 'invalid_plan' });
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(409).json({ error: 'not_active' });
      const current = pickCurrent(await listSubscriptions(customer.id));
      if (!current) return res.status(409).json({ error: 'not_active' });
      if (current.cancel_at_period_end || current.cancel_at) return res.status(409).json({ error: 'canceling' });
      const result = await schedulePlanChange(current, planId, user.id);
      if (!result.ok) return res.status(502).json({ error: result.code, message: result.message });
      return res.status(200).json(await buildStatus(user, profile));
    }

    if (action === 'resubscribe') {
      if (user.email && COMP_ACCESS_EMAILS.has(user.email) && user.emailConfirmed) {
        return res.status(200).json(await buildStatus(user, profile));
      }
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(200).json({ needsCheckout: true, reason: 'no_customer' });
      const subs = await listSubscriptions(customer.id);
      const current = pickCurrent(subs);

      // Ainda dentro do período pago: só desfaz o cancelamento (sem nova cobrança)
      if (current) {
        if (current.cancel_at_period_end || current.cancel_at) {
          const form = current.cancel_at && !current.cancel_at_period_end ? { cancel_at: '' } : { cancel_at_period_end: 'false' };
          const r = await stripe(`/v1/subscriptions/${encodeURIComponent(current.id)}`, { method: 'POST', form });
          if (r.status >= 400) return res.status(502).json({ error: stripeError(r).code });
          if (planId && planId !== planFromSubscription(r.data)) await schedulePlanChange(r.data, planId, user.id);
        }
        return res.status(200).json(await buildStatus(user, await getProfileByUserId(user.id)));
      }

      const card = await getCustomerCard(customer.id);
      if (!card) return res.status(200).json({ needsCheckout: true, reason: 'no_card' });

      const last = subs.sort((a, b) => (b.created || 0) - (a.created || 0))[0];
      const chosen = planId || (last && planFromSubscription(last)) || '1_month';
      const currency = customer.currency || (last && last.currency) || (profile && profile.subscription_currency);
      const priceId = await getPriceId(chosen, currency);
      const bucket = Math.floor(Date.now() / 120000); // evita cobrança dupla em clique duplo (janela de 2 min)

      const created = await stripe('/v1/subscriptions', {
        method: 'POST',
        form: {
          customer: customer.id,
          items: [{ price: priceId, quantity: 1 }],
          default_payment_method: card.id,
          off_session: 'true',
          payment_behavior: 'error_if_incomplete',
          metadata: { user_id: user.id, plan_id: chosen, source: 'resubscribe' },
        },
        idempotencyKey: `verticam-resub-${user.id}-${chosen}-${bucket}`,
      });
      if (created.status >= 400 || !created.data || !ACTIVE_STATUSES.has(created.data.status)) {
        const err = stripeError(created);
        // Banco pediu confirmação / cartão recusado → checkout com o cartão salvo listado
        return res.status(200).json({ needsCheckout: true, reason: err.code, planId: chosen });
      }
      await writeProfileSubscription(user, subscriptionToState(created.data, customer.id));
      return res.status(200).json(await buildStatus(user, await getProfileByUserId(user.id)));
    }

    if (action === 'apply_retention_discount') {
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(409).json({ error: 'not_active' });
      const current = pickCurrent(await listSubscriptions(customer.id));
      if (!current) return res.status(409).json({ error: 'not_active' });
      if (current.cancel_at_period_end || current.cancel_at) return res.status(409).json({ error: 'canceling' });
      if (current.metadata && current.metadata.retention_discount_used === '1') {
        return res.status(409).json({ error: 'already_used' });
      }
      const couponId = await ensureRetentionCoupon();
      const reason = String(body.reason || '').trim().slice(0, 80);
      const note = String(body.note || '').trim().slice(0, 300);
      const meta = {
        retention_discount_used: '1',
        ...(reason ? { retention_reason: reason } : {}),
        ...(note ? { retention_note: note } : {}),
      };
      let upd = await stripe(`/v1/subscriptions/${encodeURIComponent(current.id)}`, {
        method: 'POST',
        form: {
          discounts: [{ coupon: couponId }],
          metadata: meta,
        },
      });
      if (upd.status === 400 && /discounts/i.test(String((upd.data && upd.data.error && upd.data.error.param) || ''))) {
        upd = await stripe(`/v1/subscriptions/${encodeURIComponent(current.id)}`, {
          method: 'POST',
          form: { coupon: couponId, metadata: meta },
        });
      }
      if (upd.status >= 400) return res.status(502).json({ error: stripeError(upd).code, message: stripeError(upd).message });
      const nextStatus = await buildStatus(user, await getProfileByUserId(user.id));
      return res.status(200).json({ ...nextStatus, discountApplied: true });
    }

    if (action === 'cancel_subscription') {
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(409).json({ error: 'not_active' });
      const current = pickCurrent(await listSubscriptions(customer.id));
      if (!current) return res.status(409).json({ error: 'not_active' });
      const schedId = typeof current.schedule === 'string' ? current.schedule : current.schedule && current.schedule.id;
      if (schedId) {
        await stripe(`/v1/subscription_schedules/${encodeURIComponent(schedId)}/release`, { method: 'POST', form: {} });
      }
      const reason = String(body.reason || 'other').trim().slice(0, 80);
      const note = String(body.note || '').trim().slice(0, 300);
      const feedback = REASON_TO_STRIPE_FEEDBACK[reason] || 'other';
      const comment = [reason, note].filter(Boolean).join(' — ').slice(0, 300);
      const upd = await stripe(`/v1/subscriptions/${encodeURIComponent(current.id)}`, {
        method: 'POST',
        form: {
          cancel_at_period_end: 'true',
          cancellation_details: { feedback, ...(comment ? { comment } : {}) },
          metadata: {
            cancel_reason: reason,
            ...(note ? { cancel_note: note } : {}),
          },
        },
      });
      if (upd.status >= 400) return res.status(502).json({ error: stripeError(upd).code, message: stripeError(upd).message });
      return res.status(200).json(await buildStatus(user, await getProfileByUserId(user.id)));
    }

    if (action === 'request_refund') {
      const customer = await resolveCustomer(profile);
      if (!customer) return res.status(409).json({ error: 'not_active' });
      const subs = await listSubscriptions(customer.id);
      const current = pickCurrent(subs);
      const info = await guaranteeInfo(customer, subs, current);
      if (!info) return res.status(409).json({ error: 'not_eligible' });

      const refund = await stripe('/v1/refunds', {
        method: 'POST',
        form: {
          payment_intent: info.paymentIntent,
          reason: 'requested_by_customer',
          metadata: { guarantee: '1', user_id: user.id, subscription: current.id },
        },
        idempotencyKey: `guarantee-refund-${info.paymentIntent}`,
      });
      if (refund.status >= 400) {
        console.error('[subscription] guarantee refund failed:', stripeError(refund));
        return res.status(502).json({ error: stripeError(refund).code, message: stripeError(refund).message });
      }
      // Marca a garantia como usada (uma vez por cliente) e encerra a assinatura na hora
      await stripe(`/v1/customers/${encodeURIComponent(customer.id)}`, {
        method: 'POST',
        form: { metadata: { guarantee_refund_used: '1' } },
      });
      const del = await stripe(`/v1/subscriptions/${encodeURIComponent(current.id)}`, {
        method: 'DELETE',
        form: { invoice_now: 'false', prorate: 'false' },
      });
      if (del.status >= 400 && !/canceled/i.test(String(stripeError(del).message))) {
        console.error('[subscription] cancel after refund failed:', stripeError(del));
      }
      const nextStatus = await buildStatus(user, await getProfileByUserId(user.id));
      return res.status(200).json({ ...nextStatus, refunded: true, refundedAmount: info.amount, refundedCurrency: info.currency });
    }

    return res.status(400).json({ error: 'unknown_action' });
  } catch (err) {
    console.error('[subscription] error:', err);
    return res.status(502).json({ error: 'subscription_request_failed' });
  }
};
