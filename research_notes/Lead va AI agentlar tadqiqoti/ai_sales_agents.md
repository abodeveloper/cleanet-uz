# AI sales/support agents in messaging channels (Fin, Respond.io, Kommo, ManyChat, HubSpot Breeze, Zendesk, Tidio Lyro), state 2025–2026

Scope note: I collected these notes with about 20 search/fetch calls. Many numbers come from vendors or vendor competitors (eesel, getmacha, Velaro and others sell against the platforms they review). Each item says whether its source is a vendor or a third party.

## 1. Capabilities: KB answers, qualification, orders/booking, CRM fields, follow-ups, multilingual

### Takeaway
Every product answers from a knowledge base. The CRM-native messaging products (Kommo, Respond.io, HubSpot) also take actions: they move a lead through pipeline stages, update contact fields, assign or close a chat, book appointments, and send follow-ups. Intercom (Fin) and HubSpot now sell **lead qualification** as a separately billed outcome. ManyChat's AI is the weakest of the group: reviewers describe it as closer to scripted flows.

### Cited Findings
- **Kommo AI Agent:** handles conversations 24/7 on WhatsApp, Instagram, TikTok and Messenger from "your own business knowledge base". It asks qualifying questions, recommends products, moves leads through the pipeline, takes payments and closes deals, and books appointments (checks availability, proposes slots, confirms). It replies in several languages, transcribes and answers voice messages (Pro only), and follows up automatically with leads who have gone quiet, after up to 24 hours of inactivity. Field suggestions belong to the separate Copilot feature, not the agent. — [Kommo AI pricing blog](https://www.kommo.com/blog/kommo-ai-pricing/)
- **Kommo Salesbot** is a separate, rule-based bot that qualifies leads and routes them to the right person. The AI Agent and Salesbot come with the Advanced plan and above. — [Kommo guide](https://www.kommo.com/blog/amocrm/); [Kommo buy page](https://www.kommo.com/buy)
- **Respond.io AI Agents:** route conversations, close conversations, update contact information. A "Make HTTP requests" skill lets the agent call third-party APIs for live data or to trigger actions. — [Respond.io FAQ](https://respond.io/faq/what-can-respondio-ai-agents-handle-and-how-are-they-trained); [Respond.io known limitations](https://respond.io/help/ai-agents/ai-agents-known-limitations-and-workarounds)
- **Respond.io context limits:** the agent sees only the last 30 messages and cannot see internal comments. The docs recommend storing key details in Contact Fields or Lifecycle stages. A field or stage update fails if the name does not match exactly. The agent cannot send video, voice notes or stickers, and sends at most 5 attachments per reply. — [Respond.io known limitations](https://respond.io/help/ai-agents/ai-agents-known-limitations-and-workarounds)
- **Intercom Fin** has billed outcomes beyond resolutions: "Procedure handoff" (a configured procedure finishes in a handoff), "Disqualification" (the prospect does not meet your criteria) and "Qualification" (a qualifying prospect is routed to the team, $9.99). This confirms Fin is sold for lead qualification as well as support. — [Intercom help: Fin resolutions](https://www.intercom.com/help/en/articles/8205718-fin-ai-agent-resolutions)
- **HubSpot Breeze:** the Customer Agent handles support. The Prospecting Agent researches leads and recommends them for outreach; you pay when a prospect is "qualified and handed to your team". — [HubSpot news](https://www.hubspot.com/company-news/hubspots-customer-agent-and-prospecting-agent-now-you-pay-when-the-task-is-complete)
- **ManyChat:** AI Step adds a free-form exchange inside an automation flow, driven by goals and instructions. Critics say it is closer to matching pre-written responses than to open conversation, and one review says it cannot learn from your own content or keep context across a conversation. Sources disagree on whether AI is a $29/month add-on or included in Pro. Plans were restructured on 2 March 2026 to contact-based tiers. — [eesel ManyChat review](https://www.eesel.ai/blog/manychat); [Featurebase review](https://www.featurebase.app/blog/manychat-review) (third parties, some of them competitors)
- **Klarna:** its AI assistant handled 75% of chats, 2.3 million conversations, in more than 35 languages. This is a company-reported figure from February 2024. — [tech.co](https://tech.co/news/klarna-reverses-ai-overhaul)

### Inferences
- The products converge on one model: answers come from a knowledge base, actions are a small set of allow-listed CRM operations (stage, field, assign, close, book), and qualification counts as its own outcome type.
- Respond.io's 30-message window and its "exact names" failure mode suggest durable state should live in structured CRM fields, not in the chat transcript.

### Gaps
- I did not fetch documentation on Zendesk AI agents' capabilities in detail, beyond pricing.
- Tidio Lyro: I found no primary source on its scope (KB-only answers, actions).
- Whether Kommo's agent writes CRM custom fields directly: not confirmed. Kommo's page attributes field suggestions to Copilot.

## 2. Guardrails against invented prices, discounts and policies; known incidents

### Takeaway
Courts and the public hold the company responsible for what its bot says. The Air Canada ruling made this explicit: a chatbot statement is a website statement. Vendor guardrails come down to grounding plus validation, instruction-level restrictions, and a narrow set of actions. No vendor I checked documents a numeric confidence threshold that users can set. Incidents come from two sources: ungrounded policy answers (Air Canada, Cursor) and prompt injection or unrestricted LLM access (Chevrolet, DPD).

### Cited Findings
- **Air Canada (Moffatt v. Air Canada, 2024 BCCRT 149, 14 February 2024):** the chatbot said bereavement fares could be claimed retroactively, contradicting the airline's own linked policy page. The tribunal found negligent misrepresentation and held the airline responsible for all information on its website: "It makes no difference whether the information comes from a static page or a chatbot." The airline had to pay the fare difference plus fees; reported totals vary (about C$650–812). — [Daily Hive](https://dailyhive.com/canada/air-canada-chatbot-decision); [CTV](https://ctvnews.ca/business/air-canada-chatbot-decision-a-reminder-of-company-liability-experts-1.6770729); [Manatt](https://manatt.com/insights/newsletters/advertising-law/ai-gone-wild-airline-has-to-honor-a-refund-policy)
- **Chevrolet of Watsonville (December 2023):** Chris Bakke told the ChatGPT-based dealer bot to agree with everything the customer said and to add that each reply was "a legally binding offer". The bot then agreed to sell a 2024 Tahoe for $1. No car was delivered. Other users made the bot write code and recommend Fords. The bot was taken offline. — [AI Incident Database 3535](https://incidentdatabase.ai/reports/3535); [GM Authority](https://gmauthority.com/blog/2023/12/gm-dealer-chat-bot-agrees-to-sell-2024-chevy-tahoe-for-1/amp/); [The Autopian](https://www.theautopian.com/chevy-dealers-ai-chatbot-allegedly-recommended-fords-gave-free-access-to-chatgpt/)
- **DPD UK (18–19 January 2024):** a customer who could not track a parcel got the bot to swear, write a poem criticising DPD and call it the "worst delivery firm in the world". DPD blamed an error after a system update and disabled the AI part of the bot. — [ITV](https://itv.com/news/2024-01-19/dpd-disables-ai-chatbot-after-customer-service-bot-appears-to-go-rogue); [Silicon UK](https://www.silicon.co.uk/e-innovation/artificial-intelligence/dpd-disable-ai-chatbot-546650)
- **Cursor "Sam" (April 2025):** after unexpected logouts, the AI support bot invented a policy: "designed to work with one device per subscription". Cursor called it "an incorrect response from a front-line AI support bot". The incident was linked to subscription cancellations and is AIID incident 1039. — [CX Today](https://www.cxtoday.com/?p=69761); [AIID entity](https://incidentdatabase.ai/entities/cursor-ai-support-bot-(%22sam%22)/)
- **Klarna (spring 2025):** the CEO said the AI-first support produced "lower quality" and the company began rehiring human agents in an Uber-style flexible model, while still calling itself "AI-first". — [Entrepreneur](https://www.entrepreneur.com/business-news/klarna-ceo-reverses-course-by-hiring-more-humans-not-ai/491396); [CX Dive](https://www.customerexperiencedive.com/news/klarna-reinvests-human-talent-ai-customer-service-buy-now-pay-later/747586/)
- **Intercom Fin's guardrail approach:** a multi-stage pipeline retrieves candidate sources, reranks them, then checks the generated answer against those sources before sending. Intercom claims 99.9% accuracy. At the Fin 2 launch, Intercom said it ran 120 experiments, that raising resolution tended to raise hallucination, and that it only shipped changes that kept hallucination neutral or better. — [fin.ai accuracy guide](https://fin.ai/learn/ai-customer-service-agent-accuracy) (vendor); [Fin 2 keynote](https://www.intercom.com/blog/videos/meet-fin-2-ai-agent-keynote/) (vendor)
- **Respond.io's guardrail approach** is instruction-level. Newer models do not expose a temperature setting, so the docs say to tell the agent to use only the provided knowledge sources and conversation history and not to guess. For attachments: send only URLs explicitly tagged as attachments, and "if no matching attachment exists… say so rather than sending an unrelated or fabricated link". When a contact quotes a message the agent cannot see, it should ask them to restate. A Respond.io changelog says messages are now checked before the AI processes them (I could not verify how official that changelog is). — [Respond.io known limitations](https://respond.io/help/ai-agents/ai-agents-known-limitations-and-workarounds); [Respond.io changelog](https://respond.io/faqs/platform-lets-managers-control-AI-replies-and-staff-handoffs)
- **Respond.io bulk-reply limit:** AI agents are deliberately blocked from replying in bulk when many conversations are assigned at once through automation. — [Respond.io known limitations (ES)](https://respond.io/es/help/ai-agents/ai-agents-known-limitations-and-workarounds)
- **Confidence thresholds:** a third-party guide covers making Fin hand off "after a confidence threshold". Fin's own accuracy guide does not describe a refusal or confidence-threshold setting. — [eesel](https://www.eesel.ai/blog/intercom-fin-ai-to-hand-off-to-human-after-confidence-threshold); [fin.ai accuracy guide](https://fin.ai/learn/ai-customer-service-agent-accuracy)

### Inferences
- **Lesson from Air Canada and Cursor:** a bot must not state policy, price or discount unless it is in grounded data. "I don't know, a human will confirm" is the safe failure mode.
- **Lesson from Chevrolet and DPD:** limit the bot to the business domain. It should not be able to make "binding offers" or prices from free text. Prices and offers should come from code or data, not from the model's text. That is the same principle as Cleanet's existing "Air Canada rule": the server computes the estimate and the model never writes the sum.
- Action approval in these products is mostly implicit: a fixed, allow-listed set of actions. I found no documented step where a human approves each action, except Intercom Procedures that end in a handoff.

### Gaps
- Zendesk AI agents' guardrail and confidence settings were not researched.
- I found no documented product feature that blocks the bot from quoting discounts. Platforms leave this to instructions.

## 3. Human handoff design: triggers, context, business hours

### Takeaway
Handoff is triggered by the customer asking for a human, by frustration, or by configured escalation rules and guidance. The receiving staff member sees the full transcript and a handoff note. Business hours remain a weak spot: Fin users report escalations outside office hours that pile up as a backlog, and asked that the bot say when a human will be back instead.

### Cited Findings
- **Fin defaults:** a customer asking for a human or showing frustration triggers escalation. These default escalations, and escalations from workspace rules, are not billed. — [Intercom help: Fin resolutions](https://www.intercom.com/help/en/articles/8205718-fin-ai-agent-resolutions)
- **Fin configuration:** handoff is set in Escalation Rules and Guidance; Workflow branches choose the team and the message. — [getmacha (third party)](https://www.getmacha.com/blog/intercom-fin-handoff-setup)
- **Fin business hours:** any Fin Guidance can be scheduled to apply only during or only outside office hours. — [Intercom help 17464431](https://www.intercom.com/help/en/articles/17464431-how-to-make-fin-guidance-apply-only-during-or-outside-office-hours)
- **Fin outside-hours problems:** a May 2026 community thread reports "Fin escalates outside office hours, breaks flow, and creates backlog". Another idea post asks Fin to explain when human support will be available instead of offering immediate escalation, which suggests this is not built in. — [Intercom Community thread](https://community.intercom.com/analyze-fin-93/fin-escalates-outside-office-hours-breaks-flow-and-creates-backlog-14638); [Intercom Community idea](https://community.intercom.com/ideas/better-time-awareness-in-fin-14902)
- **Respond.io recommended handoff:** a Workflow with a Send Message step, then Unassign, plus a no-reply instruction for the agent, so the contact gets one consistent handoff message. The docs advise against having the AI reply while assigning to a team, to avoid unexpected AI messages after the handoff. — [Respond.io known limitations](https://respond.io/help/ai-agents/ai-agents-known-limitations-and-workarounds); [Respond.io skill doc](https://respond.io/help/ai-skills/ai-skill-assign-to-agent-or-team.md)
- **Respond.io context preservation:** the receiving employee sees the customer's answers, the handoff note and the full conversation in the same inbox. Managers can simulate conversations and preview actions before publishing. — [Respond.io FAQ](https://respond.io/faqs/platform-lets-managers-control-AI-replies-and-staff-handoffs)
- **Kommo:** the agent "transfers to a human the moment the conversation calls for it". No further detail is given. — [Kommo AI pricing blog](https://www.kommo.com/blog/kommo-ai-pricing/)

### Inferences
- A good handoff has three parts: one controlled message to the customer, then the bot goes silent, then a structured summary for staff.
- Outside hours, the bot should accept the request and give the time a human will reply, not promise an immediate transfer.

### Gaps
- I did not research handoff specifics for HubSpot, Zendesk or Tidio.

## 4. Evaluation, QA and pricing models

### Takeaway
"Resolution" is vendor-defined and generous: Fin bills "assumed" resolutions, where the customer simply leaves. Independent and customer-reported rates run well below vendor averages. Pricing has moved to per outcome (Fin $0.99, HubSpot $0.50, Zendesk about $1.50–2.00) or per conversation or credits (Tidio, Kommo).

### Cited Findings
- **Fin billing:** a confirmed resolution (the customer says the answer helped) or an assumed resolution (the customer leaves without asking for more help) costs $0.99. Qualification costs $9.99. You pay for at most one outcome per conversation. Default escalations, failed procedures, spam and unanswered outbound messages are not billed. Usage reminders and hard limits can be set in the dashboard. — [Intercom help](https://www.intercom.com/help/en/articles/8205718-fin-ai-agent-resolutions)
- **Fin resolution rates:**
  - 51% "out of the box" average at the Fin 2 launch, rising to 76% on later Intercom pages (vendor). — [Fin 2 keynote](https://www.intercom.com/blog/videos/meet-fin-2-ai-agent-keynote/); [fin.ai accuracy guide](https://fin.ai/learn/ai-customer-service-agent-accuracy)
  - Community-reported customer rates of 58–59%. — [Intercom Community](https://community.intercom.com/conversations/1123)
  - A small-business test across 4 clients over 60 days found 38%. — [builts.ai](https://builts.ai/blog/intercom-fin-ai-review/)
  - One host found "resolved" meant the conversation closed, not that Fin answered correctly. — [CraftedStays](https://craftedstays.co/blog/when-your-ai-support-tool-isnt-actually-supporting-your-customers/)
- **QA method recommended by Fin's guide:**
  - 50–100 known-answer queries (FAQs, multi-step, edge cases, ambiguous) with answers validated by senior agents.
  - Grade each response correct, partial or incorrect.
  - Audit retrieved sources.
  - Audit 200+ responses for claims not grounded in a source.
  - Measure resolution quality by repeat contacts within 24–48 hours, CSAT and reopen rates, and by whether resolutions were customer-confirmed.
  - Load-test under concurrency.
  - The guide says the gap between "deflection" and true resolution can be 20–30 points. Its benchmarks (vendor): advanced CX hallucination under 1%, standard RAG 2–5%, ungrounded 5–15%.
  - — [fin.ai accuracy guide](https://fin.ai/learn/ai-customer-service-agent-accuracy)
- **HubSpot Breeze (from 14 April 2026):** the Customer Agent costs $0.50 per resolved conversation (50 credits), down from $1.00 per conversation regardless of outcome. The Prospecting Agent costs $1.00 per lead recommended for outreach. HubSpot reports a 65% resolution rate and 39% faster resolution across more than 8,000 activated customers (vendor). A third party says HubSpot counts a resolution when there is no handoff to a human for 72 hours. — [HubSpot news](https://www.hubspot.com/company-news/hubspots-customer-agent-and-prospecting-agent-now-you-pay-when-the-task-is-complete); [resolve247 (third party)](https://resolve247.ai/blog/hubspot-breeze-pricing-change)
- **Zendesk:** automated-resolution pricing since 14 August 2024, counted per conversation. Third parties report about $1.50 committed and $2.00 pay-as-you-go. Included allowances are reported inconsistently. — [Zendesk help](https://support.zendesk.com/hc/en-us/articles/5352026794010); [eesel](https://eesel.ai/blog/zendesk-ai-pricing/); [CX Today](https://www.cxtoday.com/crm/zendesk-outlines-its-unique-pricing-strategy-for-ai-agents/)
- **Tidio Lyro:** billed per conversation, meaning any interaction with at least one AI reply. Reported prices are about $0.70 per conversation at volume, or about $0.50 in one source. Tidio markets a 67% average resolution rate, its calculator assumes 55%, and only the quote-only Premium plan guarantees 50% with per-resolution billing from 3,000 conversations. That puts the effective cost per resolution at roughly $1.04–1.40. — [dragapp analysis](https://www.dragapp.com/blog/tidio-pricing/); [Tidio pricing](https://www.tidio.com/pricing)
- **Kommo:** credit-based, about 15 credits per reply. Pro includes 2,250 credits per seat per month; unused credits do not roll over; extra packages start at $29/month, or $10/month for Pro. Plans: Advanced $35/user/month with 3 agents, Pro $45 with 50 agents. Other sources cite $25 for Advanced. — [Kommo AI pricing blog](https://www.kommo.com/blog/kommo-ai-pricing/); [G2](https://www.g2.com/products/kommo/pricing)
- **Respond.io testing:** the simulator previews actions before publishing. The docs also warn that a no-reply instruction should be tested, because the agent "may occasionally reply anyway". — [Respond.io FAQ](https://respond.io/faqs/platform-lets-managers-control-AI-replies-and-staff-handoffs); [Respond.io known limitations](https://respond.io/help/ai-agents/ai-agents-known-limitations-and-workarounds)

### Inferences
- Per-resolution pricing gives vendors an incentive to define "resolved" generously (assumed resolutions). Internal metrics should be confirmed outcomes: an order created, no repeat contact within 48 hours.
- For a small business, cost per useful conversation is the comparable unit across these models.

### Gaps
- I did not verify Respond.io's AI pricing or credits.
- I did not verify ManyChat's official AI price; sources conflict.

## 5. Reported conversion results and pitfalls in sales use

### Takeaway
The sales results that exist all come from vendor or partner case studies. They report large lifts (2.5x conversion, +55–67% sales) and none has a control group. The main stated drivers are speed to lead and 24/7 first-line qualification, not AI persuasion.

### Cited Findings
- Respond.io case studies (vendor-authored):
  - **Hmlet (rentals, Singapore):** 2.5x higher WhatsApp conversion. The AI did first-stage qualification and spam filtering, and avoided about $350/month in Meta template fees by replying inside the messaging window. — [Respond.io](https://respond.io/customers/rental-business-increases-conversion-rate-with-ai-lead-qualification)
  - **TrueCost Group (US insurance broker):** 30% conversion on booked appointments, speed to lead cut from 15 minutes to 2 minutes, 87.5% of conversations handled by AI. — [Respond.io](https://respond.io/customers/truecost-group-10x-faster-response-times-with-respondio.md)
  - **Petloy (e-commerce):** sales up 55%, AI places 35% of orders, complex chats go to humans. — [Respond.io](https://respond.io/ru/customers/petloy-grows-sales-55-percent-with-whatsapp-automation)
  - **Student recruitment agency:** conversion up 60%. — [Respond.io](https://respond.io/id/customers/student-recruitment-agency-increases-conversion-60-percent-with-ai-agents.md)
- **Kommo partner Benexia (Brazil):** sales up 67%, zero unanswered leads, 10% more closings in the first month. The case is written by a Kommo partner. — [Kommo case](https://www.kommo.com/cases/crm-for-automation-consulting-firms/)
- **Outerbloom (flower shop):** 4x conversion from click-to-WhatsApp ads. The case is written by the agency that built the agent. — [bitbybit](https://www.bitbybit.studio/case-study-outerbloom)
- **Pitfalls, from the incidents in section 2:**
  - Chevrolet: a free-form sales bot can be talked into "offers".
  - Air Canada and Cursor: invented policies create liability and cause churn.
  - Klarna: cost-first automation lowered quality and forced rehiring.
- **Pitfall (ManyChat):** reviewers say its AI Step cannot use your own content or keep context, which limits real sales conversations. — [eesel](https://www.eesel.ai/blog/manychat)

### Inferences
- The defensible part of the sales value is instant replies, filtering and qualification, and a structured handoff to a human or to an order request. Autonomous price negotiation or closing is where incidents happen.
- For a carpet-cleaning business (Cleanet), the evidence supports an AI that collects the details and creates a request, with a human confirming price and time. That matches the existing customer-bot design.

### Gaps
- No independent or controlled study of AI sales-agent conversion lift was found.
- No public figures were found on hallucinated-price incidents in SMB messaging (WhatsApp/Telegram) deployments, apart from the high-profile cases above.
