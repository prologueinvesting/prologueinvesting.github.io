"use strict";

function createPrologueBackend(config) {
  const available = /^https?:$/.test(location.protocol) && Boolean(globalThis.supabase?.createClient);
  const client = available
    ? globalThis.supabase.createClient(config.url, config.publishableKey, {
        auth: { flowType: "pkce", detectSessionInUrl: false, storageKey: "prologue.auth.v1" },
      })
    : null;
  const state = {
    available,
    user: null,
    ready: false,
    busy: false,
    error: "",
    catalogStatus: "loading",
    authError: "",
    saved: [],
    applications: [],
    requests: [],
    donations: [],
    campaigns: [],
    mode: "off",
    feeBps: 500,
    reviewer: false,
  };
  let generation = 0;
  let notify = () => {};
  let sessionKnown = false;

  const missingWorkspace = (error) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(error?.code);
  function errorText(error) {
    if (missingWorkspace(error))
      return "This part of Prologue is temporarily unavailable. Please try again later.";
    if (error?.code === "23514") return "Check the field lengths and requested amount, then try again.";
    if (error?.code === "PGRST116") return "That record is unavailable to this account.";
    if (error?.status === 429) return "Too many requests. Please wait a little before trying again.";
    if (error?.name === "TypeError" || /fetch|network|load failed/i.test(error?.message || ""))
      return "The service could not be reached. Your changes have not been confirmed. Try again when you have a connection.";
    return error?.message || "The request could not be completed.";
  }
  async function valueOf(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }
  function requireUser() {
    if (!client || !state.user) throw new Error("Sign in to use your private workspace.");
    return state.user.id;
  }
  async function refresh() {
    const owner = requireUser();
    const current = ++generation;
    state.busy = true;
    try {
      const [saved, applications, requests, reviewer, donations] = await Promise.all([
        valueOf(
          client
            .from("prologue_saved_books")
            .select("book_slug")
            .eq("reader_id", owner)
            .order("saved_at", { ascending: false }),
        ),
        valueOf(
          client
            .from("prologue_applications")
            .select("*")
            .eq("owner_id", owner)
            .order("updated_at", { ascending: false }),
        ),
        valueOf(
          client
            .from("prologue_requests")
            .select("*")
            .eq("requester_id", owner)
            .order("created_at", { ascending: false }),
        ),
        valueOf(client.rpc("prologue_is_reviewer")),
        valueOf(client.rpc("prologue_my_donations")),
      ]);
      if (generation === current && state.user?.id === owner)
        Object.assign(state, {
          saved: saved.map((row) => row.book_slug),
          applications,
          requests,
          reviewer,
          donations,
          error: "",
        });
    } catch (error) {
      if (generation === current) state.error = errorText(error);
    } finally {
      if (generation === current) state.busy = false;
    }
  }
  async function changeUser(user) {
    if (sessionKnown && (user?.id || null) === (state.user?.id || null)) return;
    sessionKnown = true;
    generation++;
    Object.assign(state, {
      user,
      ready: true,
      busy: !!user,
      saved: [],
      applications: [],
      requests: [],
      donations: [],
      reviewer: false,
      error: "",
    });
    notify("identity");
    if (user) {
      await refresh();
      if (state.user?.id === user.id) notify("data");
    }
  }
  async function start(onChange) {
    notify = onChange;
    if (!client) {
      state.ready = true;
      return;
    }
    void catalog().then(() => notify("catalog"));
    try {
      const address = new URL(location.href);
      const code = address.searchParams.get("code");
      const oauthError =
        address.searchParams.get("error_description") ||
        new URLSearchParams(address.hash.slice(1)).get("error_description");
      if (code || oauthError) {
        address.searchParams.delete("code");
        address.searchParams.delete("error");
        address.searchParams.delete("error_code");
        address.searchParams.delete("error_description");
        let next = "account";
        try {
          next = sessionStorage.getItem("prologue.return") || next;
          sessionStorage.removeItem("prologue.return");
        } catch {
          /* Private browsing. */
        }
        address.hash = ["apply", "support", "account", "shelf"].includes(next) ? next : "account";
        history.replaceState(null, "", address);
        if (oauthError)
          state.authError = "This sign-in link has expired or could not be verified. Request another link.";
        if (code) {
          const { error } = await client.auth.exchangeCodeForSession(code);
          if (error)
            state.authError =
              "This link could not be used in this browser. Request another and open it in the same browser.";
        }
      }
      // Leave the SDK's auth lock before making any database requests.
      client.auth.onAuthStateChange((_event, session) => {
        setTimeout(() => {
          void changeUser(session?.user || null);
        }, 0);
      });
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      await changeUser(data.session?.user || null);
    } catch (error) {
      state.authError = errorText(error);
      state.ready = true;
      notify("error");
    }
  }
  async function publicWorks() {
    for (const name of ["prologue_funding_works", "prologue_browse_works"]) {
      const { data, error } = await client.rpc(name);
      if (!error) return data;
      if (!missingWorkspace(error)) throw error;
    }
    return valueOf(client.rpc("prologue_public_campaigns"));
  }
  async function catalog() {
    if (!client) return;
    try {
      const [campaigns, settings] = await Promise.all([
        publicWorks(),
        valueOf(
          client.from("prologue_payment_settings").select("mode,fee_bps").eq("singleton", true).single(),
        ),
      ]);
      Object.assign(state, {
        campaigns,
        mode: settings.mode,
        feeBps: settings.fee_bps,
        catalogStatus: "ready",
      });
    } catch (error) {
      state.catalogStatus = !state.campaigns.length && missingWorkspace(error) ? "unopened" : "unavailable";
    }
  }
  async function signIn(email, join, next) {
    if (!client) throw new Error("Open the site over HTTP or HTTPS to sign in.");
    try {
      sessionStorage.setItem("prologue.return", next);
    } catch {
      /* The account page is the default return. */
    }
    await valueOf(
      client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: join, emailRedirectTo: location.origin + location.pathname },
      }),
    );
  }
  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
    await changeUser(null);
  }
  async function bookmark(slug, save) {
    const owner = requireUser();
    if (save) {
      const { error } = await client.from("prologue_saved_books").insert({ book_slug: slug });
      if (error && error.code !== "23505") throw error;
    } else
      await valueOf(
        client.from("prologue_saved_books").delete().eq("reader_id", owner).eq("book_slug", slug),
      );
    if (state.user?.id === owner)
      state.saved = save
        ? [slug, ...state.saved.filter((s) => s !== slug)]
        : state.saved.filter((s) => s !== slug);
  }
  async function saveApplication(id, rev, fields, submit, consent) {
    const owner = requireUser();
    const args = {
      p_id: id,
      p_revision: rev,
      p_fields: fields,
      p_submit: submit,
      p_consent_version: consent ? config.policyVersion : null,
    };
    let result = await client.rpc("prologue_save_funding_work", args).single();
    if (
      missingWorkspace(result.error) &&
      !fields.first_goal_name &&
      !fields.publication_goal_name &&
      !fields.publication_goal &&
      !fields.funding_target_on &&
      !fields.publication_month
    )
      result = await client.rpc("prologue_save_work", args).single();
    if (result.error) throw result.error;
    const row = result.data;
    if (state.user?.id === owner)
      state.applications = [row, ...state.applications.filter((a) => a.id !== row.id)];
    return row;
  }
  async function setTimeline(id, revision, stage, fundingDate, publicationMonth) {
    const owner = requireUser();
    const row = await valueOf(
      client
        .rpc("prologue_set_timeline", {
          p_id: id,
          p_revision: revision,
          p_stage: stage,
          p_funding_date: fundingDate,
          p_publication_month: publicationMonth,
        })
        .single(),
    );
    if (state.user?.id === owner) {
      state.applications = state.applications.map((a) => (a.id === row.id ? row : a));
      const listed = state.campaigns.find((a) => a.id === row.id);
      if (listed)
        Object.assign(listed, {
          timeline_stage: row.timeline_stage,
          funding_target_on: row.funding_target_on,
          publication_month: row.publication_month,
        });
    }
    return row;
  }
  async function transition(row, next, note = "") {
    requireUser();
    const updated = await valueOf(
      client
        .rpc("prologue_transition_application", {
          p_id: row.id,
          p_revision: row.revision,
          p_next: next,
          p_note: note,
        })
        .single(),
    );
    if (updated.owner_id === state.user?.id)
      state.applications = [updated, ...state.applications.filter((a) => a.id !== updated.id)];
    return updated;
  }
  async function events(id) {
    requireUser();
    return valueOf(
      client
        .from("prologue_application_events")
        .select("revision,status,note,happened_at")
        .eq("application_id", id)
        .order("revision", { ascending: false }),
    );
  }
  async function reviewQueue() {
    const owner = requireUser();
    if (!state.reviewer) throw new Error("Review access is required.");
    const [applications, requests] = await Promise.all([
      valueOf(
        client
          .from("prologue_applications")
          .select("id,title,pen_name,status,stage,purpose,amount,revision,updated_at")
          .neq("owner_id", owner)
          .not("submitted_at", "is", null)
          .neq("status", "withdrawn")
          .order("updated_at", { ascending: false }),
      ),
      valueOf(client.from("prologue_requests").select("*").is("replied_at", null).order("created_at")),
    ]);
    return { applications, requests };
  }
  async function readApplication(id) {
    requireUser();
    return valueOf(client.from("prologue_applications").select("*").eq("id", id).single());
  }
  async function sendRequest(id, topic, message) {
    const owner = requireUser();
    const response = await client
      .from("prologue_requests")
      .insert({ id, topic, message })
      .select("*")
      .single();
    if (response.error && response.error.code !== "23505") throw response.error;
    const row =
      response.data ||
      (await valueOf(
        client.from("prologue_requests").select("*").eq("id", id).eq("requester_id", owner).single(),
      ));
    if (state.user?.id === owner) state.requests = [row, ...state.requests.filter((r) => r.id !== id)];
  }
  async function reply(id, replyText) {
    requireUser();
    await valueOf(client.rpc("prologue_reply_to_request", { p_id: id, p_reply: replyText }));
  }
  async function payment(body) {
    if (!client) throw new Error("Open the online edition to use checkout.");
    const { data, error } = await client.functions.invoke("prologue-payments", { body });
    if (error) {
      const message = await error.context?.json?.().catch(() => null);
      throw new Error(
        message?.error || "The payment service is unavailable. No payment has been confirmed.",
      );
    }
    return data;
  }
  async function receipt(id, token) {
    if (!client) throw new Error("Open the online edition to read a receipt.");
    return valueOf(client.rpc("prologue_receipt", { p_id: id, p_token: token }).maybeSingle());
  }
  async function updates(id) {
    return valueOf(
      client
        .from("prologue_writer_updates")
        .select("title,body,created_at")
        .eq("campaign_id", id)
        .order("created_at", { ascending: false }),
    );
  }
  async function chapters(campaign) {
    const list = [];
    const perPage = 100;
    for (;;) {
      const page = await valueOf(
        client
          .from("prologue_chapters")
          .select("id,title,created_at")
          .eq("campaign_id", campaign)
          .order("created_at")
          .order("id")
          .range(list.length, list.length + perPage - 1),
      );
      list.push(...page);
      if (page.length < perPage) return list;
    }
  }
  async function chapter(campaign, id) {
    return valueOf(
      client
        .from("prologue_chapters")
        .select("body")
        .eq("campaign_id", campaign)
        .eq("id", id)
        .maybeSingle(),
    );
  }
  async function postUpdate(id, campaign, title, body, kind = "update") {
    requireUser();
    const table = kind === "chapter" ? "prologue_chapters" : "prologue_writer_updates";
    const { error } = await client.from(table).insert({ id, campaign_id: campaign, title, body });
    if (!error) return;
    if (error.code !== "23505") throw error;
    const previous = await valueOf(
      client.from(table).select("title,body").eq("campaign_id", campaign).eq("id", id).maybeSingle(),
    );
    if (previous?.title !== title || previous?.body !== body)
      throw new Error(
        "These pages differ from the earlier submission. Refresh your desk and check the published work.",
      );
  }
  return {
    state,
    start,
    signIn,
    signOut,
    refresh,
    catalog,
    bookmark,
    saveApplication,
    setTimeline,
    transition,
    events,
    reviewQueue,
    readApplication,
    sendRequest,
    reply,
    payment,
    receipt,
    updates,
    chapters,
    chapter,
    postUpdate,
    errorText,
  };
}
