import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createPaymentsHandler, createWebhookHandler } from "../supabase/functions/_shared/payments.mjs";

// Every request is handled by the in-memory fixture, including Stripe and Supabase.
const author = randomUUID();
const reader = randomUUID();
const campaign = randomUUID();
const attempt = randomUUID();
const site = "https://reading-room.example/";
const clock = 1800000000000;
const account = "acct_fixture";
const settings = {
  SUPABASE_URL: "https://database.example",
  SUPABASE_SERVICE_ROLE_KEY: "database-fixture",
  STRIPE_SECRET_KEY: ["sk", "test", "fixture"].join("_"),
  STRIPE_WEBHOOK_SECRET: "fixture signing material",
  PROLOGUE_SITE_URL: site,
};
const input = {
  action: "checkout",
  campaign,
  attempt,
  amount_cents: 5000,
  fee_cents: 250,
  mode: "test",
  consent_version: "2026-11-29",
};
const get = (name) => settings[name];
function fixture(changes = {}) {
  const state = {
    mode: "test",
    recipient: account,
    ready: true,
    published: true,
    approved: true,
    gift: null,
    saved: null,
    pi: null,
    disputes: [],
    charges: [],
    onboard: [],
    ...changes,
  };
  const ok = (data) => Response.json(data);
  const noContent = () => new Response(null, { status: 204 });
  async function network(raw, req) {
    const url = new URL(raw);
    const method = req.method || "GET";
    if (url.hostname === "database.example") {
      assert.equal(req.headers.apikey, settings.SUPABASE_SERVICE_ROLE_KEY);
      if (url.pathname === "/auth/v1/user") {
        if (req.headers.Authorization === "Bearer fixture-member")
          return ok({ id: reader, email: "reader@example.org" });
        return new Response(null, { status: 401 });
      }
      const table = url.pathname.replace("/rest/v1/", "");
      const data = req.body ? JSON.parse(req.body) : {};
      if (table === "prologue_payment_settings") return ok([{ mode: state.mode, fee_bps: 500 }]);
      if (table === "prologue_applications") {
        if (url.searchParams.has("owner_id")) return ok(state.approved ? [{ id: campaign }] : []);
        return ok(
          state.published
            ? [{ id: campaign, owner_id: author, title: "North Window", pen_name: "Proof Desk" }]
            : [],
        );
      }
      if (table === "prologue_payout_accounts") {
        if (method === "POST") {
          state.recipient = data.account_id;
          return noContent();
        }
        if (method === "PATCH") {
          state.ready = data.charges_enabled && data.payouts_enabled;
          return noContent();
        }
        return ok(
          state.recipient && (!url.searchParams.has("charges_enabled") || state.ready)
            ? [{ account_id: state.recipient }]
            : [],
        );
      }
      if (table === "prologue_donations") {
        if (method === "POST") {
          state.gift ||= {
            id: randomUUID(),
            receipt_token: randomUUID(),
            status: "pending",
            session_id: null,
            created_at: new Date().toISOString(),
            ...data,
          };
          return noContent();
        }
        if (method === "PATCH") {
          Object.assign(state.gift, data);
          return noContent();
        }
        return ok([state.gift]);
      }
      if (table === "rpc/prologue_settle_donation") {
        state.saved = data;
        return ok(null);
      }
    }
    if (url.hostname === "api.stripe.com") {
      assert.equal(req.headers.Authorization, "Bearer " + settings.STRIPE_SECRET_KEY);
      const route = url.pathname.replace("/v1/", "");
      if (route === "checkout/sessions" || route === "checkout/sessions/cs_fixture") {
        assert.equal(req.headers["Stripe-Account"], account);
        if (method === "POST")
          state.charges.push({ form: new URLSearchParams(req.body), key: req.headers["Idempotency-Key"] });
        return ok({ id: "cs_fixture", status: "open", url: "https://checkout.stripe.com/fixture" });
      }
      if (route === "accounts") {
        state.onboard.push(new URLSearchParams(req.body));
        return ok({ id: account });
      }
      if (route === "accounts/" + account)
        return ok({ id: account, charges_enabled: state.ready, payouts_enabled: state.ready });
      if (route === "account_links") {
        state.onboard.push(new URLSearchParams(req.body));
        return ok({ url: "https://connect.stripe.com/fixture" });
      }
      if (route.startsWith("payment_intents/")) {
        assert.equal(req.headers["Stripe-Account"], account);
        return ok(state.pi);
      }
      if (route === "disputes") {
        assert.equal(req.headers["Stripe-Account"], account);
        return ok({ data: state.disputes });
      }
    }
    throw new Error("Unexpected fixture request: " + method + " " + url.pathname);
  }
  const handler = createPaymentsHandler(get, network);
  const webhook = createWebhookHandler(get, network, () => clock);
  function post(body, token, origin = new URL(site).origin) {
    const headers = { "Content-Type": "application/json", Origin: origin };
    if (token) headers.Authorization = "Bearer " + token;
    return handler(new Request(site, { method: "POST", headers, body: JSON.stringify(body) }));
  }
  function event(envelope, offset = 0, signature = null) {
    const raw = JSON.stringify(envelope),
      stamp = clock / 1000 + offset;
    const digest = createHmac("sha256", settings.STRIPE_WEBHOOK_SECRET)
      .update(stamp + "." + raw)
      .digest("hex");
    return webhook(
      new Request(site, {
        method: "POST",
        headers: { "stripe-signature": signature ?? "t=" + stamp + ",v1=" + digest },
        body: raw,
      }),
    );
  }
  return { state, post, event };
}

test("guest checkout binds the author, USD cents, 5% fee, receipt and retry", async () => {
  const { state, post } = fixture();
  const response = await post(input);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).url, "https://checkout.stripe.com/fixture");
  assert.equal(state.gift.donor_id, null);
  assert.equal(state.gift.consent_version, input.consent_version);
  const [{ form, key }] = state.charges;
  assert.equal(form.get("payment_intent_data[application_fee_amount]"), "250");
  assert.equal(form.get("line_items[0][price_data][unit_amount]"), "5000");
  assert.equal(form.get("line_items[0][price_data][currency]"), "usd");
  assert.equal(form.get("cancel_url"), site + "#work/" + input.campaign + "/funding");
  assert.equal(
    form.get("success_url"),
    site + "#receipt/" + state.gift.id + "/" + state.gift.receipt_token,
  );
  assert.equal(key, "prologue-checkout-" + state.gift.id);
  assert.equal((await post(input)).status, 200);
  assert.equal(state.charges.length, 1);
  assert.equal((await post({ ...input, amount_cents: 6000, fee_cents: 300 })).status, 409);
});

test("signed-in gift and cent rounding", async () => {
  const { state, post } = fixture();
  assert.equal((await post({ ...input, amount_cents: 110, fee_cents: 6 }, "fixture-member")).status, 200);
  assert.equal(state.gift.donor_id, reader);
  assert.equal(state.charges[0].form.get("customer_email"), "reader@example.org");
});

test("unpublished, unauthenticated onboarding, inactive mode, origin and changed terms", async () => {
  for (const [change, body, status] of [
    [{ published: false }, input, 404],
    [{ ready: false }, input, 409],
    [{ mode: "off" }, input, 503],
    [{ mode: "live" }, input, 503],
    [{}, { ...input, fee_cents: 0 }, 409],
    [{}, { ...input, amount_cents: 0 }, 400],
    [{}, { ...input, consent_version: "earlier" }, 409],
    [{}, { action: "onboard" }, 401],
  ]) {
    const { post, state } = fixture(change);
    assert.equal((await post(body)).status, status);
    assert.equal(state.charges.length, 0);
  }
  const { post } = fixture();
  assert.equal((await post(input, null, "https://elsewhere.example")).status, 403);
  assert.equal((await post(input, "expired-fixture")).status, 401);
  assert.equal(
    (await fixture({ approved: false }).post({ action: "onboard" }, "fixture-member")).status,
    403,
  );
});

test("approved author connects through Stripe and can check readiness on return", async () => {
  const { state, post } = fixture({ recipient: null, ready: false });
  assert.deepEqual(await (await post({ action: "payout-status" }, "fixture-member")).json(), {
    ready: false,
    mode: "test",
  });
  assert.equal(
    (await (await post({ action: "onboard" }, "fixture-member")).json()).url,
    "https://connect.stripe.com/fixture",
  );
  assert.equal(state.onboard[0].get("type"), "standard");
  assert.equal(state.onboard[1].get("return_url"), site + "#account/payout");
  state.ready = true;
  assert.deepEqual(await (await post({ action: "payout-status" }, "fixture-member")).json(), {
    ready: true,
    mode: "test",
  });
});

test("only signed connected-account events settle, from the processor's current record", async () => {
  const { state, event } = fixture();
  const gift = randomUUID();
  const envelope = {
    id: "evt_fixture",
    type: "charge.refunded",
    created: clock / 1000,
    account,
    livemode: false,
    data: { object: { payment_intent: "pi_fixture" } },
  };
  state.pi = {
    id: "pi_fixture",
    status: "succeeded",
    currency: "usd",
    amount_received: 5000,
    metadata: { prologue_donation: gift },
    latest_charge: { id: "ch_fixture", paid: true, captured: true, amount_refunded: 1250, disputed: true },
  };
  state.disputes = [{ status: "under_review" }];
  assert.equal((await event(envelope, 0, "invalid")).status, 400);
  assert.equal((await event(envelope, -301)).status, 400);
  assert.equal((await event({ ...envelope, livemode: true })).status, 200);
  assert.equal(state.saved, null);
  assert.equal((await event(envelope)).status, 200);
  assert.deepEqual(state.saved, {
    p_event: "evt_fixture",
    p_time: clock / 1000,
    p_id: gift,
    p_account: account,
    p_live: false,
    p_intent: "pi_fixture",
    p_amount: 5000,
    p_refunded: 1250,
    p_disputed: true,
  });
  state.saved = null;
  state.pi.status = "processing";
  await event(envelope);
  assert.equal(state.saved, null);
});
