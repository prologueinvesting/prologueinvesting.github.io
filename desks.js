"use strict";

function prologueWorkspaces({ cloud, esc, icon, money, ledger, announce, render, legacyDraft }) {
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
  const purposes = ["Writing time", "Editing", "Research", "Access and care"];
  const blank = {
    title: "",
    pen_name: "",
    bio: "",
    genre: "",
    stage: stages[0],
    purpose: purposes[0],
    amount: "",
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
    `<header class="page-heading"><p class="overline ruled-label">${esc(label)}</p><h1>${esc(title)}</h1>${intro ? `<p>${esc(intro)}</p>` : ""}</header>`;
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
    for (const key of edits.keys()) if (key !== "example") edits.delete(key);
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
        top(
          "Private workspace",
          mode,
          "Open Prologue over HTTP or HTTPS to use an account. You can read the sample manuscripts from this file.",
        ) +
          `<div class="actions"><a class="button primary" href="http://127.0.0.1:8396/#${next}">Open local web preview</a><a class="text-link" href="#apply/example">Try the sample form</a></div>`,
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
        `<div class="account-tools"><a class="button primary" href="#apply/new">Start a campaign</a><a class="button secondary" href="#shelf">My shelf</a><a class="text-link" href="#support">Help &amp; requests</a>${s.reviewer ? '<a class="text-link" href="#review">Editorial review</a>' : ""}<button class="text-link" data-work="sign-out">Sign out</button></div>${errorBox()}${s.busy ? '<p class="inline-note" role="status">Loading your workspace…</p>' : ""}
      <section class="desk-section"><h2>My campaigns</h2>${s.applications.length ? `<div class="record-list">${s.applications.map((a) => `<article><div><p class="genre">${esc(status(a.status))}</p><h3><a href="#apply/${a.id}">${esc(a.title || "Untitled manuscript")}</a></h3><p>${esc(a.purpose)} · Updated ${date(a.updated_at)}</p></div><a class="text-link" href="#apply/${a.id}">Open</a></article>`).join("")}</div>` : !s.busy && !s.error ? '<p class="muted">Your private drafts and submitted campaigns will appear here.</p>' : ""}</section>
      <section class="desk-section"><h2>My donations</h2>${s.donations.length ? `<div class="record-list">${s.donations.map((g) => `<article><div><h3>${esc(g.title)}</h3><a class="text-link" href="#receipt/${g.id}/${g.receipt_token}">View receipt</a><p>To ${esc(g.pen_name)} · ${date(g.created_at)} · ${esc(g.status.replaceAll("_", " "))}</p></div><span>${g.live ? "" : "Test · "}${money(g.amount_cents / 100)}${g.refunded_cents ? `<br><small>${money(g.refunded_cents / 100)} refunded</small>` : ""}</span></article>`).join("")}</div>` : !s.busy && !s.error ? '<p class="muted">Confirmed donations made while signed in appear here. Guest donors can use their checkout receipt.</p>' : ""}</section>
      ${["payout", "reconnect"].includes(route[1]) ? `<section class="paper-panel"><h2>Payout setup</h2><p>Check your connection after returning from Stripe. If an onboarding link expired, request another one.</p><div class="actions"><button class="button primary" data-work="payout-status">Check payout status</button><button class="button secondary" data-work="onboard">Continue setup</button></div>${formNote()}</section>` : ""}`,
    );
  }
  function model(id) {
    const key = id || "new";
    if (edits.has(key)) return edits.get(key);
    const row = s.applications.find((a) => a.id === id);
    let fields = { ...blank };
    if (row) for (const k of Object.keys(blank)) fields[k] = row[k] ?? "";
    if (id === "example") {
      const d = legacyDraft();
      fields = {
        title: d.title,
        pen_name: d.author,
        bio: "",
        genre: d.genre,
        stage: "Working draft",
        purpose: "Editing",
        amount: d.budget,
        pitch: d.pitch,
        spending_plan: d.plan,
        sample_text:
          d.chapter ||
          readingSamples["salt-orchard"].parts[0].paragraphs[0] +
            "\n\nPractice excerpt from The Country of the Pointed Firs by Sarah Orne Jewett (public domain).",
      };
    }
    const m = {
      id: row?.id || (id === "example" ? "example" : newId()),
      revision: row?.revision || 0,
      fields,
      dirty: false,
    };
    edits.set(key, m);
    return m;
  }
  function fieldsForm(id) {
    const m = model(id),
      d = m.fields,
      example = id === "example";
    return `<div class="writer-layout"><form data-work-form="application" data-id="${esc(id)}">
      <fieldset><legend>The manuscript</legend><div class="field-pair"><label class="field"><span>Working title</span><input name="title" maxlength="120" value="${esc(d.title)}"></label><label class="field"><span>Public pen name</span><input name="pen_name" maxlength="90" value="${esc(d.pen_name)}"></label></div>
      <div class="field-pair"><label class="field"><span>Genre</span><input name="genre" maxlength="80" value="${esc(d.genre)}" placeholder="e.g. Literary fiction"></label><label class="field"><span>Draft stage</span>${select("stage", stages, d.stage)}</label></div>
      <label class="field"><span>Short author bio <small>Optional</small></span><textarea name="bio" maxlength="700" rows="2">${esc(d.bio)}</textarea></label><label class="field"><span>About the book</span><textarea name="pitch" maxlength="1800" rows="3">${esc(d.pitch)}</textarea></label>
      <label class="field"><span>Chapter excerpt</span><textarea name="sample_text" maxlength="25000" rows="6" placeholder="Paste the pages you would like readers to see.">${esc(d.sample_text)}</textarea></label></fieldset>
      <fieldset><legend>The request</legend><div class="field-pair"><label class="field"><span>Goal in US dollars</span><input name="amount" type="number" min="1" max="1000000" step="1" value="${esc(d.amount)}"></label><label class="field"><span>Main expense</span>${select("purpose", purposes, d.purpose)}</label></div>
      <label class="field"><span>What would donations pay for?</span><textarea name="spending_plan" maxlength="2400" rows="4">${esc(d.spending_plan)}</textarea></label><p class="fine">Rent, care, research, and editing can all go in the plan. Leave out personal addresses and bank details.</p></fieldset>
      ${example ? "" : `<label class="check-field"><input type="checkbox" name="consent"><span>I am 18 or older, wrote this work or hold the necessary permissions, and authorize private review under the <a class="text-link" href="./legal.html#authors" target="_blank" rel="noopener">author terms</a>. I decide separately whether to publish.</span></label>`}
      <div class="actions">${example ? '<button class="button primary" type="submit" value="preview">Preview sample campaign</button>' : '<button class="button secondary" type="submit" value="save">Save private draft</button><button class="button primary" type="submit" value="submit">Submit for review</button>'}</div>${formNote()}</form>
      <aside class="campaign-proof"><p class="overline">${example ? "Sample campaign" : "Private proof"}</p><div class="proof-rule"></div><p class="genre" data-proof="genre">${esc(d.genre || "Manuscript")}</p><h2 data-proof="title">${esc(d.title || "Untitled manuscript")}</h2><p class="author-line">by <span data-proof="pen_name">${esc(d.pen_name || "the writer")}</span></p><p class="proof-pitch" data-proof="pitch">${esc(d.pitch || "Your description appears here.")}</p><dl class="ledger"><div><dt>Funding goal</dt><dd data-proof="amount">${money(Number(d.amount) || 0)}</dd></div><div><dt>Main expense</dt><dd data-proof="purpose">${esc(d.purpose)}</dd></div></dl><p class="fine">${example ? "Practice form. No application is sent." : "Only submitted applications reach the editorial desk."}</p></aside></div>`;
  }
  function proof(d) {
    return `<article class="proof-sheet"><p class="genre">${esc(d.genre)} · ${esc(d.stage)}</p><h2>${esc(d.title || "Untitled manuscript")}</h2><p class="author-line">by ${esc(d.pen_name || "the writer")}</p><p class="white-space">${esc(d.pitch)}</p>${d.bio ? `<h3>About the author</h3><p>${esc(d.bio)}</p>` : ""}<h3>Funding plan</h3><p>${money(Number(d.amount) || 0)} for ${esc(d.purpose.toLowerCase())}</p><p class="white-space">${esc(d.spending_plan)}</p><h3>Public excerpt</h3><p class="white-space reading-excerpt">${esc(d.sample_text || "A chapter excerpt will appear here.")}</p></article>`;
  }
  function eventList(id) {
    const rows = history.get(id) || [];
    return `<section class="desk-section" data-application-history><h2>Application history</h2>${rows.length ? `<div class="record-list">${rows.map((e) => `<article><div><p class="genre">${date(e.happened_at)}</p><h3>${esc(status(e.status))}</h3>${e.note ? `<p>${esc(e.note)}</p>` : ""}</div></article>`).join("")}</div>` : `<p class="muted">${loading ? "Loading history…" : esc(loadMessage || "Status changes and editorial notes appear here.")}</p>`}</section>`;
  }
  let practiceNote = "";
  function sampleDesk(step) {
    const draft = model("example").fields;
    if (step === "preview")
      return layout(
        top("Practice form", "Campaign proof") +
          proof(draft) +
          '<div class="closing-links"><a class="button primary" href="#apply/example/review">Try the editorial review</a><a class="text-link" href="#apply/example">Edit sample</a></div>',
      );
    if (step === "review")
      return layout(
        top(
          "Practice review",
          "At the editorial desk",
          "Read the spending plan and leave a note for the writer. This example stays in this tab.",
        ) +
          `<div class="writer-layout">${proof(draft)}<form class="paper-panel" data-work-form="sample-review"><p class="overline">Editorial decision</p><h2>Reply to the writer</h2><label class="field"><span>Editorial note</span><textarea name="note" rows="4" maxlength="2400" placeholder="What would you like the writer to know?">${esc(practiceNote)}</textarea></label><div class="closing-links">${action("Approve sample", "approve", "primary")}${action("Request a revision", "revise")}</div>${formNote()}</form></div>`,
      );
    if (step === "approved")
      return layout(
        top(
          "Practice author desk",
          "Your sample was approved",
          "In a real campaign, the writer chooses when the excerpt and spending plan become public.",
        ) +
          `<div class="proof-sheet"><p class="genre">Note from the desk</p><h2>${esc(draft.title || "Untitled manuscript")}</h2><p class="white-space">${esc(practiceNote || "The manuscript and funding plan are ready for your final read.")}</p></div><form class="sample-permission" data-work-form="sample-publish"><label class="check-field"><input type="checkbox" required><span>I’ve checked the pen name, excerpt and budget in this sample.</span></label><button class="button primary">Preview the published page</button></form>`,
      );
    return layout(
      top(
        "Published page preview",
        draft.title || "Untitled manuscript",
        "Only you can see this practice copy.",
      ) +
        `<div class="detail-columns">${proof(draft)}<aside class="funding-box"><p class="overline">Sample funding plan</p><h2>${money(Number(draft.amount) || 0)} goal</h2><p>${esc(draft.pen_name || "The writer")} is seeking help with ${esc(draft.purpose.toLowerCase())}.</p><p class="inline-note">Try a practice gift on one of the example campaigns.</p><a class="button secondary full" href="#book/salt-orchard/funding">Open a sample donation campaign</a></aside></div><div class="closing-links"><a class="button primary" href="#apply/new">Start a real application</a><a class="text-link" href="#apply/example">Return to the sample form</a></div>`,
    );
  }
  function application(id = "new", sub) {
    if (id !== "example" && !s.user) return gate("apply", true);
    if (id === "example" && ["preview", "review", "approved", "published"].includes(sub))
      return sampleDesk(sub);
    const a = s.applications.find((b) => b.id === id);
    if (!["new", "example"].includes(id) && !a)
      return layout(
        top("Writer’s desk", s.busy ? "Loading application" : "Application unavailable") +
          errorBox() +
          '<a class="text-link" href="#account">Back to your desk</a>',
      );
    const editable = !a || ["draft", "changes_requested"].includes(a.status);
    const title = id === "example" ? "Try a campaign" : a?.title || "A new campaign";
    const intro =
      id === "example"
        ? "Edit this fictional example to see what readers would see."
        : editable
          ? "Save a draft at any point. The review copy stays private until you approve publication."
          : "Read your proof, check its status and see the latest note from the editorial desk.";
    return layout(
      top(a ? status(a.status) : "The writer’s desk", title, intro) +
        (id !== "example" ? errorBox() : "") +
        (id === "example" && practiceNote
          ? `<p class="service-note"><strong>Sample editorial note</strong><br>${esc(practiceNote)}</p>`
          : "") +
        (editable ? fieldsForm(id) : proof(a)) +
        (a
          ? `<section class="desk-section"><h2>Campaign controls</h2><form data-work-form="status" data-id="${a.id}"><div class="actions">
      ${["approved", "paused"].includes(a.status) ? '<label class="check-field"><input type="checkbox" name="publishConsent"><span>I authorize Prologue to display the pen name, bio, manuscript details, budget and excerpt shown above.</span></label>' + action("Publish campaign", "published", "primary") : ""}
      ${a.status === "published" ? action("Pause public campaign", "paused") + '<a class="text-link" href="#book/' + a.id + '">View public page</a>' : ""}
      ${["draft", "submitted", "in_review", "changes_requested", "approved", "paused"].includes(a.status) ? action("Withdraw application", "withdrawn") : ""}</div>${formNote()}</form>
      ${["approved", "published", "paused"].includes(a.status) ? `<div class="payout-panel"><h3>Author payouts</h3><p>Stripe collects identity and bank details in its own onboarding form.</p><div class="actions"><button data-work="onboard" class="button secondary">Set up payouts</button><button data-work="payout-status" class="text-link">Check connection</button></div>${formNote()}</div>` : ""}</section>
      ${a.status === "published" ? `<section class="desk-section"><h2>Post a writer update</h2><form data-work-form="update" data-id="${a.id}"><label class="field"><span>Headline</span><input name="title" required maxlength="120"></label><label class="field"><span>Public update</span><textarea name="body" required maxlength="3000" rows="3"></textarea></label><button class="button primary">Publish update</button>${formNote()}</form></section>` : ""}${eventList(a.id)}`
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
      } else if (name === "sample-review") {
        if (operation === "revise" && !val("note"))
          throw new Error("Add a note so the writer knows what to revise.");
        practiceNote = val("note");
        location.hash = operation === "revise" ? "#apply/example" : "#apply/example/approved";
      } else if (name === "sample-publish") {
        location.hash = "#apply/example/published";
      } else if (name === "application") {
        const m = model(id);
        for (const k of Object.keys(blank)) m.fields[k] = val(k);
        if (id === "example") {
          location.hash = "#apply/example/preview";
          return;
        }
        const send = operation === "submit";
        if (send && (!f.has("consent") || Object.keys(blank).some((k) => k !== "bio" && !m.fields[k])))
          throw new Error("Complete each field and confirm the author terms before submitting.");
        const row = await cloud.saveApplication(
          m.id,
          m.revision,
          { ...m.fields, amount: m.fields.amount ? Number(m.fields.amount) : null },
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
      } else if (name === "update") {
        form.dataset.attempt ||= newId();
        await cloud.postUpdate(form.dataset.attempt, id, val("title"), val("body"));
        delete form.dataset.attempt;
        form.reset();
        message(form, "Your update is public.");
      }
    } catch (e) {
      message(form, cloud.errorText(e));
      if (name === "application" && /changed|closed for edits/.test(e.message || "")) {
        const reload = document.createElement("button");
        reload.type = "button";
        reload.className = "text-link";
        reload.dataset.work = "reload-draft";
        reload.textContent = "Discard these edits and reload the saved copy";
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
