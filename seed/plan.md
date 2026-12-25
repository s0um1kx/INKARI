# INKARI: business plan

**Indic-first handwriting-to-OpenType font atelier for Bengali, Hindi, and English.**

Raising a $250,000 Pre-seed round on a post-money SAFE. Built Dec 25, 2026 from the files in seed/.

| Key number | |
| --- | ---: |
| The raise | $250,000 Pre-seed |
| Market (TAM / SAM / SOM) | $475M / $30M / $600K |
| Take rate | 100% of a $10.00 font export |
| Contribution per font export | $9.25 |
| LTV:CAC | 3.85x (LTV $23.13, CAC $6.00) |
| CAC payback | 1.3 months |
| Revenue, years 1 to 3 | $50,800 / $214,310 / $463,100 |
| Breakeven | month 17 (May 2028) |
| Peak burn | $10,720.50 a month (month 4) |
| Runway | the cash lasts all 36 months (low point $184,551 in month 16) |

## Checks

- Note: Solution text: 60, 90 are in none of the seed/ files. Check them.
- Note: Competition text: 75 is in none of the seed/ files. Check it.

## 1. Executive summary

INKARI turns real handwriting into an installable OpenType (.otf) font with first-class support for Bengali, Hindi, and English. Existing font-maker apps force ads between letters, lock finished fonts behind subscriptions, or ignore Indic scripts. INKARI keeps an MIT open-source core and offers a hosted $10 one-time commercial export tier with zero accounts, zero ads, and zero AI training on uploaded handwriting. We are raising a $250,000 pre-seed on a post-money SAFE to validate paid designer demand, harden Indic shaping, and reach breakeven in month 17 (May 2028) under our stated model assumptions.

**Team.** Soumik, Founder, Product & Engineering. Built INKARI's open-source Bengali, Hindi, and English handwriting-to-OTF web studio.

## 2. Problem

Designers, wedding stationers, and writers working in Bengali and Hindi have no fast way to turn their real handwriting into a usable font. Mainstream font-maker apps focus on Latin alphabets and push ads or recurring paywalls. In recent India App Store reviews read on December 25, 2026, 16 of 20 one- and two-star reviews for Fontmaker mention forced ads (80.0%), and 12 of 15 one- and two-star reviews for Fonts Art mention paywalls and pricing (80.0%). On the US App Store, 11 of 27 one- and two-star reviews for iFontMaker mention limited tools and support (40.7%), and reviewers note missing non-Latin script support alongside crashes.

What the competitors' own reviews say (seed/competitors.json, 2026-12-25):

- Fontmaker: 16 of 20 recent 1 and 2 star reviews mention forced ads.
- Fonts Art: 12 of 15 recent 1 and 2 star reviews mention paywalls and pricing.
- iFontMaker: 11 of 27 recent 1 and 2 star reviews mention limited tools and support.

## 3. Solution

INKARI runs a two-stage browser studio: print a standardized A4 guideline sheet (60 cells for Bengali or Hindi, 90 cells for English), write by hand, and upload a phone photo. Four corner fiducials deskew the capture, Potrace traces ink strokes into vector outlines, and the compiler builds an installable OpenType (.otf) file. Photos are deleted right after compilation, and compiled fonts expire after 30 days. Users get live specimen testing, a shareable preview link, and ready-to-paste @font-face CSS without creating an account.

- Bengali, Hindi, English grids with auto-deskew
- Zero accounts, ads, or AI training
- Live specimen and @font-face export

## 4. Market

India has 950 million active internet users (IAMAI-Kantar benchmark reported by IBEF and Times of India, 2025-2026), and 98% consume Indic-language content. India also counts 4,200 registered UI/UX studios (NASSCOM industry tracking, 2025-2026), while the global commercial font market is $1.21 billion (Congruence Market Insights, 2025-2026). Using a top-down estimate, 950 million users times an assumed 2% creating custom graphics times an assumed $25 yearly spend equals a $475 million TAM. Bottom-up, 1 million reachable Indic-first designers, stationers, and creators times an assumed 3 exports per year at $10 equals a $30 million SAM. Winning 2% of SAM within 3 years gives a $600,000 SOM, matching roughly 9,705 active customers by year 3.

| | Size (USD) |
| --- | ---: |
| TAM, the whole market | $475,000,000 ($475M) |
| SAM, the part you can serve | $30,000,000 ($30M) |
| SOM, the part you can win | $600,000 ($600K) |

Method: top-down TAM, bottom-up SAM, SOM 2% of SAM in 3 years. The inputs and where each comes from:

| Input | Value | Source |
| --- | ---: | --- |
| Global commercial font market, 2025-2026 | $1,210,000,000 | Congruence Market Insights (congruencemarketinsights.com, 2025-2026) |
| active internet users in India | 950,000,000 | IAMAI-Kantar benchmark reported by IBEF and Times of India (2025-2026) |
| share creating custom digital or printed graphics | 2% | assumption: conservative 2% slice (19M designers, stationers, creators, and small brands); validate via survey |
| yearly spend on custom font exports | $25 a year | assumption: 2.5 exports a year at the USD 10 INKARI export price |
| Indic-first designers, stationers, and creators in India | 1,000,000 | assumption: reachable Bengali, Hindi, and English-bilingual creative pros and wedding stationers in India |
| font exports a year per customer | 3 per year | assumption: 3 custom font exports a year per active buyer for client branding and stationery |
| price per font export | $10 | assumption: USD 10 one-time font export price from inkari-office-hours.md (Rs 500 to USD 10) |
| Share of Indian internet users consuming Indic content | 98% of users | IAMAI-Kantar / IBEF and DD News India reports (2025-2026) |
| Registered UI/UX studios in India | 4,200 studios | NASSCOM industry tracking reported by Cybertize Web (2025-2026) |

## 5. Competition

App Store font makers monetize through friction rather than craft. Fontmaker (4.3 stars, 656 India ratings) shows forced ads in 16 of 20 recent 1-2 star reviews and charges weekly or annual Fontmaker+ plans. Fonts Art (4.5 stars, 43,820 India ratings) draws paywall and pricing complaints in 12 of 15 recent 1-2 star reviews, with reviewers citing Rs 999 a month or Rs 1,849 a year. iFontMaker (US lookup 1.0 star, 1 rating after App Store resets; paid upfront at $7.99 to $9.99 / Rs 799) shows limited tools and support in 11 of 27 recent 1-2 star reviews. On the web, Calligraphr requires registration and locks ligatures and over 75 characters behind Pro ($6/month billed 6 months or $10 one month), while Fontself targets Adobe Creative Cloud users. INKARI wins by removing ads, subscriptions, and login walls while focusing on Bengali and Hindi script fidelity.

| App | Rating | Ratings | Low reviews | Weak point | Evidence |
| --- | ---: | ---: | ---: | --- | --- |
| Fontmaker | 4.3 | 656 | 20 of 50 read | Forced ads | 16 of 20 mention forced ads |
| Fonts Art | 4.5 | 43,820 | 15 of 50 read | Paywalls and pricing | 12 of 15 mention paywalls and pricing |
| iFontMaker | 1.0 | 1 | 27 of 100 read | Limited tools and support | 11 of 27 mention limited tools and support |

Sources: https://itunes.apple.com/in/rss/customerreviews/page=1/id=1573791613/sortby=mostrecent/json, https://itunes.apple.com/in/rss/customerreviews/page=1/id=1480383173/sortby=mostrecent/json, https://itunes.apple.com/us/rss/customerreviews/page=1/id=377381670/sortby=mostrecent/json (pages 1-2)

## 6. Business model

While INKARI's core codebase stays MIT open-source (as stated in PRD.md), the commercial plan adds a hosted Pro export priced at $10 per font export (matching the Rs 500 to $10 wedge in inkari-office-hours.md). INKARI keeps 100% of the $10 price before variable costs: $0.60 for payment processing (3.0% plus $0.30) and $0.15 for vectorization compute and 30-day temporary hosting, totaling $0.75 per export. That leaves $9.25 contribution per font export. Assuming 0.5 exports per customer per month, 20% monthly churn, and a $6 CAC, LTV is $23.13, LTV:CAC is 3.85x, and CAC payback is 1.3 months. These unit economics are explicit assumptions to validate in a paid designer pilot.

| Per font export | |
| --- | ---: |
| Price | $10.00 |
| You keep (100% take rate) | $10.00 |
| Costs of one font export | $0.75 (payment processing (3.0% + $0.30) $0.60, compute and 30-day hosting per compile $0.15) |
| **Contribution per font export** | **$9.25** |
| Font exports per customer a month | 0.5 |
| Contribution per customer a month | $4.63 |
| CAC (cost to win one customer) | $6.00 |
| CAC payback | 1.3 months (CAC / contribution per customer a month) |
| Monthly churn | 20% |
| LTV | $23.13 (contribution per customer a month / churn) |
| **LTV:CAC** | **3.85x** |

## 7. Go-to-market

INKARI starts with zero paying customers today, so step one is direct validation rather than paid ads. First, fulfill three paid pilot fonts manually for Bengali and Hindi graphic designers and wedding stationers at $10 each to verify real willingness to pay. Second, ship an automated hosted Pro export checkout and publish real font specimens on design communities, Behance, Instagram, and GitHub to turn the open-source repo into an organic funnel. Third, scale creator partnerships with Indian typography educators, stationery studios, and regional design collectives to reach 1,810 customers by year 1, 5,399 by year 2, and 9,705 by year 3.

- Paid pilots with Bengali, Hindi stationers
- Convert GitHub and specimen traffic
- Partner with Indian design schools

## 8. Financial plan

These 36-month projections (Jan 2027 to Dec 2029) come from the founder's stated assumptions in seed/assumptions.json, not a forecast or guarantee. Starting from 0 paying customers and 120 new paid customers in month 1 (growing 15%, 8%, and 4% monthly in years 1 to 3), INKARI models 5,080 exports and $50,800 revenue in year 1, 21,431 exports and $214,310 revenue in year 2, and 46,310 exports and $463,100 revenue in year 3. Year 3 GMV ($463,100) sits under the $600,000 SOM. With a lean India-first team and $250,000 raised in month 1, peak burn is $10,721 in month 4 (Apr 2027), breakeven occurs in month 17 (May 2028), and cash never runs out across the 36 months (low point $184,551 in month 16).

| | Year 1 | Year 2 | Year 3 |
| --- | ---: | ---: | ---: |
| Font exports | 5,080 | 21,431 | 46,310 |
| GMV | $50,800 | $214,310 | $463,100 |
| Revenue | $50,800 | $214,310 | $463,100 |
| Gross profit | $46,990 | $198,237 | $428,368 |
| Opex | $104,670 | $177,252 | $240,414 |
| Net | -$57,680 | $20,985 | $187,954 |
| Cash at year end | $192,320 | $213,305 | $401,258 |

- Breakeven: month 17 (May 2028), and every month after it.
- Peak burn: $10,720.50 in month 4.
- Runway: the cash lasts all 36 months (low point $184,551 in month 16).

_From seed/model.json, Jan 2027 to Dec 2029: projections from your own assumptions, not a forecast._

## 9. Use of funds

INKARI is raising a $250,000 pre-seed on a post-money SAFE. Allocation totals $250,000: $110,000 (44.0%) for product and the Indic engine (conjunct shaping audit, hosted Pro export pipeline, and engineering hires), $70,000 (28.0%) for creator growth and marketing (designer pilots, stationery campaigns, and community lead), $45,000 (18.0%) for operations, legal, and hosting, and $25,000 (10.0%) held as a contingency reserve.

| Use | Amount | Share |
| --- | ---: | ---: |
| Product and Indic engine | $110,000 | 44% |
| Creator growth and marketing | $70,000 | 28% |
| Operations, legal and hosting | $45,000 | 18% |
| Contingency reserve | $25,000 | 10% |
| **Total** | **$250,000** | **100%** |

Adds up to the $250,000 raise.

---

_Every number in this plan comes from the files in seed/. Projections come from your own assumptions in seed/model.json: a plan, not a promise. Raising money depends on the business, and investors decide. Not investment advice._
