# Lead/funnel data models in HubSpot, Kommo (amoCRM), Bitrix24, Zoho CRM, Pipedrive

Research date: 2026-11-18. Limits: about 20 tool calls. Most vendor help pages were reached through search snippets or fetched summaries. Several claims rest on practitioner blogs and community threads. These are marked as such. No G2 or Capterra review pages were retrieved.

## 1. How is a lead separated from a contact/customer and from a deal?

### Takeaway
There are three families of design:
- **Separate lead record that is converted.** Zoho, Bitrix24 "Classic", Pipedrive Leads Inbox and the HubSpot Leads object work this way. The lead is a pre-qualification object. It is converted into contact + deal, or it becomes a deal.
- **Deal-first.** Kommo and Bitrix24 "Simple" work this way. Every inquiry becomes a deal card at once, linked to a contact. The pre-qualification area is only a pipeline stage ("Incoming leads"), not a separate entity.
- **Lifecycle property on the person.** HubSpot's Lifecycle Stage lives on the contact. It describes the journey and does not track the sales work.

### Cited Findings
**HubSpot (three overlapping concepts)**
- **Lifecycle Stage** is a contact property that maps the whole customer journey. **Lead Status** is the working state used in sales (New, Open, Attempted, Connected, Unqualified). — [Klipfolio](https://klipfolio.com/blog/lead-status-vs-lifecycle-stage-hubspot); [JDR Group](https://www.jdrgroup.co.uk/blog/hubspot-lead-status-lifecycle-stages-explained)
- The separate **Leads object** (Sales Hub Pro and above) has its own pipeline and stages. In many cases it replaces Lead Status. HubSpot has said it will not remove the Lead Status property. — [HubSpot Community](https://community.hubspot.com/t/lead-object-vs-lead-status-help-needed-please/133101)
- A common setup: when Lifecycle reaches SQL, a Lead record is created automatically. — [GSI](https://www.getgsi.com/blog/hubspot-leads-lifecycle-and-pipeline-stage-overview)
- Lead stages fall into four categories: Not started, In progress, Qualified, Disqualified. — [Spitfire guide](https://knowledge.spitfireinbound.com/how-do-i-create-and-manage-leads-in-hubspot) (practitioner source)
- A documented mistake is letting Lifecycle Stage and Lead Status mirror each other. — [Aptitude8](https://aptitude8.com/blog/the-difference-between-lifecycle-stages-and-lead-status)
- Pros of Leads + Deals, from a HubSpot Community expert:
  - disqualification is tracked "without polluting your deal pipeline";
  - the deal pipeline gives better forecasting;
  - one company can have many leads that feed one deal.
  
  Cons:
  - "confusing to work with 2 separate objects day to day";
  - there is a handoff at SQL;
  - if the first call already qualifies the contact, the Lead object "would indeed just complicate things."
  
  In that B2C case, about 50% of contacts were disqualified, which would clutter a deals-only pipeline. — [HubSpot Community thread](https://community.hubspot.com/t/leads-deals-or-deals-only/133382)

**Kommo (amoCRM)**
- In Kommo a "lead" *is* the sales opportunity in the pipeline, which other CRMs call a deal. A contact is the person. One contact can link to many leads. — [Kommo support: linking records](https://support.kommo.com/docs/handle-incoming-leads)
- **Incoming leads (Unsorted)** is a system stage at the front of the pipeline. The API can filter it by category (SIP/call, mail, forms, chats). When an item is accepted, it becomes a full lead in the first pipeline stage, or in a chosen stage through the API. — [Kommo API: incoming leads](https://kommo.com/developers/content/api_v4/incoming-leads); [Kommo reference](https://kommo.com/reference/incoming-leads)
- Each pipeline has its own sources and its own Incoming Leads section, for example one pipeline for web forms and another for Facebook. The stage is switched on in the pipeline editor and then becomes the first stage. — [Kommo KB: pipelines](https://www.kommo.com/support/kb/pipelines); [Kommo blog](https://www.kommo.com/blog/meet-the-new-version-of-amocrm/)
- A WhatsApp message creates a lead. A Facebook Business Page / Messenger message creates a lead. — summarized from [Kommo WhatsApp automation blog](https://www.kommo.com/blog/whatsapp-automation/) and the search above (vendor source)

**Bitrix24**
- **Simple CRM (default, all plans):** any request, call or email "immediately becomes a deal and a contact or company." It is meant for small teams. **Classic CRM:** inquiries become leads first. This separates potential customers from existing ones and adds lead forms, lead stages and lead-source analytics. It is meant for larger companies. Availability depends on the plan. — [Bitrix24 Helpdesk 17626968](https://helpdesk.bitrix24.com/open/17626968); [Helpdesk 8590929](https://helpdesk.bitrix24.com/open/8590929)
- You can switch modes at any time. Classic → Simple converts all active leads into deals + customers. You choose contact/company/both, the target pipeline, and whether open activities stay open. — [Bitrix24 Helpdesk 17626968](https://helpdesk.bitrix24.com/open/17626968)
- API: `crm.settings.mode.get` returns 1 = Classic, 2 = Simple. — [Bitrix24 API docs](https://apidocs.bitrix24.com/api-reference/crm/crm-settings-mode-get.html)
- A third-party comparison says the Simple/Classic choice "causes more confusion than any interface complaint." — [saascrmreview](https://saascrmreview.com/bitrix24-vs-hubspot/) (secondary source)

**Zoho CRM**
- Classic lead → convert. Conversion creates or links a Contact, an Account and optionally a Deal. A Deal needs Deal_Name, Closing_Date, Pipeline and Stage. Converting a lead that is already converted fails. — [Zoho Kaizen #137](https://help.zoho.com/portal/en/community/topic/kaizen-137-lead-conversion-using-zoho-crm-apis); [Zoho Convert Lead API](https://www.zoho.com/crm/help/api/convertlead.html)
- The "Lead Conversion Options" API returns matching Contacts, Accounts and Deals, so the lead can be attached to existing records instead of creating duplicates. — [Zoho Kaizen #137](https://help.zoho.com/portal/en/community/topic/kaizen-137-lead-conversion-using-zoho-crm-apis)

**Pipedrive**
- A lead is an early-stage prospect that is "not ready for your pipeline." It must link to a person or organization. Its fields are labels, value, owner and source channel. "Convert to deal" sets pipeline, visibility and value, and carries over person, org, notes and files. Bulk conversion is possible. Archive hides the lead. Deleted leads can be restored for 30 days. — [Pipedrive KB: Leads Inbox](https://support.pipedrive.com/hc/en-us/articles/360001998358-Leads)
- A deal → lead reverse conversion exists. It loses invoices, labels and history. — [Pipedrive KB: converting deals to leads](https://support.pipedrive.com/en/article/converting-deals-to-leads)

### Inferences
- For a carpet-cleaning business, the first call usually qualifies the inquiry or turns it into an order. This matches the HubSpot expert's "lead object would just complicate things" case and Bitrix24's "Simple" recommendation for small teams. A deal-first design with a pre-pipeline "incoming" stage (Kommo-style) fits that profile. A heavy convert step (Zoho-style) does not.
- A separate lead object still pays off when the disqualification rate is high (spam, out-of-area, price shoppers). It keeps the order pipeline and forecasts clean.

### Gaps
- No official HubSpot KB page on the Leads object was fetched. The direct URL returned 404, so HubSpot details come from community and practitioner sources.
- Kommo's own statement of its "deal-first" philosophy was not found. The term above describes its data model and is not a vendor quote.

## 2. Status lifecycle, lost reasons, owner assignment / round-robin, duplicate detection by phone

### Takeaway
- **Lost reasons:** every vendor has them. Whether they are mandatory varies, and making them mandatory leads to junk picks.
- **Round-robin:** native in HubSpot, Zoho (tier-limited) and Kommo (Salesbot step). Capacity-aware routing usually needs add-ons.
- **Phone-based duplicate control:** strongest in Kommo (built for messaging) and Bitrix24. Zoho's dedupe misses contacts that were created directly.

### Cited Findings
**Lost / disqualification reasons**
- HubSpot: the Leads object has a default property "Disqualification Reason" (an editable list) and a separate "Lead Disqualification Note." — [HubSpot KB: default lead properties](https://knowledge.hubspot.com/properties/hubspots-default-lead-properties)
- Practitioner SOPs say the Disqualified stage opens a panel where the reason is required and the note is optional. — [HPI SOP](https://blog.hpiinc.com/knowledge/lead-object-sop); [Spitfire](https://knowledge.spitfireinbound.com/how-do-i-create-and-manage-leads-in-hubspot)
- Older HubSpot threads (2021–2023) say required fields could not be set on lifecycle/status changes. These may now be out of date. — [HubSpot Community](https://community.hubspot.com/t/required-fields-based-on-lifecycle-stage-or-lead-status/30506.md)
- HubSpot deal pipelines can require the closed-lost reason through stage rules. — [Babelquest](https://www.babelquest.co.uk/en/hubspot-hacks/the-lead-disqualification-feedback-loop)
- Pipedrive: lost reasons exist on **deals**, where mandatory mode is a user complaint because it slows closing. — [Pipedrive Community 13999](https://community.pipedrive.com/discussion/13999/reason-for-loss-mandatory-to-optional)
- Pipedrive **leads** have no lost status, only archive. A required archive reason is an open feature request. The workaround is a custom "Archive Reason" field plus an automation. — [Pipedrive Community 8199](https://community.pipedrive.com/discussion/comment/8199); [Community 39938](https://community.pipedrive.com/discussion/comment/39938) (older threads, may have changed)
- Kommo: loss reasons are account-level records (id, name, sort) exposed by the API. The win/loss report shows lost counts and values per stage. — [Kommo API: loss reasons](https://developers.kommo.com/reference/loss-reasons.md); [Kommo win-loss statistics](https://support.kommo.com/docs/win-loss-statistics.md)
- When a lost reason is required, reps "sometimes pick the first dropdown option just to get past the requirement" (third-party observation). — reported in search results; no single authoritative URL. Treat as anecdotal.

**Owner assignment / round-robin**
- HubSpot: workflows have a native round-robin "rotate record to owner" action. — [Resonate](https://www.resonatehq.com/blog/lead-routing-in-hubspot); [Octave](https://www.octavehq.com/post/hubspot-lead-routing-automation-best-practices) (practitioner sources)
- Zoho assignment rules:
  - up to 10 rules per layout, 5 active;
  - round-robin restarts from the first user when the list changes;
  - no capacity or weighting;
  - may be missing on Free/Standard;
  - run only on records from import, web forms and API.
  
  — [CodeStringers](https://www.codestringers.com/articles/zoho-crm-assignment-rules-explained) (partner source)
- Kommo: Salesbot has a "Round Robin" step. Its sequence resets when actions are edited. — [Kommo Salesbot overview](https://www.kommo.com/support/crm/salesbot-step-and-action-types/)
- One guide says online-only (presence-based) distribution in Kommo needs a third-party add-on ("Peresmenka"). — [VentasBoost](https://ventas-boost.com/en/blog/lead-distribution-in-kommo/) (unverified)
- Bitrix24: an unofficial example routes each new request to the operator with the fewest active cards, using webhooks. — [forum post](https://www.hongkongdata.store/viewtopic.php?t=9272) (low reliability)
- Pipedrive: the lead owner is a field (bulk-editable), and visibility is controlled by groups. — [Pipedrive KB](https://support.pipedrive.com/hc/en-us/articles/360001998358-Leads)

**Duplicates / merge by phone**
- Kommo:
  - duplicate control checks new incoming leads (phone matching) once a channel is connected;
  - options include creating a new lead or merging;
  - "Big Data" ML mode merges automatically, but only when at least one duplicate is in the Incoming leads stage;
  - manual merge handles up to 5 records, auto merge 2 at a time.
  
  — [Kommo: set up duplicate control](https://support.kommo.com/docs/set-up-duplicate-control); [Kommo: find and merge duplicates](https://support.kommo.com/docs/find-and-merge-duplicates)
- Bitrix24:
  - automatic merge of leads, contacts and companies runs only on close matches (name, company, phone, email); leads must be at the same stage; the scan runs daily;
  - records with a matching phone are flagged in Duplicate Control and can be marked "not a duplicate";
  - deals merge only manually;
  - only admins or users with edit+delete rights can merge.
  
  — [Bitrix24 Helpdesk 18346126](https://helpdesk.bitrix24.com/open/18346126/); [Helpdesk FAQ 25755219](https://helpdesk.bitrix24.com/open/25755219/)
- Bitrix24 "repeat lead": the API pattern `crm.duplicate.findbycomm` checks phone/email across leads, contacts and companies before a new lead is created. — [Bitrix24 API: add repeat lead](https://apidocs.bitrix24.com/tutorials/crm/how-to-add-crm-objects/how-to-add-repeat-lead.html)
- Zoho:
  - conversion returns `DUPLICATE_DATA` if a contact with the same unique field already exists;
  - dedupe covers only leads and converted leads, not contacts that were added directly;
  - the workaround needs Enterprise custom functions.
  
  — [Zoho Kaizen #137](https://help.zoho.com/portal/en/community/topic/kaizen-137-lead-conversion-using-zoho-crm-apis); [Zoho CRM Hack #15](https://help.zoho.com/portal/en/community/topic/crm-hack-15-how-to-check-for-duplicates-for-contacts-that-are-not-converted-from-leads-15?page=2)

### Inferences
- Phone is the natural dedupe key for Telegram- and call-heavy SMB markets. The messaging-first CRMs (Kommo, Bitrix24) put phone matching at the intake point, before a record enters the pipeline. That is cheaper than cleaning up later.
- Kommo auto-merges only while a duplicate is still in "Incoming". This is a useful safety rule: do not auto-merge records that are already being worked.

### Gaps
- I did not confirm whether Kommo or Bitrix24 can make a loss reason mandatory.
- Zoho lost/junk lead statuses were not researched in detail.
- HubSpot and Pipedrive phone-based duplicate behaviour was not researched.

## 3. Speed-to-lead / first-response time and SLA alerts

### Takeaway
- Only HubSpot clearly ships a native "lead response time" measure, and it has a known blind spot: the clock starts at owner assignment, not at arrival.
- For the others, response-time measurement is either chat-channel-specific or built with automations. No native lead SLA alert was confirmed in any vendor docs found.

### Cited Findings
- HubSpot has a "Lead response time" contact property. It is measured from owner assignment to the first qualifying engagement, so "every minute before the lead gets assigned is invisible." — [HubSpot Community: speed to lead](https://community.hubspot.com/t/speed-to-lead/90605); [Resonate](https://www.resonatehq.com/blog/lead-routing-in-hubspot)
- A report path exists under Sales Analytics → Coach reps & teams → Lead response time. An older thread says HubSpot "does not record this time." — [HubSpot Community 31154](https://community.hubspot.com/t/reporting-on-sales-first-response-time-in-hubspot/31154) (possibly outdated)
- Common workarounds:
  - a workflow-stamped "first rep assigned" timestamp compared against the first buyer-facing touch (email, call, meeting — not task creation);
  - business-hours response time is hard to get natively.
  
  — [HubSpot Community 98359](https://community.hubspot.com/t/how-do-i-accurately-track-lead-response-times-in-hubspot-workflows/98359)
- Benchmarks seen in practitioner content: under 5 minutes for demo requests, under 15 minutes for trials (vendor blog). An HBR-cited claim says a reply within 5 minutes makes a lead about 21× more likely to qualify than at 30 minutes (third-party citation, original not checked). — [emailanalytics](https://emailanalytics.com/lead-response-time/); [setsmart Kommo review](https://setsmart.io/blog/kommo-review)
- Kommo: third-party guides list "time until first human response" or "average first response time" as metrics to track. No built-in lead report was confirmed. — [Loop Kommo guide](https://loop.com.sg/knowledge/kommo-crm-guide/); [setsmart](https://setsmart.io/blog/kommo-review)

### Inferences
- A design that stamps `received_at` at intake, then `assigned_at` and `first_contact_at` (first real call or message), avoids HubSpot's blind spot. Business-hours-aware SLA is a known gap in the market.

### Gaps
- Bitrix24 Open Channels queue/response-time settings and Zoho SLA or escalation features were not found in this pass.
- Pipedrive has no native lead response metric as far as found (not confirmed).

## 4. Source attribution: lead source, UTM, first vs last touch, revenue back to ads (incl. Meta lead ads, click-to-message)

### Takeaway
- Every CRM has a "source" field.
- Only HubSpot ships multi-touch revenue attribution, and it is web-session based.
- UTM capture is mostly DIY (hidden form fields) in Pipedrive and Zoho.
- Click-to-WhatsApp / click-to-message attribution needs the Meta webhook `referral` data (`source_id` = ad ID, `ctwa_clid`). No vendor captures it natively end-to-end. Kommo is the closest, through its Meta Conversions API sync.

### Cited Findings
- HubSpot:
  - "Original Source" is the first touch and "Latest Source" the most recent;
  - both are browser-tracking based, so a blocked, declined or cross-device first visit is lost;
  - attribution reports offer about 9 models (first, last, U, W, full path, time decay, J shapes).
  
  — [Cometly guide](https://www.cometly.com/post/marketing-attribution-hubspot); [LeadJourney](https://leadjourney.io/blog/hubspot-marketing-hub-attribution-explained); [HubSpot KB: ads attribution](https://knowledge.hubspot.com/articles/kcs_article/ads/ads-attribution-in-hubspot)
- HubSpot + Meta Lead Ads: Original Source drill-down usually stops at campaign level. Ad set and ad name are not kept by default. The workaround is hidden form fields mapped to contact properties. — [HubSpot Community](https://community.hubspot.com/t5/Ads/Capturing-Meta-Ads-Interaction-Data-Campaign-Ad-Set-Ad-Name-into/td-p/1233464)
- Click-to-WhatsApp: attribution data is in the webhook's `referral` object (`source_id`, `ctwa_clid`). Native BSP/CRM integrations sync threads but do not send stage conversion events back to Meta CAPI. — [CustomerLabs](https://www.customerlabs.com/blog/how-to-connect-ctwa-chats-to-ad-campaigns-and-crm/); [MetricFixer](https://metricfixer.com/publications/analytics-conversion-tracking/track-click-to-whatsapp-ads-campaign-ad-creative-without-website) (vendor sources)
- Kommo: it is a Meta Business Partner. The Meta Conversions API can sync click-to-message ad events back to Events Manager. — summarized from search results citing Kommo support (page not fetched directly)
- Pipedrive:
  - `source_origin` / `source_origin_id` are system-set and read-only (Import, API, Web forms, Chatbot, Campaigns…);
  - `source_channel` is editable from an admin-defined list;
  - renaming a default channel keeps the internal ID;
  - there is no native UTM capture, so UTMs go through hidden fields into custom Person fields (utm_source/medium/campaign, gclid, fbclid) or tools such as Outfunnel or GA Connector.
  
  — [Pipedrive KB: lead source](https://support.pipedrive.com/en/article/lead-source-deals); [Pipedrive Community 6872](https://community.pipedrive.com/discussion/6872/utm-leadsource-tracking-for-webforms); [SourceLoop](https://sourceloop.ai/help/push-utms-to-pipedrive/)
- Zoho:
  - Meta lead ads arrive through Zoho Social Lead Gen or the LeadChain marketplace app (field mapping, Leads Access in Meta);
  - storing the Meta Lead ID in a CRM field is recommended;
  - old threads say Zoho Social Lead Gen ignored assignment rules (workaround: rule on Lead Source = "Facebook Ads"), and later replies say it now can;
  - a partner suggests a source picklist plus a separate campaign field.
  
  — [Zoho Community: FB Lead Ads](https://help.zoho.com/portal/en/community/topic/integration-with-facebook-lead-ads); [Codroid](https://codroiditlabs.com/zoho-crm-facebook-lead-ads/)
- Bitrix24 Classic mode's stated benefit includes lead-source analytics ("where customers come from"). — [Bitrix24 Helpdesk](https://helpdesk.bitrix24.com/open/17626968)

### Inferences
- Pipedrive's split is worth copying: a **system-set, immutable origin** (how the record entered) plus a **human-editable channel** (marketing source). Storing raw ad identifiers (ad ID, `ctwa_clid`, Meta lead ID, UTM set) on the lead at intake is what makes revenue attribution possible later. Every vendor that lacks this needs workarounds.
- For a business whose leads come mostly from Telegram, Instagram DMs and calls, web-session first-touch (HubSpot-style) is mostly irrelevant. Attribution has to come from the messaging channel or ad referral payloads and from tracked phone numbers.

### Gaps
- Telegram ad attribution (Telegram Ads has no click ID comparable to `ctwa_clid`) was not researched.
- Bitrix24 UTM capture (it has a "UTM" field set on deals/leads — unverified) and Kommo's native UTM fields were not confirmed in this pass.

## 5. Reported weaknesses and common complaints

### Takeaway
The recurring complaints are:
- two-object confusion (lead vs deal);
- pipelines cluttered when deals are created too early;
- mode-choice confusion (Bitrix24);
- forced required fields producing junk data;
- weak native UTM/attribution;
- no lost status for leads (Pipedrive).

Review-site (G2/Capterra) evidence was not gathered.

### Cited Findings
- Two objects are "confusing day to day" and hard to onboard; there is a handoff friction at SQL. — [HubSpot Community](https://community.hubspot.com/t/leads-deals-or-deals-only/133382)
- HubSpot's design is deal-centric: "When you're working aged leads, you don't have deals"; there is no power dialer at any tier. — [howtoworkleads](https://www.howtoworkleads.com/blog/hubspot-crm-leads-review) (practitioner review)
- Creating deals too early clutters pipelines. Reusing deal stage names on leads causes reporting errors. — [Protocol80](https://www.protocol80.com/blog/hubspot-leads-vs-deals)
- Data pollution: HubSpot stores dead or typo'd emails and bills them as marketing contacts. Bitrix24 lets bad leads into the pipeline and wastes call time. Bitrix24's Simple/Classic choice is the biggest source of confusion. Bitrix24 "needs training." — [saascrmreview](https://saascrmreview.com/bitrix24-vs-hubspot/) (secondary)
- A mandatory lost reason slows reps (Pipedrive deals). — [Pipedrive Community](https://community.pipedrive.com/discussion/13999/reason-for-loss-mandatory-to-optional)
- Pipedrive leads can only be converted or archived. Archive reasons are not tracked natively. — [Pipedrive Community](https://community.pipedrive.com/discussion/comment/39938)
- Zoho: dedupe gaps for directly added contacts; round-robin ignores capacity; rules don't run on manually created records. — [Zoho Community](https://help.zoho.com/portal/en/community/topic/crm-hack-15-how-to-check-for-duplicates-for-contacts-that-are-not-converted-from-leads-15?page=2); [CodeStringers](https://www.codestringers.com/articles/zoho-crm-assignment-rules-explained)

### Inferences
- "Unused leads" usually come from two things: leads that are never assigned (no SLA clock), and leads that cannot be closed without friction (no lost status, or forced junk reasons). A design with a quick close path that still records a short reason, plus visible ageing, targets both.

### Gaps
- No Kommo-specific complaints were found. G2/Capterra pages were not retrieved for any vendor.
- No quantitative data was found on how many CRM leads go unworked.
