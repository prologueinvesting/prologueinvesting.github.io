"use strict";

function prologueEditorial({ icon, ledger }) {
  const notes = [
    {
      id: "an-editors-estimate",
      kind: "Editing",
      title: "Reading an editor’s estimate",
      deck: "What a writer can learn from a quote before handing over a draft.",
      art: "reading-table",
      sections: [
        [
          "Start with the pages",
          "A structural edit looks at how the book works as a whole. A reader might notice that a character vanishes for six chapters or that the ending depends on a scene the writer has cut. A copyedit comes later and deals with matters such as consistency, grammar and the spelling of names.",
        ],
        [
          "Put the quote beside the draft",
          "Ask which version the editor will read, what comes back, and whether a second conversation is included. A manuscript letter, comments on the pages and a follow-up call are three different pieces of work. A useful campaign budget names the one the author needs.",
        ],
        [
          "Leave time for the rewrite",
          "A developmental edit and a line edit usually happen in separate passes. Ask how long the editor expects you to spend on revisions before the second pass begins. If it means taking time off paid work, include that time in your budget.",
        ],
      ],
      link: ["Submission guidelines", "#writers"],
    },
    {
      id: "rent-and-writing-time",
      kind: "Writing life",
      title: "Putting rent in a writing budget",
      deck: "How to describe the time a gift would make possible without sharing private financial details.",
      art: "night-post",
      sections: [
        [
          "Name the work and the time",
          "A writer might need four Fridays away from a second job to revise a difficult opening. Another might need a week near an archive. Start with the work, then name the living expense that would make the time possible.",
        ],
        [
          "Show the arithmetic",
          "Give each expense an amount and a time period. If rent is shared, use the portion you pay. If childcare falls on two writing days, say so. Leave leases, home addresses and children’s names out of the public plan.",
        ],
        [
          "Keep readers in the loop",
          "A short note after the writing break can say what changed in the draft. If the dates move or the money needs to go toward a different expense, explain the change on the campaign. A reader gave to the writer and does not direct the revision.",
        ],
      ],
      link: ["Read about the author program", "#writers"],
    },
    {
      id: "where-a-gift-goes",
      kind: "Giving",
      title: "Where a reader’s gift goes",
      deck: "The writer, the receipt, the processing fee and the figure on the campaign page.",
      art: "reading-table",
      sections: [
        [
          "At checkout",
          "The donation form names the writer, the currency and the amount. Prologue shows its fee before you continue to Stripe. Keep the receipt link after checkout, especially if you give without signing in.",
        ],
        [
          "On the campaign page",
          "The total counts confirmed live donations after recorded refunds. Open checkout sessions, test payments and disputed gifts do not count. The figure is before Stripe processing and Prologue’s 5% platform fee. It can differ from the amount the writer receives.",
        ],
        [
          "After the payment",
          "The payment processor credits the author’s connected account and pays out according to its schedule. A review or bank delay can postpone the transfer. Keep the receipt if you need to ask about a duplicate charge or a refund.",
        ],
      ],
      link: ["Read the giving disclosures", "./legal.html#giving"],
    },
    {
      id: "sharing-a-first-chapter",
      kind: "Author rights",
      title: "Sharing a first chapter",
      deck: "Which parts of an application stay private and what a writer chooses to publish.",
      art: "glasshouse-ledger",
      sections: [
        [
          "The private read",
          "A new application starts as a draft. When the writer sends it for review, the editorial team can read the excerpt, the budget and the request. The writer can use a pen name. Account email addresses stay out of the public directory.",
        ],
        [
          "The public excerpt",
          "After approval the writer chooses whether to publish the campaign. The public page shows the pen name, manuscript details, excerpt, purpose and spending plan. Read the proof before publishing, especially if the work mentions another person.",
        ],
        [
          "The rest of the manuscript",
          "The writer keeps the copyright and decides what to revise. Permission to display the chosen excerpt is limited to running the campaign. Before submitting a translation, illustration or collaboration, the writer needs permission from the people who hold the applicable rights.",
        ],
      ],
      link: ["Read the author terms", "./legal.html#authors"],
    },
  ];
  const faq = [
    [
      "Can I help pay a writer’s rent?",
      "Yes. A writer can ask for help with living expenses, editing, research or childcare. Their campaign describes what they expect the money to cover.",
    ],
    [
      "How much reaches the writer?",
      "Prologue receives 5% of each gift. On $50, the writer’s share is $47.50 before Stripe processing. The donation form shows the breakdown before checkout.",
    ],
    [
      "Who owns the manuscript?",
      "The author keeps the copyright and decides what to publish. A gift carries no claim on future royalties or on the book itself.",
    ],
    [
      "What happens if the goal is missed?",
      "Confirmed gifts go to the writer’s payment account as they are received. The writer can update readers if their plans change.",
    ],
    [
      "How do I ask about a charge?",
      "Send the date, amount and receipt reference through Help & contact. For an unauthorized transaction, contact your card issuer promptly.",
    ],
    [
      "Can I deduct my gift?",
      "Personal gifts to individual authors do not qualify for a US federal charitable contribution deduction.",
    ],
  ];
  function questions(limit = faq.length) {
    return `<div class="questions">${faq
      .slice(0, limit)
      .map(([h, p]) => `<details><summary>${h}${icon("down", "chevron")}</summary><p>${p}</p></details>`)
      .join("")}</div>`;
  }
  function noteList(items, heading = "h2") {
    const [first, ...rest] = items;
    return `<div class="editorial-index"><article class="lead-story"><a class="story-plate" href="#journal/${first.id}" aria-label="${first.title}"><img src="./assets/art/${first.art}.webp" width="720" height="480" alt="" loading="lazy"></a><p class="catalog-meta">${first.kind}</p><${heading}><a href="#journal/${first.id}">${first.title}</a></${heading}><p>${first.deck}</p></article><div class="story-list">${rest.map((n) => `<article><p class="catalog-meta">${n.kind}</p><${heading}><a href="#journal/${n.id}">${n.title}</a></${heading}><p>${n.deck}</p></article>`).join("")}</div></div>`;
  }
  function journal(id) {
    const n = notes.find((item) => item.id === id);
    if (!n)
      return `<div class="wrap inner-page"><header class="page-heading"><h1>Field notes</h1><p>On editing, writing expenses and what it takes to finish a manuscript.</p></header>${noteList(notes)}</div>`;
    return `<div class="wrap inner-page"><nav class="crumb" aria-label="Breadcrumb"><a href="#journal">Field notes</a><span aria-hidden="true">/</span><span>${n.kind}</span></nav><article class="feature-article"><header><h1>${n.title}</h1><p class="article-deck">${n.deck}</p></header><img class="journal-plate" src="./assets/art/${n.art}.webp" alt="" width="960" height="640">${n.sections.map(([h, p]) => `<section><h2>${h}</h2><p>${p}</p></section>`).join("")}<a class="text-link" href="${n.link[1]}">${n.link[0]}</a></article></div>`;
  }
  function how() {
    return `<div class="wrap inner-page"><header class="page-heading"><h1>Giving to a writer</h1><p>Read the pages, meet the writer and decide whether to help with the next part of the work.</p></header>
      <div class="info-columns"><div class="process-list">
        <article><h2>Start with the manuscript</h2><p>Each work published on Prologue has a chapter list, a description and the stage of the draft. Read the opening for free and save the work to your shelf. Some writers publish on their own sites. Their reading links take you there.</p></article>
        <article><h2>Look at the funding plan</h2><p>The writer sets a goal and names the expenses behind it. That might mean a structural edit, several train journeys to an archive, or rent during a month of revision.</p></article>
        <article><h2>Make a gift</h2><p>On an open campaign, choose an amount and review the fee. Stripe handles checkout and credits the gift to the writer’s connected account. Keep the receipt for your records.</p></article>
      </div><aside class="fee-panel"><h2>On a $50 gift</h2>${ledger(
        [
          ["Your payment", "$50.00"],
          ["Prologue’s 5% fee", "$2.50"],
          ["Writer before processing", "$47.50"],
        ],
        "total-last",
      )}<p>Stripe’s processing fee varies by payment method and account.</p><a class="text-link" href="./legal.html#fees">Fees, payouts and refunds</a></aside></div>
      <section class="info-faq questions-grid"><h2>Reader questions</h2>${questions()}</section></div>`;
  }
  function writers() {
    return `<div class="writers-page"><div class="writer-opening"><div class="wrap writer-lead"><div><h1>For writers</h1><p>Share the opening of a novel or short story you’re writing. Ask readers for help with the work ahead, whether it’s paying an editor or covering rent while you revise.</p><a class="button primary" href="#apply">Start an application</a></div><img src="./assets/art/evening-library.webp" alt="An open manuscript on a wooden desk under a reading lamp." width="840" height="560"></div></div>
      <div class="wrap inner-page"><section class="guidelines"><h2>Submission guidelines</h2><div class="process-list">
        <article><h3>Send your pages</h3><p>Include a title, a pen name, a description of the work and opening pages of up to 25,000 characters. Submit human-written work that you own or have permission to share.</p></article>
        <article><h3>Tell us what you need</h3><p>Set a goal in US dollars. Describe the work you plan to finish and how the money would help. Personal addresses and bank information belong outside the manuscript.</p></article>
        <article><h3>Review the proof</h3><p>Save a private draft, then submit it to the editorial desk. After approval, you can connect a US payout account and choose when your page becomes public. Authors must be at least 18.</p></article>
      </div></section><section class="writer-rights"><h2>You keep the copyright.</h2><div><p>Choose your opening pages. Publish the next chapter, send readers a note or pause your campaign as the draft changes.</p><a class="text-link" href="./legal.html#authors">Read the author terms</a></div></section></div></div>`;
  }
  return { journal, how, writers, questions, homeNotes: () => noteList(notes.slice(0, 3), "h3"), notes };
}
