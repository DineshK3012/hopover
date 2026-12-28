# Dating / Social-Discovery System Design Research (for Hopover)

Researched 2026-12-15. Primary sources preferred; secondary sources and anything unverified are marked **[secondary]** or **[unverified]**. Read directly (full text) for this doc: Tinder Geosharding Part 1, Tinder Keepalive, Grindr Hazelcast chat routing. Others are from search summaries of the cited pages.

Hopover context: adults in the same airport terminal, sessions of about 1–4 h, mutual match then chat then optional cafe meetup, dating or networking modes.

---

## 1. Tinder

### Architecture summary
- **Recommendations on Elasticsearch, geosharded.** It started as one ES cluster, one index, and 5 default shards. That stopped scaling, so Tinder split users into "geoshards" built from **Google S2 cells**, sized by a **load score** (active users, query volume) so that shards are balanced rather than equal in area. Queries are geo-bounded (max radius 100 mi) and hit only the geoshards that intersect the search circle. They found performance scales roughly linearly as index size shrinks. Part 2: they chose **multi-index in one cluster** over multi-cluster, and report about 20x more computation capacity. Part 3: a mapping datastore tracks which geoshard each user doc lives in, so it stays consistent when users move.
  - https://medium.com/tinder/geosharded-recommendations-part-1-sharding-approach-d5d54e0ec77a
  - https://medium.com/tinder/geosharded-recommendations-part-2-architecture-3396a8a7efb
  - https://medium.com/tinder/geosharded-recommendations-part-3-consistency-2d2cb2f0594b
  - Later ES 8 migration: https://lifeattinder.com/blog/tinders-migration-to-elasticsearch-8
- **Real-time delivery ("Project Keepalive", 2019).** The app used to **poll every 2 s**. Now a backend service emits a small **"Nudge"** ("something is new"). A lightweight HTTP gateway wraps it in a **Protobuf**, it is published to **NATS** with **user ID as the subject**, so every device of that user receives it, and it goes out over **WebSockets** (Go, on Kubernetes). The client then **fetches** the actual data over REST. Nudges are best-effort, and the client still polls periodically as a safety net. Average latency fell from 1.2 s to about 300 ms, and polling traffic dropped sharply. Lessons: WebSocket pods are stateful, so they need slow, graceful rollouts to avoid reconnect storms; they hit **host conntrack limits**; they had to tune the Go HTTP client; and NATS showed "slow consumer" issues at scale. They rejected MQTT brokers (Mosquitto: no clustering; HiveMQ: not OSS; emqttd: Erlang out of scope).
  - https://medium.com/tinder/how-tinder-delivers-your-matches-and-messages-at-scale-504049f22ce0
- **Scarlet.** A declarative Kotlin WebSocket client for Android (Retrofit-style interface, lifecycle-aware reconnects, backoff). Tinder says it handles billions of messages a day. It has had little activity since about 2022 **[secondary]**.
  - https://github.com/Tinder/Scarlet , https://medium.com/tinder/taming-websocket-with-scarlet-f01125427677
- **TAG (Tinder API Gateway, 2022).** A JVM framework on **Spring Cloud Gateway** (WebFlux). Each team configures its own gateway instance from prebuilt filters (auth, rate limiting, request scanning, and so on), which replaced a patchwork of third-party gateways. They evaluated AWS API Gateway, Kong, Apigee, and Tyk **[secondary]**.
  - https://medium.com/tinder/how-we-built-the-tinder-api-gateway-831c6ca5ceca ; summary https://blog.bytebytego.com/p/how-tinders-api-gateway-handles-a
- **Kubernetes migration (2017–2019).** About 200 services, roughly 1,000 nodes, 15k pods, and 48k containers **[secondary figures]**. Pain points were DNS (about 250k rps, which forced tuning), Flannel, and ELB. Envoy sidecars helped.
  - https://medium.com/@TinderEng/tinders-move-to-kubernetes-cda2a6372f44
- **Trust and safety.** Photo Verification moved to **video selfie + liveness via a third-party vendor**, with the verification pipeline on Tinder's own infrastructure. **Face Check (FaceTec liveness + face match to profile photos + duplicate-account detection)** is now mandatory for new users in the US (started in California in 2025). "Are You Sure?" is an ML prompt on harmful opening lines; Match Group reports that 17% of prompted users edited or deleted the message. "Does This Bother You?" flags received messages. LLM fine-tuning (LoRA) is used for violation detection; the talk warns that generative AI weakens hash and similarity-based detection.
  - https://techcrunch.com/2023/04/25/tinders-verification-process-will-now-use-ai-and-video-selfies/
  - https://policies.tinder.com/faq-mandatory-liveness-check/intl/en
  - https://www.biometricupdate.com/202510/match-group-making-face-liveness-mandatory-for-us-tinder-users
  - https://www.axios.com/2025/06/30/tinder-face-check-safety
  - https://www.zenml.io/llmops-database/scaling-trust-and-safety-using-llms-at-tinder **[secondary]** ; https://ai.engineer/talks/ai-frontiers-in-trust-and-safety-combatting-multifaceted-harm-on-tinder-at-scale
  - Critical view: US Senate JEC minority report https://www.jec.senate.gov/public/_cache/files/28a087ac-734e-4e4b-af8b-c9bc58cf82a4/outmatched---tinder-scammers-and-match-group-s-efforts-to-catch-up.pdf
- **Location privacy history.** In 2013 the API returned exact lat/long of other users. The first fix returned `distance_mi` as a 64-bit double, which still allowed **trilateration within about 100 ft** (Include Security, 2014). The final fix computes distance server-side, rounds it, and snaps locations to a grid (Heaton, 2018).
  - https://blog.includesecurity.com/2014/02/how-i-was-able-to-track-location-of-any.html
  - https://robertheaton.com/2018/07/09/how-tinder-keeps-your-location-a-bit-private/

### Copy
- S2 cells as the spatial key (Hopover can use a terminal or airside-zone ID as the shard key, with S2 or H3 inside it for "near gate X").
- The Nudge pattern: a tiny push of "something changed" plus the client re-fetching from the source of truth, with periodic polling as a fallback.
- User-ID-as-topic pub/sub so every device of a user gets the event.
- Graceful drain for WebSocket pods.

### Avoid
- Returning raw coordinates or high-precision distance.
- Building a custom gateway or Kubernetes platform before you have scale (Tinder did that with hundreds of engineers).

---

## 2. Bumble / Badoo

### Architecture summary
- **Stack [indirect, from job postings]:** backend services in **C/C++, PHP, and Go** (moving toward Go), gRPC between services, a TypeScript/Go **BFF** layer serving GraphQL/REST, and Kafka and event-driven designs in some teams. Badoo reported uploading over 10M photos a day (2019).
  - https://jobs.lever.co/bumbleinc/be9d6094-613d-4ba1-b50b-0938cb444822 ; https://jobs.lever.co/bumbleinc/601a39c6-5822-4cfb-a8bc-d74dc14f95d8 ; https://medium.com/bumble-tech/deep-neural-networks-and-image-captioning-data-science-25b24645947f
  - **[unverified]** No public Bumble or Badoo post on chat infrastructure was found.
- **Private Detector:** an EfficientNetV2 classifier, launched in the app in 2019, that **blurs lewd images in chat** and lets the recipient choose to view, block, or report. It was **open-sourced in Oct 2022 (Apache-2.0)** with training code and a pretrained model. The ">98% accuracy" figure comes from press **[secondary]**.
  - https://github.com/bumble-tech/private-detector
  - https://medium.com/bumble-tech/bumble-inc-open-sources-private-detector-and-makes-another-step-towards-a-safer-internet-for-women-8e6cdb111d81
  - https://techcrunch.com/2022/10/24/bumble-open-sourced-its-ai-that-detects-unsolicited-nudes/
- **Photo verification:** Badoo (2016) asked for a selfie in a **requested random pose**, then human moderators compared it with profile photos. Bumble added verification in 2015 and **ID verification** later (around 2024). The vendor is not public **[unverified]**.
  - https://techcrunch.com/2016/03/25/badoo-launches-photo-verification-for-safer-more-efficient-online-dating/
  - https://idtechwire.com/bumble-adds-id-verification-to-fight-dating-app-romance-scams/
- **Location vulnerabilities:** In 2021 Robert Heaton showed that Bumble's **floored** distances still allowed trilateration. It was fixed in 72 h. His recommended fix is to snap coordinates to a about 0.1° grid, compute distance between the snapped points, then round. In 2024 KU Leuven found **oracle trilateration** in Badoo and Bumble (binary "within X km" filters leaked position); Bumble says it fixed this in 2023.
  - https://robertheaton.com/bumble-vulnerability
  - https://www.theregister.com/2021/08/26/bumble_location_leak/
  - https://techcrunch.com/2024/07/31/bumble-and-hinge-allowed-stalkers-to-pinpoint-users-locations-down-to-2-meters-researchers-say
- **Bumble BFF:** the same app and infrastructure with a separate mode or graph for friendship (and formerly Bizz for networking). It now runs as a separate BFF app **[secondary]**. This is relevant to Hopover's dating/networking modes: keep the pools strictly separate.

### Copy
- Use the open-source Private Detector (or an equivalent) to **blur incoming images by default** in chat.
- Use pose-challenge selfies to make verification spoof-resistant.

### Avoid
- Distance filters that act as binary oracles. Any "within N" filter, sort order, or distance label can be queried repeatedly by a spoofed client.

---

## 3. Hinge

### Architecture summary
- **"Most Compatible" (2018):** a modified **Gale–Shapley** stable-matching algorithm. Because the market is not strictly two-sided, TechCrunch reports a "stable roommates"-style variant. It produces one daily recommendation built from learned preferences (likes, skips, and so on), and early tests showed users were 8x more likely to go on dates. Implementation details are not public **[secondary]**.
  - https://techcrunch.com/2018/07/11/hinge-employs-new-algorithm-to-find-your-most-compatible-match/ (canonical form of https://techcrunch.com/?p=1668547)
  - https://blogs.cornell.edu/info2040/2021/09/30/hinge-and-its-implementation-of-the-gale-shapley-algorithm **[secondary, student blog]**
- **Likes on specific content:** you like or comment on a **specific photo or prompt**, not a whole profile. The like object therefore carries `(target_content_id, optional comment)`, and the receiver sees that context. Related features: "Convo Starters" (tips, not auto-sent), Prompt Feedback, and Roses/Standouts (priority likes) **[secondary for Roses]**.
  - https://hinge.co/newsroom/convo-starters ; https://help.hinge.co/hc/en-us/articles/46735258688659-What-are-Convo-Starters ; https://hinge.co/newsroom/about-prompt-feedback
- **Stack [indirect]:** the backend moved from a **Python monolith to Go microservices on Kubernetes** (gRPC/Protobuf, Kafka, Argo, OpenTelemetry). ML moved from EMR/Spark to **Ray on Kubernetes**, with Prometheus and Grafana for monitoring.
  - https://builtin.com/company/hinge/faq/innovation-technology-agility ; https://hinge.co/careers/jobs/senior-backend-engineer ; https://www.zenml.io/mlops-database/hinge-ml-platform-evolution-with-ray-ray-on-kubernetes-ml-platform-migration-with-argo-cd-automated-builds-and-prometheu **[secondary]**
- **Trust and safety:** Face Check (FaceTec liveness, profile-photo match, and duplicate-likeness detection) is required worldwide. UK and Australia also require facial age estimation (Online Safety Act / Social Media Minimum Age Act). If you fail, you can't use Discover or send likes.
  - https://help.hinge.co/hc/en-us/articles/45715796564243-Face-Check-Scan ; https://www.biometricupdate.com/202602/match-group-extends-facetec-liveness-to-hinge-adds-age-verification-for-uk-oz-users
- Hinge was also hit by the 2024 KU Leuven oracle-trilateration finding (since fixed).

### Copy
- Likes anchored to content ("liked your prompt: *best airport lounge?*") make good icebreakers, which matter when the window is 1–4 h.
- Gale–Shapley-style batch matching suits small, time-boxed pools. A terminal with 30 active users can run a stable-matching pass every few minutes to suggest a "top pick".
- Gate core actions (likes) on verification status.

### Avoid
- Opaque "algorithm magic" claims. Keep the ranking explainable to users.

---

## 4. Grindr

### Architecture summary
- **History [secondary]:** Ruby on Rails, then Scala/Java (2016). Chat was moving from **Erlang (likely ejabberd/XMPP-style; unverified)** to the **JVM** (2023–2025 rebuild). Storage is on AWS: DynamoDB, Aurora Postgres, ElastiCache, MSK (Kafka), and Pinpoint, with 121B chats in 2023.
  - https://www.grindr.com/blog/grindr-backend-tech-a-2023-recap-and-glimpse-into-our-2024-roadmap
  - https://aws.amazon.com/video/watch/4a299e56555/ **[secondary]** ; https://venturebeat.com/ai/how-this-mobile-app-scales-to-1m-concurrent-users-and-900m-daily-api-calls
- **Chat routing (2025, read in full).** Each client keeps one authenticated WebSocket to some `websocket-service` pod. To route across pods, each pod creates a **Hazelcast distributed topic of its own** at startup and subscribes only to that topic. A **Hazelcast distributed map** stores `user_id → {pod_ids}`, which also handles multiple devices. On send, the receiving pod persists and validates the message, looks up the recipient's pods, and publishes **only to those pods' topics**. They rejected a single shared Kafka topic consumed by all pods because per-pod throughput caps it, and they considered Akka and Redis pub/sub per pod. They note Redis (a set of pod IDs per user) plus a queue per pod is an equivalent design.
  - https://www.grindr.com/blog/optimizing-chat-systems-with-hazelcast-efficient-message-routing-for-grindr
- **Privacy incidents (what NOT to do):**
  - 2014: trilateration from exact distances (including in Egypt, where police targeted users). Grindr then added a "hide distance" option.
  - 2016: **colluding trilateration using the distance-sorted grid order** still located 67% of users within 10 m and 98% within 19 m, **even with distance hidden**. Sort order is itself a leak.
    - https://arxiv.org/pdf/1604.07850
  - 2018: location and HIV status shared with third-party SDKs and analytics. Fortune reported exposure of location data. Later, a Norwegian DPA fine under GDPR for ad-SDK data sharing **[not re-verified in this pass]**.
    - https://fortune.com/2018/09/17/grindr-exposing-users-locations-personal-information/
  - 2024 KU Leuven: still susceptible to exact-distance trilateration. Grindr said it rounds coordinates to 3 decimals (about 111 m) and that users can hide distance.
    - https://techcrunch.com/2024/07/31/bumble-and-hinge-allowed-stalkers-to-pinpoint-users-locations-down-to-2-meters-researchers-say
  - Article 19 suggested density-adaptive imprecision (show coarser distance where fewer people are around).

### Copy
- The per-pod topic plus presence-map routing (in Redis for Hopover) is the right shape for a small team's chat fan-out.

### Avoid
- Any ordering of a nearby grid by exact distance.
- Shipping sensitive attributes to ad or analytics SDKs.
- Assuming "hide distance" fixes leaks that come from sort order or filters.

---

## 5. Happn

### Architecture summary
- The product is **"crossed paths"**: it shows people whose real-world location history intersected yours (within about 250 m), with real-time updates when paths cross.
- Infrastructure (Google Cloud case study): **Compute Engine (about 500 servers)**, **Pub/Sub** for collecting location and other events, **Dataproc + BigQuery** for analysis, data in **self-managed Cassandra and MariaDB** plus Cloud Datastore, and images in object storage. Later they moved from **Cassandra to ScyllaDB**, saving cost partly through incremental snapshot backups.
  - https://cloud.google.com/customers/happn
  - https://www.scylladb.com/2022/09/01/happn-falling-in-love-with-scylladb/
- **[unverified]** The exact crossing-detection algorithm is not public. It is probably a stream join on spatial cells plus time buckets.
- Happn was listed in some 2024 KU Leuven reports of location leakage (lists vary by outlet) **[secondary]**.

### Copy
- Model location as **events** (user, cell, time bucket) on a stream, and compute "co-presence" from them rather than storing continuous tracks. For Hopover, "same terminal, same time window" is the crossing.

### Avoid
- Keeping long-lived location history. Hopover needs only the current terminal and session, so it should expire location within hours.

---

## 6. Proximity and time-limited apps

| App | How it handles short-lived / proximity discovery | Source |
|---|---|---|
| **LinkedIn Find Nearby** (2017) | Opt-in and **Bluetooth**-based. Visible only while the Nearby screen is open, and both parties must enable it. Privacy backlash at launch ("Tinder for marketers"). Current status unclear **[unverified]**. | https://www.theregister.com/2017/04/21/linkedin_bluetooth_feature_privacy_concerns/ ; https://www.askdavetaylor.com/how-to-use-linkedin-find-nearby-conference-event/ |
| **Facebook Nearby Friends** | Shut down in 2022, a sign that background location sharing has poor retention and carries privacy risk. | https://techcrunch.com/2022/05/09/facebook-to-shutter-its-nearby-friends-service-having-lost-the-friend-finding-market/ |
| **Timeleft** | Event-centric rather than browse-centric. A questionnaire-based algorithm forms groups of about 5. You can't pick people. **Venue and attendees are revealed only shortly before** the event. Paid tickets reduce no-shows, though some users still report no-shows. The algorithm is not public. | https://help.timeleft.com/hc/en-150/articles/21421681409436-How-Timeleft-Works ; https://www.axios.com/local/denver/2024/08/28/timeleft-app-denver-dinner-friends |
| **Lex** | Text-first posts ("personals") browsed by topic, hashtag, and **coarse area**. Mozilla recommends turning off iOS precise location for it. | https://www.mozillafoundation.org/en/privacynotincluded/lex/ ; https://thepinknews.com/2019/11/08/dating-app-queer-newspaper-personals-lex-tinder-instagram-personal-ads-herstory |
| **Lunchclub** | AI warm introductions for 1:1 professional meetings (a16z-backed, 2019). Traffic is now sharply down **[secondary, Dealroom]**. | https://techcrunch.com/2019/09/18/lunchclub-raises-4m-from-a16z-for-its-ai-warm-intro-service ; https://dealroom.co/companies/lunchclub/ |
| **Shapr** | Swipe-based professional networking. Status not verified in this research **[unverified]**. | n/a |

**Takeaways for short sessions.** The time-boxed or event-centric products (Timeleft, Lunchclub) do matching in **batches** and **reveal details late**. The always-on proximity products (LinkedIn Nearby, Facebook Nearby Friends) struggled with privacy and engagement. For Hopover:
- Treat a "session" as an explicit check-in: airport, terminal, departure time, and mode.
- Give it a hard TTL equal to the boarding time.
- Visibility exists only while you are checked in.
- Reveal the meetup venue only after both users confirm.

---

## 7. Trust and safety architecture (common patterns)

- **Known-bad hash matching**
  - **PhotoDNA** (Microsoft; free SaaS for qualified orgs since 2014) and **Thorn Safer** (Safer Match hash API plus ML classifiers for new CSAM; 5.3M suspected CSAM files detected across customers in 2025). Hashing only catches previously identified content, so classifiers cover new material.
    - https://en.wikipedia.org/wiki/PhotoDNA ; https://www.thorn.org/blog/safer-match/ ; https://www.thorn.org/blog/hashing-detect-child-sex-abuse-imagery/
  - US providers must report detected CSAM to NCMEC (18 U.S.C. §2258A) **[from general knowledge, not re-verified here]**.
- **Nudity / lewd classifiers:** Bumble Private Detector (open source, see above). Cloud options include AWS Rekognition moderation, Google SafeSearch, and Hive **[vendors from general knowledge; not researched]**.
- **Liveness and selfie verification:** Match Group uses **FaceTec** (Tinder, Hinge). Bumble uses pose-challenge selfies plus ID verification. Age estimation is now legally required in the UK and Australia. Other vendors (Yoti, Persona, Onfido, Veriff, AWS Rekognition Face Liveness) exist **[not researched here; Yoti not confirmed for Match]**.
- **Message-level nudges:** "Are You Sure?" (sender-side, 17% behavior change) and "Does This Bother You?" (receiver-side).
  - https://mtch.com/ (Match Group safety pages) ; https://hypebeast.com/2020/1/tinder-photo-verification-emergency-safety-feature
- **Spam and scams:** ML account-integrity models. Match reports removing about 44 spam accounts per minute (company-reported). Romance scams differ from classic spam and need behavioral models. Generative AI is defeating similarity-based detection.
  - https://arxiv.org/pdf/1905.12593 ; Senate JEC report above
- **Report queues and moderation tooling:** no primary dating-app engineering source was found **[gap]**. The standard pattern (industry practice):
  - A report creates a case with a snapshot of evidence (messages, photos at that time).
  - Cases are prioritized by severity (CSAM, threats, or minors go first, with an SLA), then routed to a human queue.
  - Actions available: warn, shadow-restrict, ban, device/phone/face-hash ban.
  - Appeals, and an audit log of moderator actions.
  - Face Check's duplicate-likeness detection shows the "ban evasion via face hash" idea in production at Match.
- **Rate limiting:** Tinder's TAG has gateway-level filters. Throttling likes and messages is standard (Hinge limits daily likes for free users; "Your Turn Limits" **[unverified]**).

---

## 8. Chat at scale: lessons for a small team

- **Discord.** MongoDB (2015) → Cassandra (by 2022: 177 nodes, trillions of messages, unpredictable latency, repairs failing) → **ScyllaDB** (72 nodes), plus a **Rust "data services" layer that coalesces requests** for hot channels. p99 historical reads went from 40–125 ms to about 15 ms. Partition key = (channel_id, time bucket), with Snowflake message IDs **[bucket detail from Discord's 2017 post, general knowledge]**. Discord's real-time gateway is **Elixir/BEAM** **[not re-verified here]**.
  - https://discord.com/blog/how-discord-stores-trillions-of-messages ; https://www.infoq.com/news/2023/06/discord-cassandra-scylladb/
- **WhatsApp.** **Erlang/BEAM on FreeBSD** reached over 2M TCP connections per server (2012) through OS and VM tuning, with a very small engineering team. Later about 1M per server as the servers did more work.
  - https://blog.whatsapp.com/1-million-is-so-2011 ; https://www.erlang-factory.com/upload/presentations/558/efsf2012-whatsapp-scaling.pdf ; https://highscalability.com/how-whatsapp-grew-to-nearly-500-million-users-11000-cores-an/
- **Slack.** Java **Channel Servers** (each channel mapped by a consistent-hash ring, config in Consul), stateful in-memory **Gateway Servers** holding client WebSockets (multi-region), Admin Servers, and **Presence Servers**. Transient events (typing) are not persisted.
  - https://slack.engineering/real-time-messaging/
- **Relevance to Hopover.** Hopover conversations are 1:1, short-lived, and low-volume per terminal, so none of the above scale is needed on day one. What transfers:
  1. One WebSocket per client, used for events only, and persist before you ack.
  2. A presence map (user → connection node) plus per-node pub/sub (Grindr/Slack pattern), implementable with Redis.
  3. Message IDs that are time-sortable (Snowflake/ULID), partitioned by conversation.
  4. Transient signals (typing, "at gate") never hit the database.
  5. Postgres is enough for messages at launch. Discord's partitioning lesson only matters at billions of rows.

---

## Lessons for Hopover (concrete design takeaways)

1. **Never send coordinates or precise distances to clients.**
   - Compute everything server-side.
   - Expose only coarse, categorical proximity ("same terminal", "near gates B10–B20"), snapped to fixed zones.
   - Don't sort the nearby list by exact distance, and don't offer fine "within X m" filters; both are trilateration oracles (Tinder 2014, Grindr 2016, Bumble 2021, KU Leuven 2024).
2. **Shard and query by airport terminal / airside zone, not by radius.**
   - A terminal ID (optionally with S2/H3 cells inside) is a natural, balanced partition key, Tinder's geoshard idea in miniature.
   - Each pool is small, so a single Postgres with PostGIS (or a plain `terminal_id` index) will do for a long time.
3. **Treat a session as an explicit, expiring check-in.**
   - The row holds `(user, airport, terminal, mode, departs_at)` and has a TTL equal to boarding time.
   - Deck, likes, and unmatched chats expire with it.
   - Verify presence with coarse GPS plus an optional boarding-pass or flight check. Do not use continuous background tracking (Happn and Facebook Nearby lessons).
4. **Keep dating and networking as separate pools and graphs.** A like in one mode must never leak into the other (the Bumble BFF/Bizz pattern).
5. **Use mutual opt-in before any contact.** Chat opens only after a mutual like (Tinder/Bumble). Hinge-style likes anchored to a prompt or photo give a ready-made icebreaker, which suits a 1–4 h window.
6. **Use the Nudge pattern for real time.** A small "something changed" event over a WebSocket, keyed by user ID, triggers a REST re-fetch. Keep periodic polling as a fallback, and always make the database the source of truth (Tinder Keepalive).
7. **Route chat with a presence map plus per-node pub/sub.** Keep `user_id → connection nodes` in Redis and give each node its own channel (Grindr/Hazelcast, Slack). Drain WebSocket nodes gracefully on deploy. Watch conntrack and file-descriptor limits.
8. **Start boring: a modular monolith on managed infrastructure.**
   - Postgres, Redis, a managed WebSocket or pub/sub layer, and S3-style storage with a CDN.
   - Skip custom gateways, Kubernetes platforms, and Elasticsearch until the metrics demand them. Tinder, Hinge, and Grindr each paid migration costs later; that cost is the price of scale they had and Hopover doesn't yet.
9. **Require liveness selfie verification before a user can like or meet.**
   - Use a vendor (FaceTec, as Match Group does, or an equivalent), plus face-match to profile photos and duplicate-face detection to stop ban evasion.
   - Plan for UK and Australia age-assurance rules.
10. **Blur incoming images by default** with an on-upload nudity classifier (Bumble's open-source Private Detector is Apache-2.0). Consider disabling image sending until there is a mutual match or a minimum chat length.
11. **Hash-match every upload against known CSAM** (PhotoDNA or Thorn Safer) from day one. Have a reporting runbook (NCMEC in the US). This is a legal obligation, not a feature.
12. **Build report-and-block as first-class architecture.**
    - Block takes effect instantly and removes both users from each other's decks.
    - A report snapshots the evidence and enters a severity-prioritized queue with an SLA.
    - Moderator actions are audited, and bans attach to account, device, phone, and face.
    - Add sender-side nudges for harmful messages ("Are You Sure?").
13. **Add safety rails specific to meetups.**
    - Suggest only **public, airside venues** (cafes) from a curated list.
    - Reveal the venue only after both users confirm (Timeleft-style late reveal).
    - Offer "share my meetup" with a trusted contact.
    - Auto-expire the meetup at boarding time.
14. **Rate-limit at the edge and per user:** likes per session, new chats per hour, messages per minute, and account creation per device and phone. Combine with behavioral spam and scam scoring; generative AI now defeats pure hash or similarity checks (Tinder T&S talk).
15. **Minimize and expire data.**
    - Delete location history and expired-session data within hours or days.
    - Never send location, orientation, or health-like attributes to ad or analytics SDKs (Grindr 2018).
    - Design for GDPR from the start, since airport users are international by definition.

### Known gaps / uncertain items
- No primary engineering sources were found for Bumble/Badoo chat, Hinge's Gale–Shapley implementation, Happn's crossing algorithm, or dating-app moderation tooling. Statements about those are inferred or secondary.
- Several figures (Tinder Kubernetes scale, TAG throughput, Private Detector accuracy) come from secondary write-ups.
- The current status of Shapr and LinkedIn Find Nearby was not verified.
