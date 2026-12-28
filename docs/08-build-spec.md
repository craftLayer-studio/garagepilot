# 08 Build spec: GaragePilot

> **Status, 29 December 2026:** the safety fixes that need no database change are done. Where this file says what the code does "today", it means the code before those fixes; the [README](../README.md) says what is built now. Features that need new tables are not built yet.

What to build next, in order. Evidence is in [07-deep-research.md](07-deep-research.md). Figures marked (estimate) are our judgement. Target buyer: a car garage with 2 to 10 bays that also takes some bikes.

## Gap table

| Need | Evidence | What the code does today | Gap | Priority |
|---|---|---|---|---|
| Record approval by phone or at the counter | [Day](07-deep-research.md#a-day-in-the-business) | Only the public link decides (`src/server/store/estimate.ts`) | Undecided lines block the invoice | Must |
| Approval record that holds up | [Win](07-deep-research.md#where-we-can-win) | `status` and `decidedAt` are overwritten; customer can flip a line until invoice | No history, no channel, no price snapshot | Must |
| Unsent lines stay private | [Day](07-deep-research.md#a-day-in-the-business) | After one send, new lines show at once (`store/public.ts`) | Customer sees drafts | Must |
| Close a job with no work or no charge | Code reading | Invoice needs an approved line; delivery needs `status = paid` (`store/jobs.ts`, `store/billing.ts`). A ₹0 invoice can never be paid | Job stuck for ever, vehicle blocked from a new job | Must |
| Deliver with a balance (udhaar, fleet, insurer) | [Day](07-deep-research.md#a-day-in-the-business) | Full payment required | No credit | Must |
| Right paper for GST status | [Tax](07-deep-research.md#rules-and-tax) | GST added with no GSTIN; title always "Tax invoice" (`components/InvoiceView.tsx`) | Wrong bill for small garages | Must |
| Discount, customer GSTIN, cancel a wrong bill | [Tax](07-deep-research.md#rules-and-tax) | None | Owners round off and fleets need GSTIN | Must |
| Bill a part bought for this job | Quote 16, [Day](07-deep-research.md#a-day-in-the-business) | Part line needs a stock item; no stock aborts the invoice | Too slow for local-shop parts | Must |
| Import customers and vehicles | [First hour](07-deep-research.md#the-first-hour) | None | No reminders on day one | Must |
| Add staff | [First hour](07-deep-research.md#the-first-hour) | "Adding staff is planned" (`components/Settings.tsx`) | One-person app | Must (foundation) |
| Bike and car intervals | [Corrections](07-deep-research.md#what-changed-since-docs04-corrections) | One interval per org; `DEFAULT_INTERVALS` is unused | Bikes due after 10,000 km | Must |
| Reminders that were really sent | [Messaging](07-deep-research.md#messaging-and-personal-data) | Marked sent when written to the outbox, also when blocked (`store/reminders.ts`) | Owner believes customers were told | Must |
| Waiting for parts, new ready time | Quote 16 | No state, promise time cannot change | Customer calls to ask | Should |
| Photos tied to lines; old parts; gate pass | [Win](07-deep-research.md#where-we-can-win) | Photos on the job only; no compression; no handover step | No proof of replacement | Should |
| PUC and insurance dates, declined work follow-up | [Vehicle dates](07-deep-research.md#vehicle-dates-and-vehicle-data) | None; declined lines are only counted | Lost repeat visits | Should |
| Mechanic sees only the work | Code reading | `GET /api/jobs/[id]` returns phone, part cost, payments and messages to mechanics | Margin and customer data leak | Must (small fix) |
| Hindi screens | Quote 10 | English only | Mechanics | Later |
| Insurance claim tracker, wash passes, incentives, Tally | [Corrections](07-deep-research.md#what-changed-since-docs04-corrections) | None | Priced but not built | Later |

## Build next

Rules for all: money in paise, totals on the server, every query filters by `org_id`, schema changes are additive, new stages and states go in `src/domain` with tests.

### 1. Approvals that hold up

**Story.** As an advisor, I record the customer's yes or no however it arrives, and nobody can argue about it later.

**Rules.**
- Lines start as `draft` (`sent_at` null). Only sent lines are public. "Send estimate" stamps all unsent lines and raises `estimate_version` by one.
- A decision is a new row, never an update of an old one. Channels: `link`, `phone`, `counter`, `whatsapp_reply`.
- Staff decisions need a channel and the name of the person who agreed. Owner and advisor only.
- Each row copies description, qty, unit price, GST rate and line total at that moment.
- Editing qty or price of a sent line sets it back to `proposed` and needs a new send.
- The customer may change a decision until the job moves to `in_repair` or a task on it starts. After that only staff can, with a note.
- Moving to `in_repair` with any sent line undecided needs an owner or advisor confirmation, and undecided lines stay unbillable.

**Data.** `estimate_lines.sent_at`, `estimate_lines.version`; `job_cards.estimate_version`; new `line_decisions(id, org_id, job_id, line_id, decision, channel, decided_by_name, staff_id, snapshot jsonb, note, created_at)`.

**Screens.** Job card: "Record approval" sheet and a history list. Public page: "You approved on 29 Dec, 4:10 pm". Printable approval record.

**Acceptance checks.**
- A line added after sending is absent from the public job until sent again.
- A phone approval lets the invoice be created and stores channel and name.
- Changing the price of an approved line makes it `proposed` again and keeps the old decision row.
- A public decision on a job in `in_repair` returns 409.
- A mechanic cannot record a decision.

### 2. No job gets stuck

**Story.** As an owner, I can release any vehicle and know who still owes me.

**Rules.**
- New closing path: `closed_reason` is `delivered`, `returned_without_work`, `cancelled`, or `no_charge` (warranty or rework). The last three need a note and owner or advisor.
- `returned_without_work` may carry one inspection charge line, approved by the staff path.
- A closed job frees the bay and the vehicle. It creates a service due only when `job_type` is `service`.
- A ₹0 invoice is `paid` on creation.
- Delivery with a balance needs `due_on` (today to 90 days) and `payer_name`. Only an owner may release on credit, or an advisor up to a limit the owner sets (default ₹0).
- A rework job links to the original job with `rework_of_job_id`.
- "Money to collect" lists balances by age: 0 to 7, 8 to 30, over 30 days. Each row has a `wa.me` reminder with the UPI link.

**Data.** `job_cards.closed_reason`, `closed_note`, `closed_at`, `job_type` (`service`, `repair`, `body`, `wash`, `rework`, `insurance`), `rework_of_job_id`; `invoices.due_on`, `payer_name`; `orgs.advisor_credit_limit`.

**Screens.** "Close job" menu; delivery sheet with balance choice; Money to collect.

**Acceptance checks.**
- A job with every line declined can be closed and the same vehicle checked in again.
- A ₹0 warranty job reaches delivered.
- An advisor cannot deliver a ₹5,000 balance with a ₹0 limit; an owner can.
- A part payment after delivery lowers the ageing list balance.
- Closing a wash job creates no service due.

### 3. The right bill

**Story.** As a garage, I give the paper that matches my GST status.

**Rules.**
- `tax_mode`: `regular`, `composition`, `unregistered`. A GSTIN is required for the first two.
- `regular`: "Tax invoice", as today. `composition`: "Bill of supply", no tax lines, with the composition statement the accountant confirms. `unregistered`: "Bill", no GSTIN, no tax.
- Outside `regular`, estimates and public pages show no GST either.
- A toggle `prices_include_gst` (regular only) back-calculates taxable value.
- Discount is per line, percent or rupees, taken before tax. It is shown on the estimate, so a later discount lowers price without a new approval.
- Optional customer GSTIN and billing name. State code of the GSTIN decides IGST or CGST and SGST (accountant to confirm for repair done at the garage).
- A wrong invoice with no payment can be cancelled by the owner with a reason. The number is not reused, stock is returned, and a new invoice may be made. With payments, stop and say a credit note is needed.
- Series per financial year, restarting at 1, with an editable prefix, at most 16 characters.

**Data.** `orgs.tax_mode`, `prices_include_gst`, `invoice_prefix`, `invoice_fy`; `estimate_lines.discount`; `invoices.doc_type`, `customer_gstin`, `billing_name`, `cancelled_at`, `cancel_reason`. Replace the unique index on `invoices.job_id` with one that ignores cancelled rows (an index change, no data change).

**Screens.** Settings tax section; invoice view and print; cancel dialog; CSV of invoices for the accountant.

**Acceptance checks.**
- An unregistered garage's bill has zero tax and no "Tax invoice" text.
- A ₹1,180 inclusive price at 18% gives ₹1,000 taxable and ₹90 plus ₹90.
- Cancel returns stock once and keeps the old number.
- The first invoice after 1 April starts at 1 with the new year label.

### 4. Bring the old customers in

**Story.** As a new owner, I load my list and see who is due this week.

**Import format.** UTF-8 CSV, one row per vehicle, template download. Columns:

| Column | Required | Rule |
|---|---|---|
| `mobile` | Yes | Indian 10 digits, `normalizeIndianPhone` |
| `name` | Yes | up to 80 characters |
| `reg_no` | No | `normalizeRegNo`; a bad value is reported, not guessed |
| `vehicle_type` | No | `car`, `bike`, `scooter`; default car |
| `make`, `model`, `fuel`, `year` | No | free text, fuel from the known list |
| `last_service_date` | No | `DD-MM-YYYY` or `YYYY-MM-DD` |
| `last_odometer_km` | No | 0 to 2,000,000 |
| `insurance_expiry`, `puc_expiry` | No | same date formats |

**Rules.** Preview first: counts of new, updated and rejected rows with reasons. Commit is one transaction, up to 5,000 rows. Running the same file twice changes nothing. Never overwrite a newer value with an older one. Imported customers get **no consent**. Reminders to them are `wa.me` messages a staff member sends by hand, carrying the notice and a stop option, until the foundation or a lawyer says otherwise. Export of customers, vehicles, jobs and invoices as CSV ships with import.

**Data.** `import_batches(id, org_id, file_name, counts jsonb, created_by, created_at)`; `customers.source`, `import_batch_id`; `vehicles.insurance_expiry`, `puc_expiry`, `last_service_at`.

**Screens.** Import (upload, map columns, preview, commit); export buttons.

**Acceptance checks.**
- 100 good rows and 3 bad rows give 100 records and 3 named errors.
- Re-import creates no duplicates.
- Imported customers have both consents false.
- A row with a last service date produces an open service due.

### 5. Reminders that are true

**Story.** As an owner, I see who to contact today, send it from my phone, and see who came.

**Rules.**
- Intervals per vehicle type, editable: car 10,000 km or 12 months; bike 3,000 km or 3 months; scooter 3,000 km or 4 months (estimate). Electric: car 10,000 km or 12 months, bike by date only, 6 months (estimate). A vehicle can override.
- Only `service` jobs reset the service due.
- Due types: `service`, `puc`, `insurance`, `declined_work`. PUC and insurance use the typed date; never compute PUC validity.
- Declined lines create one follow-up 30 days later (estimate), or on the next visit if sooner.
- The Today list has one row per customer, not per due type.
- "Send" opens `wa.me`; staff then tap "Sent" or "Not sent". Only "Sent" marks the step.
- Service and date reminders need service consent; offers need marketing consent.
- A booking or a new check-in closes the open reminder and records the source.

**Data.** `vehicles.interval_km`, `interval_months`; `orgs.intervals jsonb`; `service_dues.kind`, `line_id`; new `reminder_sends(id, org_id, due_id, step, channel, staff_id, sent_at)`.

**Screens.** Today list; per vehicle dates; counts of sent, booked, arrived.

**Acceptance checks.**
- A delivered bike service is due at 3,000 km, not 10,000.
- Pressing nothing after opening `wa.me` leaves the step unsent.
- A customer without consent is never in the send list.
- A declined line appears after 30 days and not before.

### 6. Parts from the local shop, and delays

**Story.** As an advisor, I bill a part bought for this car without first building a stock list.

**Rules.**
- Part line source: `stock` or `outside`. Outside needs description, qty, selling price; cost, supplier, HSN and rate are optional at first (rate defaults to 18, HSN required before a tax invoice).
- Outside lines never touch stock. "Save to parts list" is one tap.
- A purchase may be marked without GST.
- Stock is checked when a line is added and warns, not blocks, at invoice. Negative stock is flagged for count (estimate that owners prefer billing over blocking).
- A hold flag, not a new stage: `waiting_parts`, `waiting_outside_work`, `waiting_customer`. It needs a reason and a new ready time. The public page shows both.
- "Parts to fetch" lists approved outside parts not yet received.
- Day sheet: cash, UPI and card collected, outside parts bought, new credit given.

**Data.** `estimate_lines.source`, `supplier`, `received_at`; `job_cards.hold_reason`, `hold_note`; `stock_movements.without_gst`.

**Screens.** Add part (two tabs); hold sheet; parts to fetch; day sheet.

**Acceptance checks.**
- An outside part can be invoiced with no stock item.
- Parts cost and margin include outside lines with a cost, and show "cost unknown" otherwise.
- Setting a hold changes the public ready time and logs one message.
- Day sheet totals equal the sum of that day's payments.

### 7. Proof and gate pass

**Story.** As a customer, I can see what was changed. As an owner, no vehicle leaves without a record.

**Rules.**
- Photo tags: `check_in`, `fault`, `new_part`, `done`. A photo may belong to a line. Compress on the phone to at most 1,600 pixels and about 300 KB (estimate). Mechanics can upload on their own jobs.
- Each replaced part line has `old_part`: `returned`, `kept_for_warranty`, `disposed_with_consent`, `not_applicable`. Required before delivery for part lines, with `not_applicable` preset for oils and fluids.
- Gate pass: number, vehicle, time out, odometer out, paid or balance, old parts, who released. Issued only by closing a job. The QR shows it as valid once.
- Delivery check: the customer's mobile is shown; a 4-digit code on their status page may be asked for.
- A public link shows nothing after 180 days except the bill (estimate).

**Data.** `job_photos.tag`, `line_id`; `estimate_lines.old_part`; `job_cards.odometer_out_km`, `gate_pass_no`, `released_by`.

**Screens.** Camera buttons per line; handover sheet; gate pass print (A4 and 80 mm).

**Acceptance checks.**
- Delivery is refused while a part line has no old part answer.
- A gate pass shows the balance when released on credit.
- A photo tagged to a line appears under that line publicly, only after the line is sent.
- Odometer out below odometer in is refused.

## First-hour setup for a real business

Sign-up and the garage account come from the foundation. The wizard then has six short steps, all skippable after step 2.

1. Garage name, address, phone, UPI ID. Test the UPI QR with ₹1.
2. GST status: regular (GSTIN), composition, or not registered.
3. Vehicle types served: cars, bikes, wash and detailing.
4. Bays and people: names and mobile numbers.
5. Labour menu: tick and price.
6. Import customers, or make the first job card with the owner's own vehicle.

Defaults:

| Setting | Default | Basis |
|---|---|---|
| Bays | 4, named Bay 1 to 4, plus Wash | (estimate) middle of 2 to 10 |
| Promise time | 8 hours car, 2 hours bike, 1 hour wash | (estimate) |
| Credit limit for advisors | ₹0 | (estimate) safest |
| Credit due date | 15 days | (estimate) |
| Labour rate on bill | 18%, SAC 998714 | Code default; rate per [07](07-deep-research.md#rates), accountant to confirm code |
| Service intervals | As in feature 5 | (estimate); a search summary of a Hero blog gives 3,000 km or 3 months in year one (snippet only) |
| Car labour menu | Periodic service ₹1,500; engine oil change ₹300; brake pad replace ₹500; brake service ₹600; wheel alignment and balancing ₹800; AC service ₹1,500; battery fitting ₹200; diagnosis ₹500 | (estimate) starting figures, owner must edit |
| Bike labour menu | General service ₹400; oil change ₹100; chain clean and adjust ₹150; brake adjust ₹100; puncture ₹100 | (estimate) |
| Wash menu | Bike wash ₹100; car wash ₹400; interior clean ₹1,200; polish ₹2,000 | (estimate) |
| Car checklist | Today's ten items plus spare wheel, tool kit, documents left in car | (estimate) |
| Bike checklist | Engine oil, chain, brakes, tyres, battery, lights, horn, clutch cable, body scratches; no wipers or AC | (estimate) |
| Consent boxes | Both unticked | Current code; [07](07-deep-research.md#messaging-and-personal-data) |

## Needed from the shared foundation

- Real OTP delivery that works, with a fallback when SMS does not arrive.
- Staff invite by mobile number with roles owner, advisor, mechanic; phone numbers unique per garage, not across all garages (`staff_phone_uq` is global today).
- Plan limits that warn and never stop a check-in in the middle of a day.
- Entry price reviewed against ₹1,999 and ₹6,500 rivals.
- Data export and deletion request handling.

## Not now

| Leave out | Why |
|---|---|
| Number-plate lookup of owner or vehicle records | Private access reported stopped from 1 October 2026 |
| Insurance claim tracker | Small non-network garages mostly see reimbursement jobs (estimate). Feature 2 already allows a balance owed by an insurer |
| Wash passes and subscriptions | No demand evidence yet; wash works as a job type |
| Mechanic incentive sheet | No source on how incentives are worked; ask five owners first |
| Parts catalogue and ordering | Needs a supplier partner |
| Offline sync | Large work. First compress photos and keep the check-in form on the phone until sent. Revisit after pilots, since rivals sell offline use |
| WhatsApp Business API and payment gateway | No account yet; `wa.me` and UPI links with staff confirmation |
| Fixed-price service packages | GST treatment needs the accountant |
| Voice notes, video, OBD | Not needed to close a job |
| Hindi and regional screens | Next after these seven; start with the mechanic screen and customer page |
