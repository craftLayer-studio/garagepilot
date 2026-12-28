# 07 Deep research: GaragePilot

Who this is for: whoever decides what gets built next. It covers independent car and bike garages, car wash and detailing shops in India with 2 to 10 bays. The build list that follows from it is in [08-build-spec.md](08-build-spec.md).

How to read the evidence:

- Every link was accessed 2026-12-29.
- "(snippet only)" means we saw the claim in a search result but did not open the page. Treat it as weaker.
- "(vendor)" means the source sells software or a service, so it has a reason to say it.
- "(estimate)" means our own judgement, with the reason given.
- We spoke to no owners. The voices here are public Google Play reviews, a trade article and vendor guides.

## What we learned in ten lines

1. Job cards, WhatsApp approval and reminders are no longer a difference. GarageBook lists all three, plus offline use, at ₹6,500 a year including GST ([Competitors](#competitors)).
2. Mechanic Mate sells job cards, GST invoices and reminders at ₹299 a month or ₹1,999 a year. Our ₹9,999 entry plan is five times that.
3. Our code has dead ends. A job where the customer declines everything, or pays later, or pays nothing, can never be closed.
4. Staff cannot record an approval given by phone or at the counter. Only the customer's link can decide a line.
5. Our invoice adds GST even when the garage has no GSTIN, and calls it a tax invoice.
6. Showing parts and labour as separate lines is right. A CBIC circular says each is then taxed at its own rate ([Rules and tax](#rules-and-tax)).
7. Private access to the government vehicle database stopped on 1 October 2026, as reported from an RTI reply. Do not plan a number-plate lookup of owner or vehicle records.
8. PUC validity changed on 16 November 2026. Newer BS-VI private vehicles now get three years.
9. Bikes get the car service interval in our code: 10,000 km or 12 months.
10. Serve small car garages first. Bikes bring high volume, low bills and the cheapest rivals.

## A day in the business

We found no timed study of an independent garage. The flow below is our reading of how such a shop runs (estimate), with sourced facts marked by links.

| Step | Who | What happens | Where money or trust leaks |
|---|---|---|---|
| Opening | Owner, head mechanic | Look at cars left overnight, give out work, chase parts | No written list of what is promised today |
| Arrival | Advisor or owner | Walk round the car, note complaints, odometer, fuel | Dents not recorded, so later disputes |
| Job card | Advisor | Paper book or carbon pad | Lost history, unreadable complaints |
| Inspection | Mechanic | Finds more work than the complaint | Extra work starts before anyone agrees |
| Estimate | Advisor | Calls the parts shop for numbers and prices | Autorox says this takes one to one and a half hours on paper ([Autocar Professional](https://www.autocarpro.in/feature/can-a-garage-earn-more-by-showing-you-the-bill-135892), vendor claim) |
| Approval | Advisor, customer | Phone call or WhatsApp photo | No record of what was agreed or at what price |
| Parts | Runner or parts shop | Bought per job from the local shop | Parts bought but never billed |
| Repair and delay | Mechanic | Waiting for a part or an outside job (lathe, AC, denting) | Customer learns of the delay only on calling |
| Ready | Advisor | Test drive, wash, bill | One lump figure, hard to defend |
| Handover | Owner or cashier | Take cash or UPI, or give credit, release the vehicle | Vehicle leaves unpaid with no note of the balance |
| Closing | Owner | Count cash and UPI, note udhaar | No tie between cash and jobs |

**Estimates and bills.** A trade article puts it plainly: "The estimate is usually verbal, photographs of the damage, if taken, sit on the service adviser's phone, and the final amount often arrives as one figure rather than a list of parts and labour." ([Autocar Professional](https://www.autocarpro.in/feature/can-a-garage-earn-more-by-showing-you-the-bill-135892)). The same article says labour has no reference price, and that some garages enter a single line such as ₹2,000 for service labour and then cannot defend it.

**Why customers distrust garages.** Parts carry a printed price, but the customer cannot see whether a part was changed. Proof that helps, in order (estimate): a photo of the fault before work; an approval with price and time; the old part shown or returned; a photo of the new part and its box; an itemised bill. Owners on forums ask for old parts back and say they did not get them (search summaries of Team-BHP and complaint sites, snippet only; Team-BHP refused our request).

**Where money leaks.** One agency that builds workshop software says: "The real leak is parts, not labour." It adds that the gap between parts bought and parts billed is usually larger than lost technician time ([Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026), vendor).

**Parts margin and supplier credit.** We found no sourced margin figure. Margin is the gap between the printed price charged and the trade price paid, and it varies by part (estimate). Parts distributors are said to give garages 30 to 60 days of credit, with some now asking new garages for cash (trade blog found by search, snippet only).

**Labour and mechanic pay.** Two-wheeler mechanic job listings show about ₹15,000 to ₹23,000 a month with incentives near ₹2,000 (snippet only, [Apna](https://apna.co/job/bengaluru-bangalore/two-wheeler-mechanic-974926865), [JobHai](https://www.jobhai.com/mechanic-2-wheeler-mechanic-job-in-accelero-vehicles-india-private-limited-sikandra-agra-1-to-6-plus-years-1776403212-7527076-jid)). We found no source for how incentives are worked out. A share of labour billed is our guess for the common rule (estimate).

**Credit to fleets.** We found no usable source. A garage that serves cabs, delivery bikes or a local company will bill monthly and collect later (estimate). Our product must let a vehicle leave with a balance.

**Insurance and cashless jobs.** A surveyor inspects, the insurer approves an amount, and pays a network garage directly. The customer pays the deductible and items not approved ([Policybazaar](https://policybazaar.com/motor-insurance/car-insurance/articles/beginners-guide-to-cashless-car-insurance-policy-in-india), snippet only). Small non-network garages mostly see reimbursement jobs, where the customer pays and then claims (estimate).

**Peak season.** Pre-monsoon, monsoon and the weeks before Diwali are busier. One doorstep service firm claims bookings rise three to five times before Diwali ([Ride N Repair](https://www.ridenrepair.com/blog-details/diwali-navratri-car-service-checklist-2026), vendor, snippet only). Treat the number with doubt.

**Two-wheeler or car first.**

| Point | Car garage | Two-wheeler garage |
|---|---|---|
| Bill per visit | Multi-brand average about USD 210 in 2025 ([Ken Research](https://www.kenresearch.com/industry-reports/india-multi-brand-car-service-market.md), snippet only) | Far lower; README expects 300 to 1,000 jobs a month |
| Value of line approval | High: extra work is common and costly | Low: many jobs are done while the rider waits (estimate) |
| Time allowed per job card | A few minutes | Under one minute (estimate, from volume) |
| Price pressure | ₹6,500 to ₹9,870 a year rivals | ₹1,999 a year rivals |

Answer: start with car garages of 2 to 10 bays that also take some bikes. Keep bikes working well, but do not design the first release around a bike-only shop. Car wash and detailing stays as a job type; wash passes can wait (estimate: no interview evidence either way).

## Competitors

| Tool | What it does | Price now | Trial, free tier and setup | What is missing or weak |
|---|---|---|---|---|
| [GarageBook](https://play.google.com/store/apps/details?id=com.zymbia.gms) | Job cards, WhatsApp approval, GST invoices, stock, reminders, works offline; 10K+ installs, 4.2 stars | ₹6,500 a year including 18% GST, no per-user charge | "Your first 3 job cards are free", then a free digital register | Reviews report OTP and foreign-number trouble |
| [Mechanic Mate](https://mechanicmate.in/) | Job cards, GST invoices, dues, reminders, English and Hindi, offline; 10K+ installs, 4.7 stars | ₹299 a month or ₹1,999 a year | 30-day trial, no card; no free tier stated | No line approval on its site; reviews mention OTP and vehicle model list |
| [TTN Garage](https://play.google.com/store/apps/details?id=com.tightthenut.garage) | Job cards, GST and non-GST bills, stock, reminders, parts ordering; 10K+ installs, 4.5 stars | Not shown on the listing | 10-day trial; "No complex setup" | A review reports no spares spend report, counter sale or non-GST purchase |
| [RAMP](https://www.techjockey.com/detail/shanrohi-ramp-garage-management-software) | Workshop ERP with accounts and stock; 10K+ installs, 4.7 stars | ₹9,870 a year plus GST (Techjockey); ₹175, ₹1,499 and ₹3,499 a month ([SoftwareSuggest](https://www.softwaresuggest.com/ramp-auto-care), updated 27 December 2026) | Free trial; a reviewer says a technician starts in a day or two | An old review says the job card limit changed after the sale; the interface is called dated ([Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026)) |
| [GaragePlug](https://play.google.com/store/apps/details?id=com.garageplug) | Job cards, inspection, reminders, stock, customer booking; 10K+ installs, 4.7 stars | Vendor shows no price; [SoftwareSuggest](https://www.softwaresuggest.com/garageplug) lists ₹8,910, ₹17,910 and ₹89,910 a month | Sales call | Price; a G2 summary mentions weak accounts reports ([G2](https://www.g2.com/products/garageplug/reviews), snippet only) |
| [Autorox](https://www.softwareadvice.com/accounting/autorox-profile/) | Garage ERP with insurance billing, parts catalogue, line approval on a WhatsApp link | Quote; listings show USD 899 (unit unclear, snippet only) | Free trial | Few G2 reviews mention invoicing errors and support ([G2](https://www.g2.com/products/autorox/reviews), snippet only) |
| [GarageSaarthi](https://www.garagesaarthi.com/) | Job cards, counter sales, stock, staff, reminders; 1K+ installs | Not shown on the page we read | 7-day trial | A review objects to Gmail and password login |
| [GarageBox](https://www.garagebox.io/en/pricing) | Estimates, inspection, stock, reminders, attendance; 1K+ installs | USD plans; extra users USD 2 to 7 a month | Sales contact | Per-user add-ons; built for a global market |
| [AutoMS](https://play.google.com/store/apps/details?id=com.scancarz.automs) | Job card, part payments, WhatsApp bill, Hindi reminders | Price not shown | 30 days free | Three reviews say the OTP does not arrive |
| [Vyapar](https://vyaparapp.in/pricing) | Billing and stock, no job card | Silver ₹3,419 a year (via [Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026)) | Familiar to many owners | No job card, approval or service reminder |

Also seen: GarageGuru (a parts brand's free app), Smart Garage from Pikpart, AutoDots, and several new apps with fewer than 100 installs. New garage apps appear often, so price pressure will rise (estimate).

What this means for our price: a garage pays us ₹9,999 a year for 150 job cards a month. GarageBook asks ₹6,500 with no limit, and Mechanic Mate ₹1,999. We need a lower entry price or a result they do not show. The decision belongs to the shared foundation.

## What owners say

Quotes are copied exactly, with spelling as written. Each link opens that review. Angry users write more reviews than happy ones.

### Price and trust in the vendor

1. "As per there sales manager discussion got a very good price for the software and manager agreed to allow 250 job card per month. When we have reached 150 job card per month they simply changed the word." (1 star, December 2019, six motorcycle service centres, [RAMP](https://play.google.com/store/apps/details?id=project.labs.avviotech.com.rampg&reviewId=5271c530-ea7b-4af3-be22-7dd9091d2a68))
2. "the team reached out promising for a call back to note down all improvements, call never came back." (Aanchal Kaushik, 1 star, August 2026, [TTN Garage](https://play.google.com/store/apps/details?id=com.tightthenut.garage&reviewId=5f96de40-f235-4d3b-b145-6cf54bde0a20))

### Missing things

3. "there is no option for non gst purchasing for spares oils and consumables." (same review as 2)
4. "no way of checking per day Spares spending, no record for counter sale bills." (same review as 2)
5. "please add accounting total seles and total service separately" (Fakrudheen AP, 4 stars, January 2026, [GarageBook](https://play.google.com/store/apps/details?id=com.zymbia.gms&reviewId=7758f9c5-afd5-4de7-bb90-b346432216ca))
6. "App is very useful for Mechanic, but vehicle models needs to update" (Amol Jadhav, 4 stars, June 2026, [Mechanic Mate](https://play.google.com/store/apps/details?id=com.mfinityinfotech.mechanicmate&reviewId=1c0eedd9-6139-4f64-9720-d13b0bf65976))

### Login and language

7. "even after entering the correct OTP, it says incorrect OTP. Tried several times." (1 star, July 2026, [Mechanic Mate](https://play.google.com/store/apps/details?id=com.mfinityinfotech.mechanicmate&reviewId=01bf675a-a486-4065-a214-ba87c3b82f16))
8. "OTP does not come." (Ghanshyam Pokar, 1 star, October 2025, [AutoMS](https://play.google.com/store/apps/details?id=com.scancarz.automs&reviewId=30e5daf7-35c2-444d-9709-ffef37f159fa))
9. "why Ask this app our Gmail & password to login.. ...I think phon number & OTP Is Better ....." (Rohit Dubey, 1 star, May 2026, [GarageSaarthi](https://play.google.com/store/apps/details?id=com.th.garagesaarthi&reviewId=2140feba-5321-4acc-8ff3-357eee6249e9))
10. "Looks like this is only for Kannad speaking persons in Bangalore. Better switch to Vyapar app" (1 star, December 2025, on a car wash billing tool's demo call, [Ginex](https://play.google.com/store/apps/details?id=com.ginexpos.carwash.billing&reviewId=37759de9-acde-4f81-8c45-696b9573acdd))

### What they praise

11. "The reminder system is best in the software, where it goes after every 3 months. I can make digital job cards, which has reduced the dependency on Pen and paper." (Lalit Kumar, January 2021, [GaragePlug](https://play.google.com/store/apps/details?id=com.garageplug&reviewId=c55c6d52-1398-417e-8c52-8d364de3ee7f))
12. "I am not well educated but still i can use this app verry easily" (Arihant auto agency, February 2021, [GaragePlug](https://play.google.com/store/apps/details?id=com.garageplug&reviewId=012cebd0-ea0d-4378-b465-ca2678a892c2))
13. "even a technician can start operating it within a day or two." (4 stars, March 2020, [RAMP](https://play.google.com/store/apps/details?id=project.labs.avviotech.com.rampg&reviewId=1de115fa-0536-41b8-bfaf-5c820d2bfff6))
14. "कागज पेन का कोई झंझट ही नहीं।" (Pawan Chourasia, 4 stars, July 2023, [GarageBook](https://play.google.com/store/apps/details?id=com.zymbia.gms&reviewId=6e36e9a2-2304-4694-98d4-063f95d5b3c3)). In English: no bother with paper and pen at all.

### What vehicle owners say about service

15. "if they claim of servicing any part then it will be doubtful. last time they claim they change starter motor carbon brush, but dust on nuts was same even after servicing, no marks of opening." (Prashant B, 1 star, December 2025, [Pikpart](https://play.google.com/store/apps/details?id=com.app.pikpart.smartgarage&reviewId=6505a72b-7b4d-4e6c-aebf-771df86dcbb1))
16. "after one day they inform that they can't repair as part is. Not available" (Dheeraj Kumar, 1 star, May 2023, [Pikpart](https://play.google.com/store/apps/details?id=com.app.pikpart.smartgarage&reviewId=b3ceeb15-693a-406f-98ac-57aa39dff7f0))

A caution: many five-star TTN reviews from mid 2026 use nearly the same sentences, so we gave them no weight.

## Rules and tax

This is a product reading of the rules, not tax or legal advice. A chartered accountant should sign off the bill formats before launch.

### Parts and labour on one bill

- [Circular 47/21/2018-GST](https://delhitradetax.delhi.gov.in/sites/default/files/dvat/universal/47_0.pdf), 8 June 2018, item 2, is about car servicing. Para 2.1: taxability is decided case by case. Para 2.2: "Where a supply involves supply of both goods and services and the value of such goods and services supplied are shown separately, the goods and services would be liable to tax at the rates as applicable to such goods and services separately." (We read a reprint hosted by the Delhi trade tax department.)
- So separate part lines (HSN) and labour lines (SAC) are right.
- One fixed price for "general service with oil and filters" is a different case. It may be a composite supply taxed at the rate of its main part (estimate, from the meaning of composite supply). Ask the accountant before adding packages.

### Rates

- Auto parts moved to a uniform 18% from 22 September 2025 ([PIB fact sheet](https://www.pib.gov.in/FactsheetDetails.aspx?Id=149276), cited in [04](04-market-research.md); [PIB release](https://pib.gov.in/PressReleasePage.aspx?PRID=2165916), snippet only).
- Repair services (SAC 9987), lubricants, tyres and batteries are also given as 18% ([Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026), secondary). We did not open an official rate line for repair services. Keep rate and code editable per line.
- Before that date most parts were 28% and labour 18%, so old bills being imported will show mixed rates.

### Who charges GST and on what paper

| Garage | Paper | Source |
|---|---|---|
| Not registered (turnover under ₹20 lakh for a services or mixed business; lower in some states) | Plain bill or receipt, no GST line | [Razorpay](https://razorpay.com/learn/gst-registration-limits/), snippet only |
| Composition, including the 6% scheme for service firms up to ₹50 lakh | Bill of supply; no tax collected from the customer | [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=1567975), snippet only |
| Regular | Tax invoice with GSTIN, serial number unique in the financial year, HSN or SAC, rate and tax amounts | [CBIC invoice rules](https://cbic-gst.gov.in/gst-invoice-rules.html), which may show an early text |

The CBIC page lists a bill of supply with its own consecutive serial number. Our code has one series and one title, "Tax invoice".

E-invoicing applies only above ₹5 crore turnover ([Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026)), so it is not a concern for our buyer.

### Vehicle dates and vehicle data

- **PUC.** The Central Motor Vehicles (Sixteenth Amendment) Rules, 2026 came into force on 16 November 2026. BS-I to III: three months. BS-IV: six months. BS-VI private vehicles: three years up to six years old, one year from six to ten, six months after that ([Akashvani News](https://newsonair.gov.in/govt-revises-puc-certificate-validity-extends-renewal-intervals-for-bs-vi-vehicles-for-six-months/)). Certificates issued earlier keep their old validity until first renewal ([Business Standard](https://www.business-standard.com/india-news/puc-certificate-validity-bs6-vehicles-central-motor-vehicles-rules-2026-126111900632_1.html)). Store the printed expiry date; do not work it out.
- **Registration.** A private vehicle's registration runs 15 years and is then renewed five years at a time after inspection. A separate fitness certificate is for transport vehicles ([RTI Wiki](https://righttoinformation.wiki/apply-fitness-certificate-fc-private-vehicle-2026), secondary).
- **Insurance.** New two-wheelers carry five years of third-party cover and new cars three; own-damage cover is renewed separately ([HDFC ERGO](https://www.hdfcergo.com/blogs/two-wheeler-insurance/new-irdai-rules-for-renewing-third-party-bike-insurance), vendor). Store the date from the policy.
- **Looking up a number plate.** NIC told the Internet Freedom Foundation, in an RTI reply dated 16 October 2026, that sharing with private entities "was discontinued with effect from 01.10.2026." ([IFF](https://internetfreedom.in/who-reads-your-vehicle-record-nic-gave-us-numbers-morth-gave-us-a-generic-webpage/)). The reply gave no reason. The 2025 data sharing policy had asked for the owner's OTP consent for personal data ([Khaitan & Co](https://www.khaitanco.com/sites/default/files/2025-09/Ergo%20-%20Data%20Sharing%20policy%20-%20MoRTH%20-%2016%20Septemeber%202025.pdf), snippet only). Resellers that still sell lookups are a legal risk. Ask the customer and type it in.

### Messaging and personal data

- WhatsApp changed on 1 October 2026. In India a utility message costs ₹0.115 even inside the 24-hour window, a marketing message ₹0.8631, and each number gets 1,000 free service replies a month ([Business Standard](https://www.business-standard.com/world-news/whatsapp-business-pricing-changes-from-today-what-indian-firms-should-know-126100100165_1.html); [Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)). `wa.me` messages sent by staff from their own phone are outside this.
- DPDP Rules give "an eighteen-month period for phased compliance" ([PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655)). Main duties are read as starting 13 May 2027 (snippet only). A separate, clear notice is required. Our two unticked boxes are a good start.

## What the job card, estimate and invoice code cannot handle

Read from `src/domain` and `src/server/store` on 2026-12-29. The fixes are in [08](08-build-spec.md#build-next).

| Real case | What happens today |
|---|---|
| Customer says yes on the phone | No staff action exists; the line stays `proposed` and blocks the invoice |
| Customer declines every line and takes the car | No invoice is possible, so the job can never reach delivered |
| Free warranty or rework job | A ₹0 invoice stays unpaid because no payment can be recorded against it |
| Fleet, regular customer or insurer pays later | Delivery is refused until the invoice is fully paid |
| Insurer pays part and the customer pays the rest | One invoice, one unnamed payment list; no payer on either share |
| Unregistered or composition garage | GST is added and the paper says "Tax invoice" |
| Owner gives ₹200 off | No discount field |
| Company wants its GSTIN on the bill, or is in another state | No customer GSTIN; the supply is always treated as intra-state |
| Wrong invoice | No edit, cancel or credit note |
| Part bought from the shop next door | It must first be created in the parts master with HSN, cost and price, then bought in |
| Price of a line changes | Remove and add again; an approved line cannot be removed or edited |
| Customer changes their mind after work starts | The link still lets them decline, until the invoice exists |
| Link forwarded, or printed job card left in the car | Anyone holding it can approve or decline |
| Job is waiting for a part | No state; the ready time cannot be changed |
| Meter replaced or earlier reading mistyped | Check-in refuses a lower odometer and there is no correction |
| Temporary or unusual number plate, or a new unregistered vehicle | The number is rejected |
| Driver brings the owner's car | The vehicle moves to the driver's phone number |
| Puncture or wash visit | Delivery closes the old service due and starts a new one |

## The first hour

What a new owner must do before the software is of any use:

1. Sign in with a phone OTP on the phone already in the pocket.
2. Enter the garage name, address, UPI ID, and whether GST registered, composition or not registered.
3. Add bays and the people: one advisor, the mechanics.
4. Set the 20 labour jobs done every week with prices.
5. Bring in old customers and vehicles from a Vyapar export, Excel or the phone contacts.
6. Add the fast-moving parts, or skip and type parts on the job.
7. Make one real job card and send the customer link to the owner's own number.
8. Print the job card with its QR, or show the QR on screen.

Why they drop out:

| Cause | Evidence | Our code today |
|---|---|---|
| OTP fails or login is odd | Quotes 7, 8, 9 | OTP is shown on screen in demo mode; no real SMS |
| Empty app, no history | Reminders need past visits | No import of any kind |
| Stock must be set up before a part can be billed | Parts need HSN, cost and price first | True: a part line needs a stock item |
| Mechanics go back to paper | Two to three weeks to stop ([Codingclave](https://codingclave.com/guides/best-auto-repair-shop-software-india-2026), vendor) | Mechanics can upload job photos, but none can be tagged as old or new part |
| Setup drags | "Plan for six to ten weeks before the software earns its keep." (same, vendor) | Staff cannot be added in the app |
| Language | Quote 10; rivals offer Hindi | English only |
| Printing | Garages have A4 or thermal printers, or none (estimate) | A4-style browser print only |
| Weak network | GarageBook and Mechanic Mate sell offline use | Online only; photos up to 5 MB are not compressed |

## Where we can win

Approval and reminders alone will not sell. Three things we saw nobody show well in what we read. "Nobody" is our judgement from public pages, not from testing each product.

1. **An approval record that survives an argument.** Every line with the price shown, who said yes or no, how (link, phone, counter), when, and any later price change asking again. A one-page record the customer and owner can both open. Rivals advertise approval; none we read shows a record of phone approvals.
2. **A handover pack behind the same QR.** Check-in photos, fault photo, new part photo, "old parts returned" or "old parts kept, reason", bill, balance, and a gate pass number. The customer's doubt is "was it really changed", and this answers it.
3. **A vehicle page the customer keeps.** One permanent link per vehicle with visits, declined work and due dates for service, PUC and insurance. The customer can correct the odometer and the dates. That gives true reminders without a government lookup, and brings the customer back to this garage.

A fourth, smaller: honest bills for unregistered and composition garages, including non-GST parts purchases (quote 3).

## What changed since docs/04 (corrections)

| Old statement | Where | Correction |
|---|---|---|
| Customer replies within 24 hours are free; utility about ₹0.115 | 04, 05 | From 1 October 2026 in-window utility is charged; only 1,000 service replies per number are free |
| Vehicle data lookup by licensed provider; ₹299 a month add-on | 01, 05 | Private VAHAN and SARATHI sharing reported stopped from 1 October 2026. Remove the add-on |
| RAMP ₹9,870 a year is the low anchor | 04, 05 | Excludes GST. Lower: Mechanic Mate ₹1,999, GarageBook ₹6,500 including GST |
| Bay plan "matches RAMP on price but adds approvals, status and reminders" | 05 | GarageBook has these for less |
| Credit (udhaar) ledger partial | README | A vehicle cannot be delivered with any balance, so there is no credit |
| "Export all job cards and customers to Excel any time" | 06 | No export exists |
| "We import your last year's bills"; "Advisors use voice in Hindi" | 06, 01 | Neither exists |
| Bay, Workshop and Pro include wash subscriptions, insurance tracker, incentives, Tally export | 05 | None is built. Do not sell them |
| Service due by vehicle type (car, bike, EV) | 06 | One interval per garage, so bikes get the car figure |
| PUC not mentioned | 04 | New validity from 16 November 2026 |

## Sources not reachable

- Team-BHP threads: HTTP 403. Nothing from them is quoted.
- Capterra (GaragePlug reviews, India pages) and Software Advice (Autorox): HTTP 403. Figures from them are snippet only or carried from docs/04.
- Autorox pricing page: 404. TTN pricing page: 404. GarageBox base prices did not come through as text.
- Techjockey GaragePlug reviews: 404.
- Meta's India rate card file was not opened; rates come from Meta's documentation page and Business Standard.
- No source found for: parts margin, mechanic incentive rules, fleet credit terms, gate pass practice, independent garage waiting times, two-wheeler bill per visit at independent shops.
- Not checked: whether UPI apps refuse `upi://pay` links to a personal UPI ID. Test with a real garage before relying on the pay button.
