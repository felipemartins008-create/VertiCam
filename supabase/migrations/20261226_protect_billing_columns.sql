-- Segurança (26/12/2026): o usuário logado não pode mexer nas colunas de assinatura do
-- próprio perfil. Só o servidor (service_role: webhook da Stripe, sync, cron) grava esses
-- campos. Sem isto, qualquer conta grátis podia se dar PRO editando is_subscribed pela API,
-- ou apontar stripe_customer_id para o cliente Stripe de outra pessoa.
--
-- Em vez de dar erro (o app nunca grava esses campos), a regra mantém os valores antigos
-- num UPDATE e zera os campos num INSERT feito pelo próprio usuário.

CREATE OR REPLACE FUNCTION public.protect_profile_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.is_subscribed := false;
    NEW.subscription_status := NULL;
    NEW.subscription_plan := NULL;
    NEW.subscription_currency := NULL;
    NEW.subscription_current_period_end := NULL;
    NEW.stripe_customer_id := NULL;
    NEW.stripe_subscription_id := NULL;
  ELSE
    NEW.is_subscribed := OLD.is_subscribed;
    NEW.subscription_status := OLD.subscription_status;
    NEW.subscription_plan := OLD.subscription_plan;
    NEW.subscription_currency := OLD.subscription_currency;
    NEW.subscription_current_period_end := OLD.subscription_current_period_end;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.stripe_subscription_id := OLD.stripe_subscription_id;
    NEW.user_id := OLD.user_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_billing_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_profile_billing_columns ON public.profiles;
CREATE TRIGGER protect_profile_billing_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_billing_columns();
