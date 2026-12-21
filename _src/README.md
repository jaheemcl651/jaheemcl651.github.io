# CLQ Technologies website

Static site for GitHub Pages. Edit files in `_src/`, then rebuild:

    python3 _src/build.py

That writes the finished `.html` pages and `sitemap.xml` to the repo root.
Folders that start with `_` are not published.

## Placeholders to replace (all in `_src/site.config.json`)

| Key | Now | Replace with |
|---|---|---|
| `phone_display`, `phone_tel` | (720) 599-0121 (Quo, Operations) | A toll-free Quo number, if you add one |
| `email` | hello@clqtechs.com | A real inbox on clqtechs.com |
| `lead_endpoint` | empty | n8n webhook or HubSpot form URL. **Until set, risk-check results are not sent anywhere**; "Have Jaheem call me" and "Skip it and just book" fall back to opening the visitor's email app |
| `booking_url` | empty | Calendly / Cal.com / HubSpot link. When set, the thank-you page shows "Pick a time" instead of the phone button |
| `diagnostic_value` | $750 | Confirm the "normally $750" anchor |
| `report_turnaround` | 48 hours | Confirm |
| `onsite_time` | 60 to 90 minutes | Confirm |

Also confirm in the copy:
- Business hours Mon-Fri 8am-6pm (footer)
- Service area city lists (`_src/pages/dfw-service-area.html`, `_src/partials/schema-business.html`)
- The $30/hour wage assumption in the risk check's downtime estimate (`assets/js/flow.js`, search `30`)

## The office risk check (`health-check.html`)

One question per screen, insurance-quote style. Everything lives in `assets/js/flow.js`:
the questions (`Q`), their risk points (`r`, 0 good to 3 bad), the report findings (`f`),
category weights (`CATS`) and the plain-English "what this means" text (`picture()`).

Entry points:
- `health-check.html` starts at the intro.
- `health-check.html?type=medical&zip=75074` (what the homepage start box sends) skips to the name question.
  Types: `medical`, `cpa`, `finance`, `dealer`, `other`.
- `health-check.html?quick=1` skips the questions: office type, name, size, contact, then thank-you.
- `?restart=1` clears saved progress (answers are kept in sessionStorage so a refresh doesn't lose them).

## Lead payload

One JSON POST to `lead_endpoint`:

- `source`: `risk_check` (finished the check) or `diagnostic_request` (quick path, or "Have Jaheem call me" on the results)
- `lead`: first_name, company, email, phone, zip, in_dfw, industry, staff
- `score`, `band`, `categories`, `top_findings` (risk check only)
- `recommended_tier`, `timeline`, `worries`, `in_their_words`, `answers` (question id to answer text)
- `qualified`: false when under 5 staff, outside DFW, or they have in-house IT
- `attribution`: utm_*, gclid, referrer; `seconds_to_complete`

## Tracking (Google Tag Manager events)

`check_start` (homepage start box), `check_begin`, `check_step` (each screen), `generate_lead`,
`diagnostic_request`, `day_tab`, `call_click`, plus every `data-track` button.

## Icons

Inline Tabler icons (MIT) live in `_src/icons/`. To add a new one, set
`TABLER_DIR` to an unpacked `@tabler/icons` package's `icons/` folder when building.
