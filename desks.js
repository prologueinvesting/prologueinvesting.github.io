"use strict";

function prologueWorkspaces({ cloud, esc, icon, money, ledger, announce, render }) {
  const s = cloud.state,
    statuses = {
      draft: "Private draft",
      submitted: "Submitted",
      in_review: "In review",
      changes_requested: "Revisions requested",
      approved: "Approved",
      published: "Published",
      paused: "Paused",
      declined: "Declined",
      withdrawn: "Withdrawn",
    };
  const stages = ["First chapters", "Working draft", "Complete draft", "Revising"];
  const purposes = ["Editing", "Writing time", "Research", "Access and care"];
  const blank = {
    title: "",
    pen_name: "",
    bio: "",
    genre: "",
    work_form: "Novel",
    stage: stages[0],
    purpose: purposes[0],
    amount: "",
    first_goal_name: "",
    publication_goal: "",
    publication_goal_name: "",
    funding_target_on: "",
    publication_month: "",
    pitch: "",
    spending_plan: "",
    sample_text: "",
  };
  const edits = new Map(),
    history = new Map();
  let review = { applications: [], requests: [] },
    reviewing = null,
    receipt = null,
    loadMessage = "",
    loading = false,
    ticket = 0,
    sessionId = null,
    requestId = null;
  const newId = () => crypto.randomUUID();
  const status = (v) => statuses[v] || v;
  const date = (v) =>
    v ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const formNote = () => '<p class="form-message" role="status" data-form-message></p>';
  const errorBox = () =>
    s.error
      ? `<div class="service-note" role="status">${esc(s.error)} <button class="text-link" data-work="retry">Retry connection</button></div>`
      : "";
  const top = (label, title, intro = "") =>
    `<header class="page-heading">${Object.values(statuses).includes(label) || label.includes("receipt") ? `<p class="workspace-context">${esc(label)}</p>` : ""}<h1>${esc(title)}</h1>${intro ? `<p>${esc(intro)}</p>` : ""}</header>`;
  const layout = (body) => `<div class="wrap inner-page workspace">${body}</div>`;
  const options = (items, selected) =>
    items.map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("");
  const select = (name, items, value) =>
    `<span class="plain-select"><select name="${name}">${options(items, value)}</select>${icon("down", "chevron")}</span>`;
  const action = (label, next, cls = "secondary") =>
    `<button class="button ${cls}" name="next" type="submit" value="${next}">${label}</button>`;
  function clearSession() {
    if (sessionId === s.user?.id) return;
    sessionId = s.user?.id;
    edits.clear();
    history.clear();
    review = { applications: [], requests: [] };
    reviewing = null;
    requestId = null;
    ticket++;
  }
  function gate(next, join = false) {
    const mode = join ? "Join Prologue" : "Sign in";
    if (!s.available)
      return layout(
        top("Private workspace", mode, "Use the online reading room to sign in and access your account.") +
          `<div class="actions"><a class="button primary" href="http://127.0.0.1:8396/#${next}">Open the reading room</a><a class="text-link" href="#browse">Browse novels and stories</a></div>`,
      );
    return layout(
      `<div class="auth-sheet">${top("Member account", mode, join ? "Use your email to save manuscripts or apply as a writer." : "Enter your email and we’ll send a single-use sign-in link.")}${s.authError ? `<p class="service-note">${esc(s.authError)}</p>` : ""}<form data-work-form="auth" data-next="${esc(next)}" data-join="${join}"><label class="field"><span>Email address</span><input type="email" name="email" required autocomplete="email" maxlength="254"></label>${join ? '<label class="check-field"><input type="checkbox" required><span>I am 18 or older, agree to the <a class="text-link" target="_blank" rel="noopener" href="./legal.html#terms">terms of use</a>, and have read the <a class="text-link" target="_blank" rel="noopener" href="./legal.html#privacy">privacy notice</a>.</span></label>' : ""}<button class="button primary" type="submit">Email me a link</button>${formNote()}</form><p class="fine">Open the email link in this browser to finish signing in.</p><a class="text-link" href="#account/${join ? "sign-in" : "join"}/${esc(next)}">${join ? "Already have an account? Sign in" : "New here? Create an account"}</a></div>`,
    );
  }
  function account(route) {
    if (!s.user)
      return gate(
        ["apply", "support", "shelf"].includes(route[2]) ? route[2] : "account",
        route[1] === "join",
      );
    return layout(
      top("Member account", "Your desk", s.user.email) +
        `<div class="account-tools"><a class="button primary" href="#apply/new">Start a novel or story</a><a class="button secondary" href="#shelf">My shelf</a><a class="text-link" href="#support">Help &amp; requests</a>${s.reviewer ? '<a class="text-link" href="#review">Editorial review</a>' : ""}<button class="text-link" data-work="sign-out">Sign out</button></div>${errorBox()}${s.busy ? '<p class="inline-note" role="status">Loading your workspace…</p>' : ""}
      <section class="desk-section"><h2>My novels and stories</h2>${s.applications.length ? `<div class="record-list">${s.applications.map((a) => `<article><div><p class="genre">${esc(status(a.status))}</p><h3><a href="#apply/${a.id}">${esc(a.title || "Untitled manuscript")}</a></h3><p>${esc(a.purpose)} · Updated ${date(a.updated_at)}</p></div><a class="text-link" href="#apply/${a.id}">Open</a></article>`).join("")}</div>` : !s.busy && !s.error ? '<p class="muted">Your private drafts and submitted campaigns will appear here.</p>' : ""}</section>
      <section class="desk-section"><h2>My donations</h2>${s.donations.length ? `<div class="record-list">${s.donations.map((g) => `<article><div><h3>${esc(g.title)}</h3><a class="text-link" href="#receipt/${g.id}/${g.receipt_token}">View receipt</a><p>To ${esc(g.pen_name)} · ${date(g.created_at)} · ${esc(g.status.replaceAll("_", " "))}</p></div><span>${g.live ? "" : "Test · "}${money(g.amount_cents / 100)}${g.refunded_cents ? `<br><small>${money(g.refunded_cents / 100)} refunded</small>` : ""}</span></article>`).join("")}</div>` : !s.busy && !s.error ? '<p class="muted">Confirmed donations made while signed in appear here. Guest donors can use their checkout receipt.</p>' : ""}</section>
      ${["payout", "reconnect"].includes(route[1]) ? `<section class="paper-panel"><h2>Payout setup</h2><p>Check your connection after returning from Stripe. If an onboarding link expired, request another one.</p><div class="actions"><button class="button primary" data-work="payout-status">Check payout status</button><button class="button secondary" data-work="onboard">Continue setup</button></div>${formNote()}</section>` : ""}`,
    );
  }
  function model(id) {
    const key = id || "new";
    if (edits.has(key)) return edits.get(key);
    const row = s.applications.find((a) => a.id === id);
    const fields = { ...blank };
    if (row) for (const k of Object.keys(blank)) fields[k] = row[k] ?? blank[k];
    const m = {
      id: row?.id || newId(),
      revision: row?.revision || 0,
      fields,
      dirty: false,
    };
    edits.set(key, m);
    return m;
  }
  function scheduleInputs(d) {
    return `<div class="field-pair"><label class="field"><span>Funding target date <small>Optional</small></span><input type="date" name="funding_target_on" value="${esc(d.funding_target_on)}"></label>
      <label class="field"><span>Publication target <small>Optional</small></span><input type="month" name="publication_month" placeholder="YYYY-MM" value="${esc((d.publication_month || "").slice(0, 7))}"></label></div>`;
  }
  function scheduleValues(val) {
    const fundingDate = val("funding_target_on"),
      month = val("publication_month");
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      throw new Error("Enter the publication month as YYYY-MM.");
    if (fundingDate && month && month < fundingDate.slice(0, 7))
      throw new Error("Choose a publication month on or after the funding target.");
    return { funding_target_on: fundingDate || null, publication_month: month ? month + "-01" : null };
  }
  function timelineForm(a) {
    const steps = [
      ["", "Use campaign activity"],
      ["writing", "Writing"],
      ["fundraising", "Fundraising"],
      ["editing", "Working with an editor"],
      ["publishing", "Preparing for publication"],
      ["released", "Finished work published"],
    ];
    return `<section class="desk-section"><h2>Funding timeline</h2><form data-work-form="timeline" data-id="${a.id}" data-revision="${a.timeline_revision || 0}">
      <label class="field"><span>Current stage</span><span class="plain-select"><select name="timeline_stage">${steps.map(([key, label]) => `<option value="${key}" ${key === (a.timeline_stage || "") ? "selected" : ""}>${label}</option>`).join("")}</select>${icon("down", "chevron")}</span></label>${scheduleInputs(a)}
      <p class="fine">Readers see these dates as estimates. The funding target date does not close checkout.</p><button class="button secondary">Save timeline</button>${formNote()}</form></section>`;
  }
  function fieldsForm(id) {
    const m = model(id),
      d = m.fields;
    return `<div class="writer-layout"><form data-work-form="application" data-id="${esc(id)}">
      <fieldset><legend>Your work</legend><div class="field-pair"><label class="field"><span>Working title</span><input name="title" maxlength="120" value="${esc(d.title)}"></label><label class="field"><span>Public pen name</span><input name="pen_name" maxlength="90" value="${esc(d.pen_name)}"></label></div>
      <label class="field"><span>Form</span>${select("work_form", ["Novel", "Story"], d.work_form)}</label><div class="field-pair"><label class="field"><span>Genre</span><input name="genre" maxlength="80" value="${esc(d.genre)}"></label><label class="field"><span>Draft stage</span>${select("stage", stages, d.stage)}</label></div>
      <label class="field"><span>Short author bio <small>Optional</small></span><textarea name="bio" maxlength="700" rows="2">${esc(d.bio)}</textarea></label><label class="field"><span>What’s it about?</span><textarea name="pitch" maxlength="1800" rows="3">${esc(d.pitch)}</textarea></label>
      <label class="field"><span>Opening pages</span><textarea name="sample_text" maxlength="25000" rows="6" placeholder="These are the first pages readers will see.">${esc(d.sample_text)}</textarea></label></fieldset>
      <fieldset><legend>Your funding goals</legend><div class="field-pair"><label class="field"><span>First goal in US dollars</span><input name="amount" type="number" min="1" max="1000000" step="1" value="${esc(d.amount)}"></label><label class="field"><span>What is it for?</span>${select("purpose", purposes, d.purpose)}</label></div>
      <label class="field"><span>Name the first goal <small>Optional</small></span><input name="first_goal_name" maxlength="90" value="${esc(d.first_goal_name)}" placeholder="A developmental editor"></label>
      <div class="field-pair"><label class="field"><span>Additional publication goal in USD <small>Optional</small></span><input name="publication_goal" type="number" min="1" max="1000000" step="1" value="${esc(d.publication_goal)}"></label><label class="field"><span>Publication expense <small>Optional</small></span><input name="publication_goal_name" maxlength="90" value="${esc(d.publication_goal_name)}" placeholder="Typesetting and print proofs"></label></div>
      <label class="field"><span>What would the money cover?</span><textarea name="spending_plan" maxlength="2400" rows="4">${esc(d.spending_plan)}</textarea></label><p class="fine">Describe the edit and how you hope to publish. Allow for Prologue’s 5% fee and Stripe processing. Gifts count toward the first goal before the second.</p>
      ${scheduleInputs(d)}</fieldset>
      <label class="check-field"><input type="checkbox" name="consent"><span>I am 18 or older, wrote this work or hold the necessary permissions, and authorize private review under the <a class="text-link" href="./legal.html#authors" target="_blank" rel="noopener">author terms</a>. I decide separately whether to publish.</span></label>
      <div class="actions"><button class="button secondary" type="submit" value="save">Save private draft</button><button class="button primary" type="submit" value="submit">Submit for review</button></div>${formNote()}</form>
      <aside class="campaign-proof"><p class="overline">Private proof</p><div class="proof-rule"></div><p class="genre" data-proof="genre">${esc(d.genre || "Manuscript")}</p><h2 data-proof="title">${esc(d.title || "Untitled manuscript")}</h2><p class="author-line">by <span data-proof="pen_name">${esc(d.pen_name || "the writer")}</span></p><p class="proof-pitch" data-proof="pitch">${esc(d.pitch || "Your description appears here.")}</p><dl class="ledger"><div><dt>Funding goal</dt><dd data-proof="amount">${money(Number(d.amount) || 0)}</dd></div><div><dt>Main expense</dt><dd data-proof="purpose">${esc(d.purpose)}</dd></div></dl><p class="fine">Only submitted applications reach the editorial desk.</p></aside></div>`;
  }
  function proof(d) {
    const targets = [];
    if (d.first_goal_name) targets.push(["First goal", d.first_goal_name]);
    if (d.publication_goal)
      targets.push([d.publication_goal_name || "Additional publication goal", money(d.publication_goal)]);
    if (d.funding_target_on) targets.push(["Funding target date", d.funding_target_on]);
    if (d.publication_month) targets.push(["Publication target", d.publication_month.slice(0, 7)]);
    return `<article class="proof-sheet"><p class="genre">${esc(d.work_form || "Novel")} · ${esc(d.genre)} · ${esc(d.stage)}</p><h2>${esc(d.title || "Untitled manuscript")}</h2><p class="author-line">by ${esc(d.pen_name || "the writer")}</p><p class="white-space">${esc(d.pitch)}</p>${d.bio ? `<h3>About the author</h3><p>${esc(d.bio)}</p>` : ""}<h3>Funding plan</h3><p>${money(Number(d.amount) || 0)} for ${esc(d.purpose.toLowerCase())}</p><p class="white-space">${esc(d.spending_plan)}</p>${targets.length ? ledger(targets) : ""}<h3>Opening pages</h3><p class="white-space reading-excerpt">${esc(d.sample_text || "A chapter excerpt will appear here.")}</p></article>`;
  }
  function eventList(id) {
    const rows = history.get(id) || [];
    return `<section class="desk-section" data-application-history><h2>Application history</h2>${rows.length ? `<div class="record-list">${rows.map((e) => `<article><div><p class="genre">${date(e.happened_at)}</p><h3>${esc(status(e.status))}</h3>${e.note ? `<p>${esc(e.note)}</p>` : ""}</div></article>`).join("")}</div>` : `<p class="muted">${loading ? "Loading history…" : esc(loadMessage || "Status changes and editorial notes appear here.")}</p>`}</section>`;
  }
  function application(id = "new") {
    if (!s.user) return gate("apply", true);
    const a = s.applications.find((b) => b.id === id);
    if (id !== "new" && !a)
      return layout(
        top("Writer’s desk", s.busy ? "Loading application" : "Application unavailable") +
          errorBox() +
          '<a class="text-link" href="#account">Back to your desk</a>',
      );
    const editable = !a || ["draft", "changes_requested"].includes(a.status);
    const title = a?.title || "A new manuscript";
    const intro = editable
      ? "Save your draft as you work. You choose when the approved pages go public."
      : "Read the editorial notes and manage publication.";
    return layout(
      top(a ? status(a.status) : "Author application", title, intro) +
        errorBox() +
        (editable ? fieldsForm(id) : proof(a)) +
        (a
          ? `<section class="desk-section"><h2>Campaign controls</h2><form data-work-form="status" data-id="${a.id}"><div class="actions">
      ${["approved", "paused"].includes(a.status) ? '<label class="check-field"><input type="checkbox" name="publishConsent"><span>I authorize Prologue to make my pen name, bio, work details, funding goals, timeline and opening pages public.</span></label>' + action("Publish campaign", "published", "primary") : ""}
      ${a.status === "published" ? action("Pause public campaign", "paused") + '<a class="text-link" href="#work/' + a.id + '">View public page</a>' : ""}
      ${["draft", "submitted", "in_review", "changes_requested", "approved", "paused"].includes(a.status) ? action("Withdraw application", "withdrawn") : ""}</div>${formNote()}</form>
      ${["approved", "published", "paused"].includes(a.status) ? `<div class="payout-panel"><h3>Author payouts</h3><p>Stripe collects identity and bank details in its own onboarding form.</p><div class="actions"><button data-work="onboard" class="button secondary">Set up payouts</button><button data-work="payout-status" class="text-link">Check connection</button></div>${formNote()}</div>` : ""}</section>${["approved", "published", "paused"].includes(a.status) ? timelineForm(a) : ""}
      ${a.status === "published" ? `<section class="desk-section"><h2>Publish the next chapter</h2><form data-work-form="chapter" data-id="${a.id}"><label class="field"><span>Chapter title</span><input name="title" required maxlength="120"></label><label class="field"><span>Chapter text</span><textarea name="body" required maxlength="25000" rows="8"></textarea></label><p class="fine">These pages will be public under your pen name.</p><button class="button primary">Publish chapter</button>${formNote()}</form></section><section class="desk-section"><h2>Post a writer update</h2><form data-work-form="update" data-id="${a.id}"><label class="field"><span>Headline</span><input name="title" required maxlength="120"></label><label class="field"><span>Public update</span><textarea name="body" required maxlength="3000" rows="3"></textarea></label><button class="button primary">Publish update</button>${formNote()}</form></section>` : ""}${eventList(a.id)}`
          : ""),
    );
  }
  function support() {
    const email = prologueConfig.contactEmail;
    const contact = email
      ? `<p>For email support, write to <a class="text-link" href="mailto:${encodeURIComponent(email)}">${esc(email)}</a>.</p>`
      : "";
    if (!s.user)
      return layout(
        top(
          "Reader services",
          "Help & contact",
          "For a campaign question, payment problem, copyright claim or privacy request, send a private message to Prologue.",
        ) +
          `<p>Sign in with your email to send a request and read the reply. For a card charge you don’t recognize, contact your card issuer promptly.</p>${contact}<div class="closing-links"><a class="button primary" href="#account/sign-in/support">Sign in for help</a><a class="text-link" href="#account/join/support">Create an account</a></div>`,
      );
    return layout(
      top(
        "Reader services",
        "Help & contact",
        "Messages go to the Prologue review desk. Replies appear here. For a payment question, include the receipt reference only.",
      ) +
        errorBox() +
        `<form data-work-form="request" class="support-form"><label class="field"><span>Subject</span>${select("topic", ["Account help", "Data access or correction", "Deletion request", "Rights or attribution", "Payment or refund", "Author funding"], "Account help")}</label><label class="field"><span>Message</span><textarea name="message" required maxlength="2400" rows="4"></textarea></label><button class="button primary">Send private request</button>${formNote()}</form><section class="desk-section"><h2>Your requests</h2>${s.requests.length ? s.requests.map((r) => `<article class="correspondence"><p class="genre">${date(r.created_at)} · ${r.reply ? "Answered" : "Open"}</p><h3>${esc(r.topic)}</h3><p>${esc(r.message)}</p>${r.reply ? `<p><strong>Prologue replied</strong> · ${date(r.replied_at)}</p><p>${esc(r.reply)}</p>` : ""}</article>`).join("") : '<p class="muted">Your correspondence will appear here.</p>'}</section>`,
    );
  }
  function reviewer(id) {
    if (!s.user) return gate("account");
    if (!s.reviewer)
      return layout(
        top("Editorial desk", s.busy ? "Checking your account" : "Review access required") + errorBox(),
      );
    if (loading || loadMessage)
      return layout(
        top("Editorial desk", loading ? "Loading review desk" : "Review desk unavailable") +
          `<p>${esc(loadMessage)}</p><button class="text-link" data-work="reload">Reload</button>`,
      );
    if (!id)
      return layout(
        top("Editorial desk", "Review queue") +
          `<div class="record-list">${review.applications.map((a) => `<article><div><p class="genre">${esc(status(a.status))}</p><h3><a href="#review/${a.id}">${esc(a.title)}</a></h3><p>${esc(a.pen_name)} · ${money(a.amount)}</p></div></article>`).join("") || "<p>No applications are waiting.</p>"}</div><section class="desk-section"><h2>Open requests</h2>${review.requests.map((r) => `<form class="correspondence" data-work-form="reply" data-id="${r.id}"><h3>${esc(r.topic)}</h3><p>${esc(r.message)}</p><label class="field"><span>Private reply</span><textarea name="reply" required maxlength="2400" rows="3"></textarea></label><button class="button secondary">Send reply</button>${formNote()}</form>`).join("") || "<p>No open requests.</p>"}</section>`,
      );
    const a = reviewing;
    if (!a || a.id !== id) return layout(top("Editorial desk", "Loading application"));
    const opts =
      a.status === "submitted"
        ? [
            ["Begin review", "in_review"],
            ["Request revisions", "changes_requested"],
            ["Approve", "approved"],
            ["Decline", "declined"],
          ]
        : a.status === "in_review"
          ? [
              ["Request revisions", "changes_requested"],
              ["Approve", "approved"],
              ["Decline", "declined"],
            ]
          : ["published", "approved", "paused"].includes(a.status)
            ? [["Reopen review", "in_review"]]
            : [];
    return layout(
      top("Editorial desk", a.title, status(a.status)) +
        proof(a) +
        `<form data-work-form="review" data-id="${a.id}"><label class="field"><span>Note to the writer</span><textarea name="note" maxlength="2400"></textarea></label><div class="actions">${opts.map(([label, next]) => action(label, next)).join("")}</div>${formNote()}</form>${eventList(id)}<a class="text-link" href="#review">Back to queue</a>`,
    );
  }
  function receiptPage(id) {
    if (!receipt)
      return layout(
        top(
          "Donation receipt",
          loading ? "Checking your gift" : "Receipt unavailable",
          loadMessage || "Check the receipt link from checkout.",
        ) + '<button class="button secondary" data-work="reload">Check again</button>',
      );
    const d = receipt;
    const labels = {
      pending: "Awaiting confirmation",
      paid: "Donation confirmed",
      partly_refunded: "Partially refunded",
      refunded: "Donation refunded",
      disputed: "Payment under review",
      expired: "Checkout expired",
    };
    return layout(
      top(
        d.live ? "Donation receipt" : "Test receipt",
        labels[d.status] || "Donation status",
        d.status === "pending"
          ? "Stripe has not yet confirmed this gift. Return to this link or check again."
          : `For ${d.pen_name}’s ${d.title}.`,
      ) +
        ledger([
          ["Gift amount", money(d.amount_cents / 100)],
          ["Refunded", money(d.refunded_cents / 100)],
          ["Recipient", d.pen_name],
          ["Receipt reference", id],
        ]) +
        '<div class="actions"><button class="button secondary" data-work="reload">Refresh receipt</button><a class="text-link" href="#support">Ask about this payment</a></div>',
    );
  }
  async function enter(route) {
    const [page, id, token] = route;
    const current = ++ticket;
    loading = false;
    loadMessage = "";
    reviewing = null;
    receipt = null;
    const historyRoute = page === "apply" && s.applications.some((a) => a.id === id);
    if (!(page === "review" && s.reviewer) && !historyRoute && page !== "receipt") return;
    loading = true;
    try {
      if (page === "receipt") {
        const result = await cloud.receipt(id, token);
        if (current === ticket) receipt = result;
      } else if (page === "review" && !id) {
        const result = await cloud.reviewQueue();
        if (current === ticket) review = result;
      } else {
        const [events, entry] = await Promise.all([
          cloud.events(id),
          page === "review" ? cloud.readApplication(id) : null,
        ]);
        if (current === ticket) {
          history.set(id, events);
          reviewing = entry;
        }
      }
    } catch (e) {
      if (current === ticket) loadMessage = cloud.errorText(e);
    } finally {
      if (current === ticket) {
        loading = false;
        const historyPanel = historyRoute && document.querySelector("[data-application-history]");
        if (historyPanel) historyPanel.outerHTML = eventList(id);
        else render(false);
      }
    }
  }
  function updateInput(field) {
    const form = field.closest('[data-work-form="application"]');
    if (!form || !Object.hasOwn(blank, field.name)) return;
    const m = model(form.dataset.id);
    m.fields[field.name] = field.value;
    m.dirty = true;
    const fieldProof = document.querySelector(`[data-proof="${field.name}"]`);
    if (fieldProof)
      fieldProof.textContent = field.name === "amount" ? money(Number(field.value) || 0) : field.value;
  }
  function message(scope, text) {
    const note = scope.querySelector("[data-form-message]");
    if (note) note.textContent = text;
  }
  async function submit(form, button) {
    const name = form.dataset.workForm,
      id = form.dataset.id,
      owner = s.user?.id;
    if (!name || form.dataset.busy === "true") return;
    const f = new FormData(form);
    const val = (name) => String(f.get(name) || "").trim();
    const operation = button?.value || "";
    form.dataset.busy = "true";
    if (button) button.disabled = true;
    message(form, "Working…");
    try {
      if (name === "auth") {
        await cloud.signIn(val("email"), form.dataset.join === "true", form.dataset.next);
        message(form, "Check your email for the link. Use this browser to open it.");
      } else if (name === "application") {
        const m = model(id);
        for (const k of Object.keys(blank)) m.fields[k] = val(k);
        const send = operation === "submit";
        const required = [
          "title",
          "pen_name",
          "genre",
          "work_form",
          "stage",
          "purpose",
          "amount",
          "pitch",
          "spending_plan",
          "sample_text",
        ];
        if (send && (!f.has("consent") || required.some((k) => !m.fields[k])))
          throw new Error("Complete each field and confirm the author terms before submitting.");
        if (send && m.fields.publication_goal_name && !m.fields.publication_goal)
          throw new Error("Add an amount to the named publication goal.");
        const row = await cloud.saveApplication(
          m.id,
          m.revision,
          {
            ...m.fields,
            ...scheduleValues(val),
            publication_goal: Number(m.fields.publication_goal) || null,
            amount: m.fields.amount ? Number(m.fields.amount) : null,
          },
          send,
          f.has("consent"),
        );
        if (s.user?.id !== owner) return;
        edits.delete(id);
        edits.delete(row.id);
        announce(send ? "Sent to the editorial desk." : "Private draft saved.");
        if (location.hash === "#apply/" + row.id) {
          render(false);
          void enter(["apply", row.id]);
        } else location.hash = "#apply/" + row.id;
      } else if (name === "timeline") {
        const dates = scheduleValues(val);
        const row = await cloud.setTimeline(
          id,
          Number(form.dataset.revision),
          val("timeline_stage") || null,
          dates.funding_target_on,
          dates.publication_month,
        );
        if (s.user?.id !== owner) return;
        form.dataset.revision = row.timeline_revision;
        const sheet = form.closest(".workspace")?.querySelector(".proof-sheet");
        if (sheet) sheet.outerHTML = proof(row);
        await cloud.catalog();
        message(form, row.status === "published" ? "Your timeline is public." : "Timeline saved.");
      } else if (name === "status" || name === "review") {
        const row = name === "review" ? reviewing : s.applications.find((a) => a.id === id);
        if (operation === "published" && !f.has("publishConsent"))
          throw new Error("Confirm which fields you want to publish.");
        if (operation === "withdrawn" && !window.confirm("Withdraw this application from consideration?")) {
          message(form, "");
          return;
        }
        await cloud.transition(row, operation, val("note"));
        edits.delete(id);
        await cloud.catalog();
        announce("Status updated.");
        render(false);
        void enter(location.hash.slice(1).split("/"));
      } else if (name === "request") {
        requestId ||= newId();
        await cloud.sendRequest(requestId, val("topic"), val("message"));
        requestId = null;
        render(false);
        announce("Request sent. Replies will appear here.");
      } else if (name === "reply") {
        await cloud.reply(id, val("reply"));
        await enter(["review"]);
        announce("Reply sent.");
      } else if (name === "update" || name === "chapter") {
        form.dataset.attempt ||= newId();
        await cloud.postUpdate(form.dataset.attempt, id, val("title"), val("body"), name);
        if (name === "chapter") await cloud.catalog();
        delete form.dataset.attempt;
        form.reset();
        message(form, name === "chapter" ? "Your chapter is public." : "Your update is public.");
        if (name === "chapter") {
          const link = document.createElement("a");
          link.className = "text-link";
          link.href = "#work/" + id + "/chapters";
          link.textContent = "Open the chapter list";
          form.querySelector("[data-form-message]").append(" ", link);
        }
      }
    } catch (e) {
      message(form, cloud.errorText(e));
      if (
        (name === "application" || name === "timeline") &&
        /changed|closed for edits/.test(e.message || "")
      ) {
        const reload = document.createElement("button");
        reload.type = "button";
        reload.className = "text-link";
        reload.dataset.work = name === "timeline" ? "retry" : "reload-draft";
        reload.textContent = "Reload the saved copy";
        form.querySelector("[data-form-message]")?.append(" ", reload);
      }
    } finally {
      delete form.dataset.busy;
      if (button) button.disabled = false;
    }
  }
  async function click(el) {
    const work = el.dataset.work,
      holder = el.closest(".payout-panel,.paper-panel") || el.parentElement;
    el.disabled = true;
    try {
      if (work === "sign-out") {
        await cloud.signOut();
        location.hash = "#account";
        render(false);
      }
      if (work === "retry") {
        await cloud.refresh();
        render(false);
        void enter(location.hash.slice(1).split("/"));
      }
      if (work === "reload-draft") {
        const form = el.closest("form"),
          key = form.dataset.id,
          savedId = model(key).id;
        await cloud.refresh();
        if (s.error) throw new Error(s.error);
        edits.delete(key);
        edits.delete(savedId);
        if (s.applications.some((row) => row.id === savedId) && location.hash !== "#apply/" + savedId) {
          location.hash = "#apply/" + savedId;
        } else {
          void enter(location.hash.slice(1).split("/"));
          render(false);
        }
      }
      if (work === "reload") {
        await enter(location.hash.slice(1).split("/"));
      }
      if (work === "onboard" || work === "payout-status") {
        const r = await cloud.payment({ action: work });
        if (r.url) {
          location.assign(r.url);
          return;
        }
        message(
          holder,
          r.ready
            ? "The connected account can receive payments."
            : "Payout setup is incomplete. Use Set up payouts to continue.",
        );
      }
    } catch (e) {
      const msg = cloud.errorText(e);
      message(holder, msg);
      announce(msg);
    } finally {
      el.disabled = false;
    }
  }
  return {
    account,
    application,
    reviewer,
    receiptPage,
    support,
    gate,
    enter,
    clearSession,
    updateInput,
    submit,
    click,
    date,
  };
}
