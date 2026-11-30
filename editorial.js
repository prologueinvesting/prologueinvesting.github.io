"use strict";

function prologueEditorial({ esc, icon, ledger, money }) {
  const notes = [
    {
      id: "an-editors-estimate",
      kind: "Editing",
      title: "Reading an editor’s estimate",
      deck: "What a writer can learn from a quote before handing over a draft.",
      art: "salt-orchard",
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
          "In our Salt Orchard example, a developmental edit and a line edit happen in separate passes. Part of the budget covers rent while Mara works through the first set of notes. An estimate pays for someone’s time. It cannot promise an agent or a publishing contract.",
        ],
      ],
      link: ["See The Salt Orchard’s budget", "#book/salt-orchard/funding"],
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
          "In a fictional $1,200 plan, $800 covers part of one month’s rent, $250 covers childcare on two writing days, and $150 covers train fares. A reader can see why those expenses belong together. There is no need to publish a lease, home address, or a child’s name.",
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
          "The donation form names the writer, the currency and the amount. A live contribution is a one-time gift to the author. A sample campaign has a practice form and never opens a payment page.",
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
          "A new application starts as a draft. When the writer sends it for review, the editorial team can read the sample, the budget and the request. The writer can use a pen name. Account email addresses stay out of the public directory.",
        ],
        [
          "The public excerpt",
          "After approval the writer chooses whether to publish the campaign. The public page shows the pen name, manuscript details, excerpt, purpose and spending plan. Read the proof before publishing, especially if the work mentions another person.",
        ],
        [
          "The rest of the manuscript",
          "The writer keeps the copyright and decides what to revise. Permission to display the chosen sample is limited to running the campaign. Before submitting a translation, illustration or collaboration, the writer needs permission from the people who hold the applicable rights.",
        ],
      ],
      link: ["Read the author terms", "./legal.html#authors"],
    },
  ];
  function noteList(items = notes) {
    return items
      .map(
        (n) =>
          `<article><p class="genre">${n.kind}</p><h3><a href="#journal/${n.id}">${n.title}</a></h3><p>${n.deck}</p></article>`,
      )
      .join("");
  }
  function journal(id) {
    const n = notes.find((item) => item.id === id);
    if (!n)
      return `<div class="wrap inner-page"><header class="page-heading"><p class="overline ruled-label">Prologue journal</p><h1>Field notes</h1><p>Short guides to writing expenses, giving and the work that happens between drafts.</p></header><div class="journal-grid">${notes.map((v) => `<article><a href="#journal/${v.id}" aria-label="${v.title}"><img src="./assets/art/${v.art}.webp" alt="" width="720" height="480"></a><p class="genre">${v.kind}</p><h2><a href="#journal/${v.id}">${v.title}</a></h2><p>${v.deck}</p></article>`).join("")}</div></div>`;
    return `<div class="wrap inner-page"><nav class="crumb"><a href="#journal">Field notes</a><span>/</span><span>${n.kind}</span></nav><article class="feature-article"><p class="overline ruled-label">${n.kind}</p><h1>${n.title}</h1><p class="article-deck">${n.deck}</p><img class="journal-plate" src="./assets/art/${n.art}.webp" alt="" width="960" height="640">${n.sections.map(([h, p]) => `<section><h2>${h}</h2><p>${p}</p></section>`).join("")}<a class="text-link" href="${n.link[1]}">${n.link[0]}</a></article></div>`;
  }
  function how() {
    const faq = [
      [
        "Can I help with a writer’s rent?",
        "Yes. A writer can include housing, childcare, travel, research or paid editing. Read their spending plan before you give. Prologue does not hold the money in an account earmarked for individual expenses.",
      ],
      [
        "What do I receive?",
        "You receive a record of your gift. Public chapters and writer updates are available to readers. Giving creates no entitlement to a book, a share of income, repayment or rights in the manuscript.",
      ],
      [
        "What if a writer misses the goal?",
        "The goal is a planning figure. A confirmed donation goes to the writer’s payment account even if the campaign falls short. A lower total may change the writer’s plan.",
      ],
      [
        "Can I get a refund?",
        "Report a duplicate or mistaken payment with the receipt reference. Refund requests are reviewed with the recipient and processor. If you see an unauthorized card charge, contact your card issuer promptly.",
      ],
      [
        "Can I deduct a donation?",
        "Gifts here go to individual authors. They do not qualify as U.S. federal charitable deductions. Keep the receipt for your records.",
      ],
      [
        "Why are some campaigns examples?",
        "The three founding examples show how a campaign reads. A practice receipt stays on your device. Only a published author campaign with an enabled payment account can open checkout.",
      ],
    ];
    return `<div class="wrap inner-page info-page"><div class="page-heading"><p class="overline ruled-label">How it works</p><h1>Giving to a writer</h1><p>A reader can cover a small part of a very ordinary bill. The writer decides what to do with that time.</p></div><div class="info-columns"><div class="process-list"><article><h2>Read the work</h2><p>Open a sample and get to know the writer. Every campaign names the person receiving the money and describes the stage their manuscript has reached.</p></article><article><h2>Read the budget</h2><p>Look at the goal, the proposed expenses and the updates. A first-time novelist may need a reader for the second draft. A poet may need train fare or a week off work.</p></article><article><h2>Choose a gift</h2><p>The form shows the total and Prologue’s 5% fee before opening checkout. The processor handles card details and pays the author through their connected account.</p></article><article><h2>Stay for the next draft</h2><p>Save a manuscript to your shelf and return to its updates. A campaign can close, a title can change, and a draft may never become a published book.</p></article></div><aside class="paper-panel"><p class="overline">A sample writer’s budget</p><h2>Two weeks at the desk</h2>${ledger(
      [
        ["Rent during revision", "$800"],
        ["Childcare", "$250"],
        ["Train fare", "$150"],
        ["Funding goal", "$1,200"],
      ],
      "total-last",
    )}<p class="fine">An illustrative budget. Each writer sets a goal and gives their own reasons.</p></aside></div><section class="questions"><h2>Reader questions</h2>${faq.map(([h, p]) => `<details><summary>${h}${icon("down", "chevron")}</summary><p>${p}</p></details>`).join("")}</section><div class="closing-links"><a class="button primary" href="#manuscripts">Explore manuscripts</a><a class="text-link" href="./legal.html#giving">Giving disclosures</a></div></div>`;
  }
  function writers() {
    return `<div class="wrap inner-page"><div class="writer-lead"><div><p class="overline ruled-label">The author program</p><h1>A place to start<br><em>your next draft.</em></h1><p>Apply with a chapter and a plan for what reader donations would pay for. First books and works in progress are welcome.</p><div class="actions"><a class="button primary" href="#apply">Start an application</a><a class="text-link" href="#apply/example">Try the sample form</a></div></div><img src="./assets/art/reading-table.webp" width="750" height="500" alt="An open book resting on two worn volumes."></div><div class="section-heading"><h2>From a few pages to a campaign</h2></div><div class="process-grid"><article><h3>Send a private draft</h3><p>Choose a pen name, paste a sample you have permission to share, and describe your next milestone. Name the expense and the amount you’re asking readers to help cover.</p></article><article><h3>Hear from the desk</h3><p>A reviewer reads the sample and checks the spending plan. You can follow the status in your account and revise an application if the editor has questions.</p></article><article><h3>Choose when to publish</h3><p>After approval, review the public proof and connect your payout account. You decide when the page goes public. You can pause it and post updates as the work changes.</p></article></div><div class="author-terms-note"><h2>Writing expenses count.</h2><p>An editorial estimate is useful. So is a clear account of what two weeks of rent or care would give you time to finish. Keep addresses, bank details and private family records out of your application.</p><a class="text-link" href="./legal.html#authors">Review the author terms</a></div></div>`;
  }
  return { journal, how, writers, homeNotes: () => noteList(notes.slice(0, 3)), notes };
}
