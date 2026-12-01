# Prologue

Prologue is opening a reading room for novels and short stories in progress. The public site currently accepts waitlist signups.

## The waitlist

The page asks for a name and email address. The Supabase function `prologue_join_waitlist` confirms a signup after it is stored. Each email address appears once, including when someone changes its capitalization or submits again. Browser clients can submit a signup. Only the operator can read the list.

For the hosted site, run the standalone [waitlist migration](supabase/migrations/20261130000400_waitlist.sql) in the project's [Supabase SQL Editor](https://supabase.com/dashboard/project/tugngfjgkomvtvabrikj/sql/new). The public project URL and publishable key are already in `config.js`. The dashboard's Table Editor lists signups in `public.prologue_waitlist`. The form collects the list for the launch announcement.

## Local preview

Run these commands from this directory with Node 22 or newer and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run check:public
pnpm run preview
```

Open the [local waitlist](http://127.0.0.1:8398/). The preview runs the same signup function against local PostgreSQL via PGlite. It saves local entries across restarts in `../.prologue-local/waitlist`, outside the public repository. Set `PROLOGUE_WAITLIST_DATA_DIR` to choose another private directory and `PROLOGUE_PREVIEW_PORT` to change the port. Serving the built files from an ordinary static host uses the Supabase project in `config.js`.

`pnpm run build` writes the waitlist and its assets to `dist/`. Branch-based GitHub Pages uses the exclusions in `_config.yml`. Previous reading links lead to the waitlist, and the previous legal URL leads to the waitlist privacy notice.

The site self-hosts TeX Gyre Bonum under the GUST Font License. Its four OpenType faces, licenses and source information are in [assets/bonum](assets/bonum/). [Font project](https://www.gust.org.pl/projects/e-foundry/tex-gyre/bonum).

## Reading-room source

The reading room's entry pages are preserved in `_reading-room/`. Their paths are relative to the site root for reopening later. The reading-room scripts, styles and Supabase migrations stay in the checkout. The two built-in stories credit Prologue and identify their AI origin. Author-published campaigns use a connected Stripe account.

## Public repository

`config.js` contains the Supabase project URL, intentionally public publishable key, terms version and public operator details. Access to database rows is enforced by PostgreSQL permissions and row-level security. The server functions and migrations contain source code and environment variable names.

Keep actual Stripe keys, webhook signing secrets, Supabase personal access tokens, service-role keys, database passwords and SMTP credentials in their respective dashboards or your OS credential store. Local secret files belong outside this project. The ignore file covers nested environment files, CLI state, common key files and generated build output. The static build includes only its listed public files. The GitHub Pages branch configuration excludes development and backend directories. Run `pnpm run check:public` before committing to scan Git-visible files for recognizable private keys and accidentally tracked ignored files.

GitHub Pages can host the waitlist from the public repository. Use a production host that permits a fee-earning donation platform for real checkouts. Keep the repository public if desired. [GitHub Pages usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Full reading-room setup

The project reference is `tugngfjgkomvtvabrikj`. Use the Supabase CLI under an account that manages that project. The browser key cannot install migrations or deploy functions.

```sh
supabase login
supabase link --project-ref tugngfjgkomvtvabrikj
supabase db push --dry-run
supabase db push
supabase functions deploy prologue-payments --project-ref tugngfjgkomvtvabrikj
supabase functions deploy prologue-stripe-events --project-ref tugngfjgkomvtvabrikj
```

The migrations are transactional. The payments migration starts payment mode at `off`. The serial works migration adds a novel or story designation, public chapters and bookmarks. The fiction catalog migration retires older built-in listings. Readers can remove old bookmarks, and author submissions keep their own records. The funding timeline migration adds optional target dates, author-reported progress and a second, reviewed publication budget. Confirmed live gifts fill the first budget before counting toward the second. Proposed budgets on the two Prologue titles are unfunded and do not accept gifts. The public campaign query exposes only fields approved for publication. Account email, application history, processor account IDs and private receipt tokens stay out of the catalog.

In Supabase Authentication, enable email sign-in, set the Site URL and allow the exact frontend callback addresses you serve, including any path. For a local preview allow `http://127.0.0.1:8396/` and, if used, `http://127.0.0.1:8396/index.html`. Prologue sends a PKCE magic link. Open it in the same browser that requested it. Configure a sender and custom SMTP for public accounts. Supabase’s default sender only delivers to project team addresses. [Email authentication](https://supabase.com/docs/guides/auth/auth-email-passwordless) and [SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp).

To appoint an editor, create their account normally. In the dashboard SQL editor, insert that user’s UUID into `public.prologue_reviewers(user_id)`. Review access cannot be granted by the browser. Staff can review submitted work and reply to private support messages. Authors decide separately when approved text goes public.

## Configure Stripe Connect

The integration uses US Standard connected accounts, direct charges, hosted Stripe Checkout and one-time USD gifts. The server computes the application fee in cents and checks it against the terms the reader saw. A $50 gift has a $2.50 platform fee. The author has $47.50 before Stripe processing. Stripe distinguishes approved crowdfunding platforms from ordinary donations, which it ties to a charitable purpose. Obtain confirmation that Prologue may collect personal gifts for writers, including rent without donor rewards, before enabling production. [Stripe crowdfunding FAQ](https://support.stripe.com/questions/prohibited-and-restricted-businesses-faqs), [requirements for donations](https://support.stripe.com/questions/requirements-for-accepting-tips-or-donations), [Stripe restricted businesses](https://stripe.com/legal/restricted-businesses) and [direct charges with Checkout](https://docs.stripe.com/connect/direct-charges?platform=web&ui=stripe-hosted).

1. Enable Connect in the platform’s Stripe account. Start in a Stripe sandbox. Use a separate Supabase project for ongoing testing when operating a live platform so each has its own Stripe keys and event destination.
2. In Stripe Workbench create a webhook event destination for **connected accounts** with snapshot events. Use `https://tugngfjgkomvtvabrikj.supabase.co/functions/v1/prologue-stripe-events` for this project. Subscribe to `account.updated`, `account.application.deauthorized`, `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `payment_intent.succeeded`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_reinstated` and `charge.dispute.funds_withdrawn`. [Connect webhooks](https://docs.stripe.com/connect/webhooks).
3. In Supabase **Edge Functions → Secrets**, enter `STRIPE_SECRET_KEY` for the platform account, `STRIPE_WEBHOOK_SECRET` for that destination and `PROLOGUE_SITE_URL` for the canonical frontend URL, including any subdirectory. Use HTTPS in production. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside hosted functions. The browser only visits the URL returned by hosted Checkout. [Supabase function secrets](https://supabase.com/docs/guides/functions/secrets).
4. Set the mode in the dashboard SQL editor. The account and Stripe key must match that mode. Only works published by an approved Prologue author can open checkout.

```sql
update public.prologue_payment_settings set mode = 'test' where singleton;
```

5. With two separate test members, have a writer submit a draft, an editor approve it and the writer publish the campaign. Complete the author’s Stripe test onboarding and check payout status. Give from the campaign in test mode. Verify the signed webhook confirms the receipt. Refund the gift from the connected account and check the same receipt again. Test funds never count in the public total.
6. For real donations, finish platform approval, use the production host, set its canonical origin and email redirects, install live-mode secrets and the live connected-account event destination, and connect a live author account. Change the SQL mode to `live`. Setting it back to `off` stops new checkouts. Already open Stripe sessions and refund/dispute events can still complete.

Both public Edge Functions have gateway JWT verification disabled in `supabase/config.toml`. The payments function verifies a signed-in user with Supabase Auth for author operations, checks campaign status and payout readiness, and calculates the fee server-side. Guests can start a donation with a unique attempt ID. The event function verifies the raw request against Stripe’s timestamped signature and retrieves the charge from the connected account. Receipts use an unguessable token. The browser cannot mark payments paid.

For a refund, look up the receipt reference in the private dashboard and verify the charge on the connected account. Review the application fee refund separately when appropriate. A Standard account can administer its payments in Stripe. Deauthorization turns off checkout for that connection. Handle any required account relinking from the platform’s Stripe administration. [Refunding direct charges](https://docs.stripe.com/connect/direct-charges?platform=web&ui=stripe-hosted#issue-refunds).

## Operator details

The legal page is a US draft for the operator Prologue. Confirm the public support email, state-specific notices, privacy-request process and refund policy before accepting real gifts. Set the address in `config.js` to add email contact to the help desk. The current site provides signed-in private correspondence. Authors keep rights to the chapters they publish.

## Verification

`pnpm test` applies the migrations to a fresh PostgreSQL engine and checks private access, review transitions, publication, donation accounting, refunds and support. The payment tests exercise the Edge Function handlers with local fixtures. These tests do not send email, call Stripe or use production credentials. A real processor test requires a configured Stripe sandbox and a deployed Supabase project.
