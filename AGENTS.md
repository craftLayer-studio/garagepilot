# AGENTS.md — GaragePilot

Brief for AI agents and new contributors working on GaragePilot. Read this first.

## Context in five lines

- GaragePilot is CraftLayer's vertical SaaS for independent car and bike garages, car wash and detailing studios in India.
- Wedge: a digital job card with photo/video inspection and a QR (or WhatsApp link) that shows live repair status; estimates are approved line by line on that page.
- The money engine is service-due reminders by kilometres and date: they turn one-time walk-ins into repeat customers.
- The buyer is the garage owner (often the head mechanic). Staff are service advisors and mechanics. End customers are vehicle owners (and sometimes fleets and insurers).
- Most vehicle owners leave authorised dealers after warranty; independent garages win that business on price but lose it on trust. GaragePilot sells trust (photos, approvals, invoices) and recall (reminders).

## Reading order

1. [README.md](README.md)
2. [docs/01-product-plan.md](docs/01-product-plan.md)
3. [docs/05-pricing-and-revenue.md](docs/05-pricing-and-revenue.md)
4. [docs/06-go-to-market-and-onboarding.md](docs/06-go-to-market-and-onboarding.md)
5. [docs/04-market-research.md](docs/04-market-research.md)
6. [docs/02-problems-and-benefits.md](docs/02-problems-and-benefits.md), [docs/03-pros-cons-risks.md](docs/03-pros-cons-risks.md)
7. Shared platform: [../core/README.md](https://github.com/craftLayer-studio/craftlayer-core/blob/main/README.md)

## Glossary

| Term | Meaning |
|---|---|
| Job card / RO | Repair order: one vehicle visit with complaints, inspection, estimate, work done, invoice |
| DVI | Digital vehicle inspection: photos and videos with checklist results |
| Service advisor | Staff who receives vehicles, writes job cards and talks to customers |
| Bay | A workspace for one vehicle |
| Estimate | Proposed parts and labour; each line can be approved or declined |
| Declined work | Lines the customer rejected; a follow-up opportunity |
| Service due | Next service predicted from date and kilometres (cars: the garage setting, for example 10,000 km or 12 months; bikes: 3,000 km or 3 months at most) |
| Avg daily km | Kilometres per day estimated from odometer readings across visits |
| Cashless claim | Insurance repair where the insurer pays the garage directly after surveyor approval; only at the insurer's network garages |
| Surveyor | Insurer's assessor who approves the damage estimate |
| Wash pass / subscription | Prepaid bundle of washes or monthly plan |
| Utility / marketing template | WhatsApp template categories; marketing costs about 7.5× utility in India |

## Core modules used

| Need | Core module |
|---|---|
| Job card QR, counter QR, booking QR | QR engine |
| Status page, booking page, wash-plan page | Public storefront + booking engine |
| UPI invoices, subscription billing | Payments (Razorpay/UPI) |
| Vehicle owners, vehicles, history | Customer CRM |
| Status, approvals, invoices, reminders | WhatsApp/SMS messaging |
| Wash points, referral rewards | Loyalty and rewards |
| Google review request after delivery | Reviews and Google review funnel |
| Mechanic app | Staff app |
| Revenue, ARO, comeback rate | Analytics dashboard |

GaragePilot-specific modules: job card and DVI, estimate approval, parts inventory and purchases, mechanic tasks, service-due engine, insurance claim tracker, wash subscriptions.

## Decisions made

| Decision | Reason |
|---|---|
| Customer never needs an app; everything works via WhatsApp link or QR | Car owners will not install a garage app |
| Mobile-first service-advisor flow (job card in under 2 minutes) | Advisors stand next to the car, not at a desk |
| Line-item approval with photos, not a single "approve all" | Raises approved estimate value and reduces disputes |
| Service-due reminders billed with a bundle, then credits | Reminders may be classed as marketing templates; cost must be visible |
| No marketplace or lead selling to garages in MVP | Avoid the GoMechanic channel-conflict model; we sell software to the garage |
| GST invoice with HSN for parts and SAC for labour, only when the garage has a GSTIN; otherwise a plain bill with no GST | Owners need clean invoices after the September 2025 GST change, and an unregistered garage may not charge GST |

## Open questions

1. Will Meta classify km/date service-due reminders as utility (tied to an existing service relationship) or marketing? Budget assumes marketing until tested.
2. Can we get read access to insurer claim portals, or only track claim status manually? Affects the insurance tracker scope.
3. Parts catalogue: build our own, or partner with a parts distributor (Boodmo, Uno Minda, Bosch) for lookups and ordering commission?
4. OBD dongle integration for automatic odometer readings: worth it in P2, or only for fleet customers?
5. Name check: no established product named "GaragePilot" was found. Similar names exist: GaragePlug (Indian garage software, direct competitor) and WrenchPilot (US garage software). The closeness to GaragePlug may cause confusion in Indian search and sales. Run a trademark search in Class 9 and 42. Backup names if needed: **BayBook**, **JobCardly**.

## Code

### Structure

| Path | What lives there |
|---|---|
| `src/domain/` | Pure business rules, no React/Next/IO: job stages, GST maths, estimates, stock, service-due engine, consent, money (paise), phone and reg-no parsing. Tests next to each file. |
| `src/server/db/` | Drizzle schema, client (PGlite file DB in dev, in-memory in tests, `pg` when `DATABASE_URL` is set, `pg` over Hyperdrive per request on Workers), SQL migrations, migrate and seed CLIs. PGlite lives only in `pglite.ts`, stubbed out of the Workers build |
| `src/server/store/` | Data access and use cases. Every function takes a `StaffCtx` (org, staff, role) or a public token and filters by `org_id`. Transactions for multi-row writes. |
| `src/server/http.ts` | Thin route-handler helpers: `handle`, `requireStaff(roles)`, input parsing, public rate limit |
| `src/app/api/` | Route handlers: parse and validate, call the store, return JSON |
| `src/app/` | Pages: `/` landing, `/login`, `/app/*` staff, `/owner/*` owner, `/j/[token]` customer status, `/b/[slug]` booking |
| `src/components/` | Client UI built only from Astryx components |

### Commands

`pnpm dev`, `pnpm build` (both `--webpack`), `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed [--reset]`, `pnpm cf:build` (Cloudflare Workers via OpenNext; see README "Deploy"), `pnpm exec astryx doctor --built .`. Dev servers for checks use ports 3101-3199; stop them when done.

### Rules

- Money is integer paise; quantities are integer hundredths (`Qty100`). Never trust client totals: prices come from the parts master or staff input, totals from `computeInvoice`.
- Times are UTC `timestamptz`; display with the `*IST` helpers in `src/domain/time.ts`.
- Customers are keyed by E.164 phone per org. Consent changes go through `applyConsent`, which writes `consent_records` rows. Service messages need service-updates consent; marketing needs marketing consent (`maySend`).
- Messaging goes through `sendToCustomer` and the simulated adapter (outbox table). Add real providers as adapters; never call third parties from the store.
- Messages are simulated. No text may say that a message was or will be sent: write "prepared" and "simulated, not sent". A reminder step counts as prepared only when an outbox row that was not blocked proves it (`reminderLog`); `service_dues.reminders_sent` alone is not proof.
- Estimate lines start as `draft`. Only `sendEstimate` turns them into `proposed`, and the customer sees only lines that `sharedLines` returns. `decideLine` takes `seen` (description, qty, GST rate, total from the customer's screen) and answers 409 when the line is different now.
- What a mechanic may not see is left out in the store (`getJob`, `listParts`, `listMovements`), not hidden on the screen.
- GST: decide with `isGstRegistered(org.gstin)`, title the paper with `billTitle(isTaxInvoice(...))`. Never print a GST amount, a GST rate or "Tax invoice" without a valid GSTIN.
- Read, decide and write in one transaction. Lock the parent first (`lockJob` for anything on a job, `.for("no key update")` on `orgs` for numbers) and repeat the check after the lock.
- A job closes through `moveStage` (bill settled, ₹0 included) or `handOverWithoutBill` (no approved lines, with a reason saved in the notes).
- Postgres reads outside a transaction may come from the Hyperdrive cache. Read in a transaction when someone acts on the result (public job page, sign-in codes).
- Rate limits use `clientIp`: `cf-connecting-ip` first, `x-forwarded-for` only for local runs.
- Store tests build their data with `src/server/test-garage.ts` (`makeGarage`, `makeJob`, `decideAsShown`).
- Job stage changes go through `assertTransition`; add stages there first, with tests.
- Schema changes: edit `schema.ts`, run `pnpm db:generate`, commit the SQL.
- Workers: no filesystem writes or long-lived timers at runtime. Photos go to the `UPLOADS` R2 binding under `garagepilot/` (`src/server/media.ts`); never import PGlite outside `src/server/db/pglite.ts`.
- UI: Astryx components and tokens only (no raw `div`/`span` layout, no hex/px, no Tailwind). Theme: `stone` via `src/astryx-themes.ts` (generated; do not edit).
- Commits: conventional subjects. Never add a `Co-Authored-By` trailer or a "Generated with" line.

<!-- ASTRYX:START -->
Astryx v0.7.17 · 174 components
CLI: run every command as `pnpm exec astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then tokens (var(--color-*|--spacing-*|--radius-*)). No raw hex/px. No StyleX/Tailwind compiler here — don't use xstyle/utility classes directly. Some templates use StyleX and need a compiler plugin; see `astryx docs styling-overview`.
- THEMES: palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app (`editor set <name> spacing tight`), never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page: `editor how "<ask>"` names the `set … --on <part>` line. No app yet: `astryx experimental theme preview app <dir>` makes a starter app that shows the theme. To make or change a theme (colors, fonts, corners, spacing, a look from a picture), prefer the experimental theme editor over hand-written theme files: `astryx experimental theme editor new <name> --like neutral`, then `editor set <name> <thing> <value>` or `editor how "<what you want>"`; wire it with `astryx theme add <name>`; after each change look at it with `astryx experimental theme editor show <name> --png` (takes pictures of real components) and open the PNGs it writes; a theme change is not done until you have looked at the pictures. In code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
