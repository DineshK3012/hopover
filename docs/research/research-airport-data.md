# Airport data: where it comes from

Research of 28 Dec 2026, for Hopover. Not legal advice: the licence and airport-rule points need the lawyer's check.

## 1. Short answer

Nobody sells a ready-made, storable map of Delhi T3. We build our own airport data in layers:

| Layer | What it is | Pilot source | Later |
|---|---|---|---|
| 1. Airport list | IATA/ICAO code, name, city, coordinates, timezone | OurAirports (public domain), timezone from coordinates | Same; buy IATA codes only if a contract needs them |
| 2. Terminal and zone outlines | The geofences check-in uses: terminal, landside/airside, domestic/international, pier, zone | **Drawn by us** over satellite images, the AAI aerodrome charts and our own GPS walks | Official CAD or map data from the airport (DIAL partnership) |
| 3. Gates and piers | Gate numbers per pier and zone | Our own list from airport signs and the DIAL site; OSM gates only as a guide | Airport data feed |
| 4. Live terminal and gate per flight | Which terminal and gate a flight uses today | Flight API, cached only (AeroDataBox, $19/month) | Same or a bigger provider |
| 5. Facilities | Toilets, help desks, prayer rooms, lounges | Written down on our own trips | Airport data |
| 6. Venues | Cafés, restaurants, shops, hours | Later: our trips, then concessionaire and DIAL agreements | Partner feeds |
| 7. Full indoor map | Floors, rooms, walkways for "how do I get there" | Later | DIAL's own map data, or a vendor such as Mapbox, Mappedin or MapsIndoors |

For the pilot, the app only needs layers 1 to 4. Matching works on "inside T3, airside, international, zone B". It does not need a blue dot on a floor plan.

## 2. What exists for Delhi T3 today

**Layout keeps changing, so it must be data, not code.**
- T3 has four piers, A to D. Pier C started international flights in Sept 2026 (arrivals first, departures later). T3 now has three international piers and one domestic pier. Which pier stays domestic is not confirmed (probably D). [Construction World](https://www.constructionworld.in/transport-infrastructure/aviation-and-airport-infra/delhi-airport-opens-pier-c-for-international-operations/97362)
- T1 fully reopened in April 2025; T2 reopened on 26 Oct 2025 after refurbishment. Since then T3 has all international flights plus Air India and some IndiGo domestic flights; IndiGo is split across all three terminals. [Business Standard](https://www.business-standard.com/industry/aviation/delhi-airport-terminal-2-reopens-october-26-2025-125091500699_1.html), [Live from a Lounge](https://livefromalounge.com/indigo-delhi-airport-operations-split-2025/)
- **What this means for us:** a zone's domestic/international status needs start and end dates, and the terminal comes from the boarding pass or the flight API, never from the airline.

**Official sources (DIAL):**
- Interactive and static terminal maps for T1, T2 and T3 at [newdelhiairport.in](https://www.newdelhiairport.in/airport-guide/terminal-maps/). They are images and a viewer: no download, no data file, no public API.
- Shop and dine lists at [/shop](https://www.newdelhiairport.in/shop/) and [/eat-and-dine](https://www.newdelhiairport.in/eat-and-dine/). The data loads from DIAL's backend. **Don't scrape it**: it is DIAL's content, and we haven't checked the site terms.
- DIAL has 3D indoor maps in its terminal kiosks and in its apps (flyDEL, and GMR's HOI). So the airport owns detailed map data. A DIAL partnership is the best route to it.

**OpenStreetMap (checked live with Overpass, 28 Dec 2026):**
- Has T3 outlines, including "Terminal 3 Domestic" and "Terminal 3 (International)".
- 55 to 77 gate points around VIDP (the count depends on the search area); only 29 have a gate number (15 to 62, with gaps). They sit on the pier edges.
- Only about 13 shops and 18 food places inside T3, against 128+ in third-party lists. Hardly any opening hours. Floor levels 0 to 3 are used.
- **Verdict:** good as a visual guide, too thin to rely on.

**Google and Apple indoor maps:** no evidence that either has an indoor map of DEL T3. Open both apps on your next trip to check. Even if one exists, neither lets other apps use or store its indoor data. [Apple FAQ](https://register.apple.com/resources/indoor/program/faq)

**Mumbai and Bengaluru:** similar picture. Official passenger guides with maps and shop lists ([CSMIA](https://csmia.adaniairports.com/passenger-guide.aspx)), no data or API found. Bengaluru's official pages weren't checked.

## 3. Sources compared

| Source | Gives | Licence for our app | Price | Use it for |
|---|---|---|---|---|
| [OurAirports](https://ourairports.com/data/) | Airport codes, names, coordinates. No timezone, terminals or gates | Public domain | Free, updated nightly | **Airport list** |
| [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder) | Timezone areas | ODbL; we store only the name ("Asia/Kolkata") | Free | **Timezone** per airport |
| OpenFlights | Codes plus timezones | ODbL | Free | Skip: data is years old |
| [OpenStreetMap](https://wiki.openstreetmap.org/wiki/Key:aeroway) | Terminal outlines, gates, some shops | ODbL: attribution; changed copies we publish must stay open | Free | **Guide only**, kept as a separate layer |
| Microsoft / Google building footprints | Building outlines | Permissive / CC BY | Free | Guide for drawing |
| [AAI eAIP India](https://aim-india.aai.aero/) | Official aerodrome, apron and stand charts (PDF) | Free to view; redistribution not confirmed | Free | Guide for drawing pier and stand positions |
| IATA / ICAO code lists | Official codes | Paid contract | Quote | Only if a partner needs it |
| [AeroDataBox](https://aerodatabox.com/pricing/) | Flight status with terminal, gate, delay | Cache up to 7 days; no permanent copies | $19 / $99 / $499 a month | **Live terminal and gate** |
| [FlightAware AeroAPI](https://www.flightaware.com/commercial/aeroapi/) | Same, bigger | Standard plan for apps, from $100/month | Per call | Backup provider |
| Mapbox Indoor Airport Maps (launched Jul 2026) | Rendered indoor tiles of 200+ airports | Show only, no storing | 10k free requests/month, then $7 per 1k | Later; ask whether DEL is covered |
| Mappedin, MapsIndoors | Indoor map platforms with React Native SDKs | Map made from the airport's own CAD | Quote | Later, at airports that already have maps |
| Atrius, Pointr, Situm, Navigine | Indoor maps and positioning | Need the airport as partner | Quote | Later |
| Google Places | Venue details | Only the place ID may be stored long-term | Per call | Link venues, don't copy them |
| Foursquare Places | Venue details | Terms not checked | 10k free calls | Maybe for discovery |

## 4. How we store it

Use **IMDF-shaped tables** in PostGIS. IMDF is the indoor-map standard (OGC), plain GeoJSON underneath. Vendor or airport data can then be loaded straight in later, and React Native can draw it with MapLibre (open source, no per-user fee). [OGC IMDF](https://docs.ogc.org/cs/20-094/index.html)

Changes to plan into the data model (`geo` schema) when we set up the project:

| Table | Change | Why |
|---|---|---|
| `geo.airports` | Add `ourairports_id`, `source`, `verified_at` | Trace back to the source |
| `geo.terminals` | Add `source`, `verified_at`, `confidence_m` (how far GPS may be off at the edge) | Our own drawing vs imported |
| `geo.zones` | Add `pier`, `valid_from`, `valid_to` | Pier C changed from domestic to international |
| `geo.levels` (new) | Floor number, name, outline per terminal | IMDF "level"; for the map later |
| `geo.gates` (new) | Gate number, pier, zone, optional point | Users can say "near gate 42"; walk times |
| `geo.amenities` (new, replaces `help_desks`) | Toilet, help desk, police, medical, prayer room, smoking room, lounge | IMDF "amenity"; Safety screen and map |
| `geo.data_sources` (new) | Source, licence, attribution text, date fetched | Licence tracking and the attribution screen |

**Licence rule we follow:** geofences we draw ourselves stay ours. Anything copied from OSM sits in its own layer with "© OpenStreetMap contributors" shown in the app. We never mix OSM shapes into our own geofences. Flight-API data is cached, never stored for good.

## 5. Collecting data on your trips

You can only go airside with a ticket. The visitor ticket (₹100, 3 hours) covers only the arrivals meet-and-greet area, which is landside, and visitor entry was suspended nationwide in May 2025 (current status not confirmed). [Air India](https://www.airindia.com/in/en/travel-information/airport-information/delhi.html)

**Rules for the trips (important):**
- June 2026 reports say new rules ban filming at security checkpoints, boarding gates and other restricted areas. Penalties go up to a no-fly ban; public areas such as food courts and concourses stay allowed. We couldn't find the official DGCA or BCAS text. [Onmanorama](https://www.onmanorama.com/travel/travel-news/2026/06/02/indian-airports-impose-strict-filming-ban.html)
- So on trips: **no photos or video for mapping**, especially near security and gates. Write notes in the app instead (zone, nearest gate number, café name, hours from the menu board).
- Logging GPS on your own phone isn't covered by any rule we found. It's the same as any maps app, but check with the lawyer.
- A full survey with photos needs written permission from DIAL (and possibly BCAS).

**Trip checklist (about 1 hour airside):**
1. Before the trip: we add the airport's outline and zones in the admin console.
2. Turn on "survey mode" in the test build. It records GPS readings with accuracy every 10 seconds. You tap your zone when you pass a sign.
3. Walk each pier once, slowly.
4. Write down gate ranges per pier, cafés, help desks and toilets in the app's notes.
5. Check Google Maps and Apple Maps for an indoor map of the terminal.
6. After the trip: we redraw zone edges from the readings and set the confidence distance.

## 6. Plan by stage

1. **Now, at home:** load the OurAirports list for India; draw a test airport near you; draw DEL T3 from satellite images and the AAI charts (piers A–D, with domestic/international areas and dates).
2. **Every trip:** survey mode and notes, as above.
3. **Before the pilot:** approach DIAL with a pitch: their official map data and venue list in return for aggregate footfall and meetup insight. Without them we still launch on our drawn zones.
4. **After the pilot:** indoor map from DIAL or a vendor; venue feeds from concessionaires (GMR Hospitality has the T3 food contract to 2036; SSP and Devyani run others; Encalm runs a lounge).

## 7. Not confirmed

- Which T3 pier stays domestic, and exact gate numbers per pier.
- Whether Google, Apple or Mapbox have DEL T3 indoors.
- AAI eAIP redistribution terms; DIAL website terms.
- The official text of the 2026 filming rules; whether visitor entry is back.
- AeroDataBox's terminal fields on airport records (flight records do have them).
- Who runs Delhi Duty Free today.
