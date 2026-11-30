# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Recruiters and hiring managers scanning fast, and founders/peers reading for range — weighted equally (confirmed by user). Situation: they arrive from a link or the site nav, usually on desktop, deciding in under a minute whether Piam is worth a conversation.

## Product Purpose
cursorboy.com is Piam Parekh's personal portfolio. The /experience surface answers "where has he been" — professional roles and campus/side pursuits — while being a page people remember (confirmed by user: "a memorable page — a showpiece that happens to carry a resume").

## Positioning
A security-native builder's history: broke into systems from age twelve (won his first national CTF at 13, 2017), now builds and ships products end to end. The chronology itself — kid CTF winner to forward-deployed security engineer — is the claim competitors cannot copy.

## Operating Context
Site is a Next.js App Router project. Content is data-driven from src/content/portfolio.ts (`experience` array, `track: "pro" | "campus"`). Site chrome: header with all four pages, a next-page band at the foot of each page, one persistent flock of cursors that forms each page.

## Capabilities and Constraints
- Two experience tracks: Professional (8 roles, 2022–now, ends at Alaris Security FDE intern) and Campus & beyond (Eagle Scout, 2017 national CTF win, CTF competitor since 2018, Consult Your Community, Sigma Eta Pi).
- Chronology must read oldest → now (explicit user requirement).
- Entries carry LinkedIn-style facts: role, org, span, computed duration, prose detail, skills. Some orgs have logos in /public/logos/, others use drawn SVG marks.
- No em dashes anywhere in visible copy (explicit user rule). No round pills (user hates them). No emojis as UI.
- Details may be collapsible; bullet-point lists in the fold-out are rejected (prose only).

## Brand Commitments
- Name: cursorboy / Piam Parekh. Voice: plain-spoken, a little playful, concrete.
- The cursor is the brand. World, tokens and rules live in DESIGN.md (the old cream ground and grain were replaced at the user's request).
- Rejected by user: terracotta/orange accents; Fraunces (and the cream+serif+terracotta look generally); Bricolage Grotesque ("AI generated"); round pills; the chat feature; multi-colour pages, tool docks and draggable toys (too much going on).

## Evidence on Hand
All real: role data in src/content/portfolio.ts; logos in public/logos/ (teachshare, doordash, ucsb, cyc, sigma-eta-pi, neuraniche, brains-motion, alaris); durations computed from real spans. No testimonials, no invented metrics. Alaris details are thin (title, span, two tags) — do not fabricate more.

## Product Principles
- The chronology is the story; never obscure oldest → now.
- Facts stay LinkedIn-verifiable; presentation can be as bold as it likes.
- Scan-speed and memorability are co-equal: a recruiter gets the facts in 30 seconds, everyone remembers the page.
- Data lives in portfolio.ts; the surface renders it, never hardcodes it.
