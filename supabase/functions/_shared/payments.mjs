const givingTerms = "2026-11-29";
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
class PublicError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}
function services(get, fetcher) {
  const base = get("SUPABASE_URL"),
    secret = get("SUPABASE_SERVICE_ROLE_KEY"),
    stripeKey = get("STRIPE_SECRET_KEY");
  const apiHeaders = {
    apikey: secret,
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
  async function db(table, filters = {}, method = "GET", payload, prefer = "return=representation") {
    const url = new URL(`/rest/v1/${table}`, base);
    for (const [k, v] of Object.entries(filters)) url.searchParams.set(k, v);
    const res = await fetcher(url, {
      method,
      headers: { ...apiHeaders, Prefer: prefer },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      if (detail.code === "23505") throw new PublicError(409, "This request already exists.");
      throw new PublicError(
        503,
        "The donation service could not confirm this operation. Please try again.",
      );
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  async function stripe(path, { method = "GET", form, account, key } = {}) {
    if (!stripeKey) throw new PublicError(503, "The payment processor has not been configured.");
    const headers = { Authorization: `Bearer ${stripeKey}`, "Stripe-Version": "2024-06-20" };
    if (account) headers["Stripe-Account"] = account;
    if (key) headers["Idempotency-Key"] = key;
    if (form) headers["Content-Type"] = "application/x-www-form-urlencoded";
    const res = await fetcher("https://api.stripe.com/v1/" + path, {
      method,
      headers,
      body: form ? new URLSearchParams(form) : undefined,
    });
    if (!res.ok)
      throw new PublicError(
        502,
        "Stripe could not complete the request. No payment has been confirmed here.",
      );
    return res.json();
  }
  async function user(req, required) {
    const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
    if (!bearer || bearer.startsWith("sb_publishable_")) {
      if (required) throw new PublicError(401, "Sign in to connect your payout account.");
      return null;
    }
    const res = await fetcher(new URL("/auth/v1/user", base), {
      headers: { apikey: secret, Authorization: "Bearer " + bearer },
    });
    if (!res.ok) throw new PublicError(401, "Your sign-in has expired. Sign in again.");
    const data = await res.json();
    if (!uuid.test(data.id)) throw new PublicError(401, "Sign in again.");
    return data;
  }
  async function settings() {
    const [row] = await db("prologue_payment_settings", { select: "mode,fee_bps", singleton: "eq.true" });
    if (!row || !["live", "test"].includes(row.mode))
      throw new PublicError(503, "Donations have not opened yet.");
    const live = row.mode === "live";
    if (!(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(stripeKey || ""))
      throw new PublicError(503, "The processor is unavailable in this payment mode.");
    return { ...row, live };
  }
  return { db, stripe, user, settings };
}
function siteUrl(get) {
  const url = new URL(get("PROLOGUE_SITE_URL"));
  if (
    url.protocol !== "https:" &&
    !(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname))
  )
    throw new Error("Invalid canonical site URL");
  url.search = "";
  url.hash = "";
  return url;
}
function createPaymentsHandler(get, fetcher = fetch) {
  const { db, stripe, user, settings } = services(get, fetcher);
  return async (req) => {
    let cors = {};
    try {
      const site = siteUrl(get);
      const origin = req.headers.get("Origin");
      if (origin && origin !== site.origin)
        throw new PublicError(403, "This origin cannot start a payment.");
      cors = {
        "Access-Control-Allow-Origin": site.origin,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
      };
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (req.method !== "POST") throw new PublicError(405, "Use POST.");
      const body = await req.json().catch(() => null);
      if (!body || !["onboard", "checkout", "payout-status"].includes(body.action))
        throw new PublicError(400, "Unknown payment request.");
      const config = await settings();
      const member = await user(req, body.action !== "checkout");
      if (body.action !== "checkout") {
        const candidates = await db("prologue_applications", {
          select: "id",
          owner_id: "eq." + member.id,
          status: "in.(approved,published,paused)",
          limit: "1",
        });
        if (!candidates.length) throw new PublicError(403, "An approved author campaign is required.");
        const filter = { owner_id: "eq." + member.id, live: "eq." + config.live };
        let [connection] = await db("prologue_payout_accounts", { select: "account_id", ...filter });
        if (!connection && body.action === "payout-status")
          return json({ ready: false, mode: config.mode }, 200, cors);
        if (!connection) {
          const created = await stripe("accounts", {
            method: "POST",
            key: `prologue-account-${member.id}-${config.mode}`,
            form: {
              type: "standard",
              country: "US",
              email: member.email,
              "metadata[prologue_author]": member.id,
            },
          });
          await db(
            "prologue_payout_accounts",
            { on_conflict: "owner_id,live" },
            "POST",
            { owner_id: member.id, live: config.live, account_id: created.id },
            "resolution=ignore-duplicates,return=minimal",
          );
          [connection] = await db("prologue_payout_accounts", { select: "account_id", ...filter });
        }
        const account = await stripe("accounts/" + encodeURIComponent(connection.account_id));
        await db(
          "prologue_payout_accounts",
          filter,
          "PATCH",
          { charges_enabled: !!account.charges_enabled, payouts_enabled: !!account.payouts_enabled },
          "return=minimal",
        );
        const ready = !!(account.charges_enabled && account.payouts_enabled);
        if (body.action === "payout-status" || ready) return json({ ready, mode: config.mode }, 200, cors);
        const link = await stripe("account_links", {
          method: "POST",
          form: {
            account: account.id,
            type: "account_onboarding",
            return_url: site.href + "#account/payout",
            refresh_url: site.href + "#account/reconnect",
          },
        });
        return json({ url: link.url, mode: config.mode }, 200, cors);
      }
      if (
        !uuid.test(body.campaign) ||
        !uuid.test(body.attempt) ||
        !Number.isSafeInteger(body.amount_cents) ||
        body.amount_cents < 100 ||
        body.amount_cents > 1000000
      )
        throw new PublicError(400, "Choose a published campaign and a donation between $1 and $10,000.");
      if (body.consent_version !== givingTerms)
        throw new PublicError(409, "Review the current giving terms before continuing.");
      const [campaign] = await db("prologue_applications", {
        select: "id,owner_id,pen_name,title",
        id: "eq." + body.campaign,
        status: "eq.published",
      });
      if (!campaign) throw new PublicError(404, "This campaign is unavailable.");
      const [recipient] = await db("prologue_payout_accounts", {
        select: "account_id",
        owner_id: "eq." + campaign.owner_id,
        live: "eq." + config.live,
        charges_enabled: "eq.true",
        payouts_enabled: "eq.true",
      });
      if (!recipient) throw new PublicError(409, "This writer is still setting up payouts.");
      const fee = Math.round((body.amount_cents * config.fee_bps) / 10000);
      if (body.fee_cents !== fee || body.mode !== config.mode)
        throw new PublicError(
          409,
          "The payment terms have changed. Reload the campaign and review the amount.",
        );
      const attempt = {
        attempt: body.attempt,
        campaign_id: campaign.id,
        account_id: recipient.account_id,
        consent_version: givingTerms,
        amount_cents: body.amount_cents,
        fee_cents: fee,
        live: config.live,
        donor_id: member?.id || null,
      };
      await db(
        "prologue_donations",
        { on_conflict: "attempt" },
        "POST",
        attempt,
        "resolution=ignore-duplicates,return=minimal",
      );
      const [gift] = await db("prologue_donations", { select: "*", attempt: "eq." + body.attempt });
      if (!gift || Object.entries(attempt).some(([k, v]) => gift[k] !== v))
        throw new PublicError(409, "Start a new donation for this amount.");
      const success = site.href + "#receipt/" + gift.id + "/" + gift.receipt_token;
      if (gift.status !== "pending" && gift.status !== "expired") return json({ url: success }, 200, cors);
      if (gift.status === "expired")
        throw new PublicError(409, "This checkout expired. Close this form and start another donation.");
      // Stripe can prune idempotency keys after a day. Do not issue another session for an old unfinished attempt.
      if (!gift.session_id && Date.now() - Date.parse(gift.created_at) > 23 * 60 * 60 * 1000)
        throw new PublicError(409, "This checkout attempt expired. Start a new donation.");
      let session;
      if (gift.session_id)
        session = await stripe("checkout/sessions/" + encodeURIComponent(gift.session_id), {
          account: gift.account_id,
        });
      else {
        const form = {
          mode: "payment",
          "payment_method_types[0]": "card",
          client_reference_id: gift.id,
          success_url: success,
          cancel_url: site.href + "#work/" + campaign.id + "/funding",
          "line_items[0][quantity]": "1",
          "line_items[0][price_data][currency]": "usd",
          "line_items[0][price_data][unit_amount]": String(gift.amount_cents),
          "line_items[0][price_data][product_data][name]": "Donation to " + campaign.pen_name,
          "metadata[prologue_donation]": gift.id,
          "payment_intent_data[metadata][prologue_donation]": gift.id,
        };
        if (gift.fee_cents) form["payment_intent_data[application_fee_amount]"] = String(gift.fee_cents);
        if (member?.email) form.customer_email = member.email;
        session = await stripe("checkout/sessions", {
          method: "POST",
          form,
          account: gift.account_id,
          key: "prologue-checkout-" + gift.id,
        });
        await db(
          "prologue_donations",
          { id: "eq." + gift.id },
          "PATCH",
          { session_id: session.id },
          "return=minimal",
        );
      }
      if (session.status === "complete") return json({ url: success }, 200, cors);
      if (session.status !== "open" || !session.url)
        throw new PublicError(409, "This checkout expired. Close the form and try again.");
      return json({ url: session.url }, 200, cors);
    } catch (error) {
      return json(
        { error: error instanceof PublicError ? error.message : "The donation service is unavailable." },
        error instanceof PublicError ? error.status : 503,
        cors,
      );
    }
  };
}
async function validSignature(raw, header, secret, now) {
  const parts = (header || "").split(",").map((x) => x.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  if (!secret || !/^\d+$/.test(timestamp || "") || Math.abs(now / 1000 - Number(timestamp)) > 300)
    return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = enc.encode(timestamp + "." + raw);
  for (const [kind, hex] of parts) {
    if (
      kind === "v1" &&
      /^[a-f\d]{64}$/i.test(hex) &&
      (await crypto.subtle.verify(
        "HMAC",
        key,
        Uint8Array.from(hex.match(/../g), (x) => parseInt(x, 16)),
        bytes,
      ))
    )
      return true;
  }
  return false;
}
function createWebhookHandler(get, fetcher = fetch, clock = Date.now) {
  const { db, stripe } = services(get, fetcher);
  return async (req) => {
    if (req.method !== "POST") return json({ error: "Use POST." }, 405);
    try {
      const raw = await req.text();
      if (
        !(await validSignature(
          raw,
          req.headers.get("stripe-signature"),
          get("STRIPE_WEBHOOK_SECRET"),
          clock(),
        ))
      )
        return json({ error: "Invalid signature." }, 400);
      const event = JSON.parse(raw),
        object = event.data?.object,
        acct = event.account;
      if (!acct || typeof event.livemode !== "boolean" || !object) return json({ received: true });
      const key = get("STRIPE_SECRET_KEY") || "";
      if (!key || event.livemode !== /^(sk|rk)_live_/.test(key)) return json({ received: true });
      const accountFilter = { account_id: "eq." + acct, live: "eq." + event.livemode };
      if (event.type === "account.updated" || event.type === "account.application.deauthorized") {
        const a =
          event.type === "account.updated" ? await stripe("accounts/" + encodeURIComponent(acct)) : {};
        await db(
          "prologue_payout_accounts",
          accountFilter,
          "PATCH",
          { charges_enabled: !!a.charges_enabled, payouts_enabled: !!a.payouts_enabled },
          "return=minimal",
        );
        return json({ received: true });
      }
      if (event.type === "checkout.session.expired" && uuid.test(object.metadata?.prologue_donation)) {
        await db(
          "prologue_donations",
          { id: "eq." + object.metadata.prologue_donation, ...accountFilter, status: "eq.pending" },
          "PATCH",
          { status: "expired" },
          "return=minimal",
        );
        return json({ received: true });
      }
      if (
        ![
          "checkout.session.completed",
          "checkout.session.async_payment_succeeded",
          "payment_intent.succeeded",
          "charge.refunded",
          "charge.dispute.created",
          "charge.dispute.updated",
          "charge.dispute.closed",
          "charge.dispute.funds_reinstated",
          "charge.dispute.funds_withdrawn",
        ].includes(event.type)
      )
        return json({ received: true });
      let id = event.type === "payment_intent.succeeded" ? object.id : object.payment_intent;
      if (!id && object.charge)
        id = (await stripe("charges/" + encodeURIComponent(object.charge), { account: acct }))
          .payment_intent;
      if (!id) return json({ received: true });
      const pi = await stripe("payment_intents/" + encodeURIComponent(id) + "?expand[]=latest_charge", {
        account: acct,
      });
      const gift = pi.metadata?.prologue_donation,
        charge = pi.latest_charge;
      if (
        !uuid.test(gift) ||
        pi.status !== "succeeded" ||
        pi.currency !== "usd" ||
        !charge?.paid ||
        !charge.captured
      )
        return json({ received: true });
      let disputed = false;
      if (charge.disputed) {
        const disputes = await stripe("disputes?charge=" + encodeURIComponent(charge.id), {
          account: acct,
        });
        disputed = disputes.data.some((d) => !["won", "warning_closed"].includes(d.status));
      }
      await db("rpc/prologue_settle_donation", {}, "POST", {
        p_event: event.id,
        p_time: event.created,
        p_id: gift,
        p_account: acct,
        p_live: event.livemode,
        p_intent: pi.id,
        p_amount: pi.amount_received,
        p_refunded: charge.amount_refunded || 0,
        p_disputed: disputed,
      });
      return json({ received: true });
    } catch {
      return json({ error: "Event not confirmed. Retry delivery." }, 500);
    }
  };
}

export { createPaymentsHandler, createWebhookHandler };
