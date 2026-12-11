# Vigilens — Community Issue-Reporting Platform Project Plan

A build guide for the mobile-first community reporting web app. Points 1–13 preserve the screen designs, product rules and technical decisions.

**Reading path.** Start with the glossary and Points 1–3 for product behavior. Read Points 4–8 together when implementing a feature. Points 9–13 cover testing, deployment and operations. The [build sequence and handoff](#build-sequence-and-handoff) ties each stage to its prerequisites and acceptance checks. Point 14 (Legal/Privacy) is outside the plan except for the owner-approved public privacy policy and domain verification required for Google sign-in.

**Decision status.** Confirmed decisions are the implementation baseline. An **open decision** needs an owner choice. A **feasibility check** tests a selected service against a requirement. An **optional alternative** is a proposal that requires a recorded choice before adoption. See [Open Items / Deferred Decisions](#open-items--deferred-decisions) for the affected work.

---

## Glossary — Key Terms

- **Community** — an independent group (e.g., an apartment complex, hostel, classroom) with its own issues, membership, and admins.
- **Member** — a user who has joined a community. Can post issues, upvote, rate severity, comment, rate satisfaction, and flag resolutions.
- **Admin** — a role held *within one specific community*, not account-wide. The same person can be an admin of one community and a plain member of another. Admins acknowledge/resolve issues, manage membership, and manage other admins.
- **Issue** — a single reported problem inside one community. Has one **Status** at a time, and is shown in one of three **Sections** (see mapping table below — Section is a direct lookup from Status alone, not computed from time; see the Status entry below and Point 6 for why).
- **Status** — the issue's stage in its lifecycle: **Open → Acknowledged → In Progress (optional) → Resolved → Closed**, or **Not Actionable** (displayed in the Closed section with its own stored status). The Resolved→Closed step happens automatically once the 14-day feedback window elapses with no reopen — a real status transition performed by a daily scheduled job, not a live time calculation at read time (full reasoning in Point 6).
- **Section** — where an issue is displayed: **Active, Resolved, or Closed** — unchanged, still exactly three true Sections. **Delayed is not a fourth Section** — see the Delayed entry below.
- **Reactor** — any member who has upvoted and/or commented on a given issue. This is the defined audience for status-change notifications (in addition to the original reporter).
- **Attempt** — one full resolution cycle on an issue: a resolution note + optional proof photos + its own satisfaction/flag tally. An issue gains a new Attempt each time an admin marks it Resolved.
- **Hide** — a moderation action an admin can take on a post. Requires a prior member report. **Independent of Status** — hiding does not change an issue's status or section (see note below the mapping table).
- **Not Actionable** — a terminal status for a *legitimate* issue the admin isn't going to act on. Different from Hide: no report is required, and the issue and its stated reason stay permanently visible to the community (never hidden).
- **Delayed** — a computed, cross-cutting *view* (not a Status, not a Section) surfacing Active-section issues that have sat too long in their current status without action. Same orthogonal-to-Status pattern as Hide: a delayed issue still fully belongs to Active, shown there *and* in a dedicated Delayed tab simultaneously — not moved out of Active. See Point 6 (`IssueStatusHistory`) for how it's computed and Point 3 for the tab's design.
- **Community Type/Tag** — a free descriptive label chosen at community creation (e.g., "Apartment," "Classroom," "Hostel"). **Purely informational — no feature or rule in the MVP behaves differently based on this tag.**

### Status → Section Mapping (canonical)

| Status | Section shown in | Feedback window? |
|---|---|---|
| Open | Active | — |
| Acknowledged | Active | — |
| In Progress | Active | — |
| Resolved | Resolved | Accept feedback until the current attempt’s 14-day deadline. After expiry show feedback ended until the job finalizes the issue. |
| Closed | Closed | Window over — permanent |
| Not Actionable | Closed | None — immediate and permanent |

**Note on Hide:** hiding changes who can see the post and preserves its status and section. Not Actionable stays visible with its reason. An admin can reverse a hide from the Hidden view (Point 6).

**Note on Delayed:** like Hide, Delayed doesn't appear in this table — it's not a status either. It's a computed condition ("has this Active-section issue sat too long in Open/Acknowledged/In Progress"), layered on top of Active rather than replacing or moving an issue out of it. Full design in Point 3 (UX) and Point 6 (`IssueStatusHistory`, the entity that makes this computable at all).

---

## 1. Problem & Goals

### Core Problem
Local issues get reported but rarely reach someone accountable, and reporters rarely learn what happened next. Most "report a problem" platforms fail here — reports go into a void. **Communities give every issue a home and an owner**, which is the core differentiator of this product.

### Users
- **Members** — post issues, upvote, rate severity, comment, rate satisfaction after resolution
- **Admins** — a role *per community* (not account-wide); acknowledge/update issues, mark resolved with proof, manage membership and other admins

### MVP Scope

**In scope:**
- Accounts and profiles
- Create/join communities — via invite code, open join, or approval request
- Community creator is admin by default; multiple admins allowed; **a sole admin can never vacate the role (by leaving or self-demoting) while other members exist without first promoting one of them** (unified rule, replaces an earlier silent-fallback approach — see edge case #3)
- Post issues: description, photos, video, location (text required, GPS optional)
- Upvote ("affects me too") + community severity rating (median-based)
- Comments on issues
- Status lifecycle: Open → Acknowledged → In Progress → Resolved / **Not Actionable** (legitimate issue, no action taken, reason required, fully visible)
- Separate moderation action, **Hide** — for defective content (spam, offensive/malicious, irrelevant, unverifiable), triggered only by a member report
- Three sections: **Active** (open issues) → **Resolved** (within 14-day feedback window) → **Closed** (final historical record — resolved-and-window-passed, or Not Actionable)
- **Delayed tab (added later in planning, MVP-confirmed):** a computed view surfacing Active issues stuck past a threshold (14 days by default) in Open, Acknowledged, or In Progress without action — grouped by severity tier, sorted by longest-overdue first within each tier (upvotes as tie-break). Visible to all members, same as the three true sections. Full design in Point 3; data model in Point 6.
- Post-resolution satisfaction rating; "not actually fixed" flag; auto-reopen if thresholds are met within the 14-day feedback window (exact thresholds defined in Point 3, Resolution Feedback Loop)
- Notifications to the reporter and reactors on status changes, **plus to a community's admins when an issue crosses its delay threshold** (Point 4, Background Jobs)

**Explicitly out of MVP:**
- Public / non-community posting
- Native mobile app
- Analytics dashboards
- Payments
- Minors / school-specific handling
- Government system integrations

### Success Metrics
- % of issues acknowledged within a set time (admin responsiveness) — **now concretely computable**, not just aspirational: `IssueStatusHistory` (added when designing the Delayed feature, Point 6) records exactly when each status transition happened, which is the data this metric needs and didn't have a source for until that entity existed.
- Median time from Open → Resolved
- % of communities with at least one active admin in the last 30 days
- Reporter return rate (posts a second issue)
- Average post-resolution satisfaction score per community

---

## 2. Requirements

### Functional Requirements (User Stories)

**Account**
- Sign up / log in
- Maintain a basic profile (name, optional photo)

**Community Management**
- Create a community (name, type/tag, join mode) → creator becomes first admin
- Join via invite code, open browsing, or approval request
- Admin: approve/reject join requests, generate/revoke invite codes, promote/demote admins
- Admin: edit community details
- Member: leave a community
- Admin: remove a member

**Posting Issues**
- Create an issue: required description, required severity rating, required location text (GPS pin optional), optional photos/video
- Edit/delete own issue while still Open
- Browse Active section: filter by status, sort by severity/recency/upvotes
- **Browse the Delayed tab** (added later in planning): issues stuck past threshold in Open/Acknowledged/In Progress, grouped by severity tier, sorted within each tier by longest-overdue first with upvotes as tie-break (not by recency or a blended score — see Point 3 for the reasoning)

**Interaction**
- Upvote once (togglable)
- Severity rating (4-level labeled scale — Minor / Moderate / Major / Critical — editable, displayed as community **median + vote count**)
- Comment on issues

**Status & Resolution**
- Admin changes status: Acknowledged → In Progress → Resolved / **Not Actionable** (reason required, permanently visible, no dispute mechanism for MVP)
- **When marking In Progress, admin may optionally set an expected resolution date** (added later in planning) — used as that issue's personal delay threshold instead of the generic 14 days, if given. Revising an already-set estimate requires a reason and is audit-logged, to prevent quietly pushing deadlines back to dodge appearing delayed; setting it the first time does not.
- Defective content (spam, offensive/malicious, irrelevant, unverifiable) is handled separately via member **report → admin Hide**, not as an issue status
- Admin marks Resolved: required note + optional proof photos
- Member rates satisfaction (5-level labeled scale — Poor / Fair / Good / Great / Excellent, same tap-to-select pattern as severity, not stars or bare numbers) on resolved issues, optional comment
- Member flags "not actually fixed" with reason → auto-reopens if thresholds are met (see Point 3, Resolution Feedback Loop, for exact thresholds and the 14-day window)
- Notify the reporter and current member reactors on every status change. Reopening also notifies the community’s admins.

### Edge Cases & Decisions

| # | Edge Case | Decision |
|---|---|---|
| 1 | Community archiving | A current administrator starts a seven-day Yes/No poll. The opening electorate includes administrators and the proposer. Passing requires the quorum in Point 6 and more Yes than No votes. Archiving preserves history. |
| 2 | Member leaves after voting | Their upvotes/severity ratings **persist** and stay counted. |
| 3 | Last admin leaves or self-demotes | **Unified rule (revised — self-demote and leave now share one rule, not two inconsistent ones):** a sole admin can never vacate the role while other members exist without first promoting one of them. Leave is a single **"Promote & Leave"** action — pick a replacement, both happen atomically. The replacement picker is sorted by `CommunityMembership.lastVisitedAt` descending (most recently active first; reuses the field already tracked for unread badges, no new infrastructure); members who've never visited fall to the bottom, ordered by `joinedAt` ascending among themselves — one sort rule naturally covers both "show active members first" and "fall back to oldest-joined-first when there's no activity data," rather than two separate cases. **The only free exit:** if the admin is the community's *only* member at all, they leave directly and the community auto-archives. No more silent automatic promotion — the admin always explicitly chooses their successor. |
| 4 | Duplicate issues | Suggest similar Active issues during entry. After submission, members can suggest a duplicate and an administrator can confirm a merge under the eligibility, provenance and collision rules in Point 6. |
| 5 | Content moderation | No unilateral deletion by admins. **Members report a post** with a required reason: **Spam, Offensive/Malicious, Irrelevant, or Unverifiable/Insufficient**. Admin may **hide** it **only if it has an open report**, referencing that report. Hidden posts remain visible to the original reporter and co-admins only; the audit log (who hid it, referencing which report) is **admin-team-visible, not community-wide**, to protect reporters from retaliation. |
| 5a | Legitimate issue, no action taken | Separate from Hide — the issue itself isn't defective. Admin marks it **Not Actionable** from any visible Active status, with a mandatory reason. Stays **fully visible in feed history** (never hidden), moves straight to Closed. No dispute/reopen mechanism in MVP — public, permanent visibility of the reason is the accountability check. |
| 6 | File limits | **Resolved in Architecture (Point 4, File Storage & Media Pipeline):** photos up to 5 per issue, max 10MB each; video 1 per issue, max 60 seconds / 50MB. |
| 7 | Editing after status change | Full edits allowed pre-Acknowledged. The reporter may append an update (e.g., extra photos) in Acknowledged, In Progress or Resolved. Preserve the original description and enforce the issue-wide media limits. |
| 8 | Location precision | Text/area field required; GPS pin optional but encouraged. |

### Non-Functional Requirements
- **Performance** — feed loads quickly even with heavy media; images/video compressed and served efficiently
- **Scalability** — single-region OK for MVP; data model must not block future scaling
- **Availability** — no formal SLA yet, but backups from day one
- **Usability** — mobile-first; most reporting happens standing in front of the problem
- **Accessibility** — basic a11y (contrast, alt text, keyboard navigation) from the start, not retrofitted
- **Data retention** — resolved issues and community history stay queryable long-term (archive, don't delete)
- **Auditability** — every power-sensitive action (hide post, dissolve poll outcome, member removal, admin promotion/demotion) is logged: **who, when, what, why**

### Guiding Design Principle
No single person can unilaterally erase accountability. Every destructive or power-sensitive action requires either community input (polls), a triggering condition (a report, before a hide), or leaves a permanent trace (audit log). Future features should be checked against this principle.

---

## Open Items / Deferred Decisions
- Inactivity-based admin detection (post-MVP)
- Minors/school community handling (deferred)
- Comment-level moderation (post-MVP) — no path currently exists for an offensive/malicious comment short of removing the whole member; see Point 6, Report Scope
- **ML-based feed ranking (post-MVP, the person's own stated future direction):** a lightweight model combining upvotes, severity, time, comments, and delay to generate Home/Active feed order — intentionally not approximated now with a hand-rolled blended formula, since a weaker version now would just be scaffolding to rip out later rather than a stepping stone toward it. The two-key sorts (severity+upvotes for cards, severity+delay for the Delayed tab) are deliberately simple and explainable in the meantime, not a placeholder for this.
- **Exact numeric delay thresholds (14 days default, used for Open/Acknowledged/In Progress-fallback)** — reasonable starting defaults carried over from the existing 14-day feedback-window precedent, not independently re-validated against real usage data. Worth revisiting once the app has real admins and real response-time patterns to learn from.

**Decisions needed during implementation**

| Decision or check | Why it matters and which work depends on it |
|---|---|
| Production email and private media | Verify control of a zero-cost Resend sender domain for real users. Separately prove that a hidden issue’s original media, thumbnails and videos stay protected within the actual free-plan limits. The deployment hostname can stay on Vercel. These checks gate signup/reset and media release respectively. |

**Product decisions confirmed during implementation (10 December 2026)**

- Derive the display title from the first line of the description. Preserve the exact median for sorting and data display. Round half-step medians upward for the four-label badge and Delayed severity grouping.
- Give users who were members when a community archived read-only access to its archive. Archived communities cannot accept new posts or joins.
- Invite codes stay valid until revoked. A revoked code fails immediately.
- Start a seven-day cooldown from the recorded failure of a dissolve poll.
- Show a moderation report's filer identity only to that filer. Omit the community-wide aggregate hide count.
- Allow satisfaction rating edits during the feedback window and recheck reopen thresholds after an edit.
- Require a reason and record an audit entry when an existing estimate is replaced after reopening.
- Verify video size and duration against Cloudinary asset metadata before attaching it. Keep rejected uploads inaccessible and remove them through orphan cleanup.

---

## 3. UX/UI — User Flows

### Navigation Structure (finalized)
Split into two layers, with no overlap between them:
- **Bottom nav bar (mobile), 4 tabs, in order:** Home, Explore, Communities, Notifications. These are the highest-frequency destinations. "Communities" is a dedicated list/switcher of the user's joined communities, separate from Home's merged feed. "Explore" covers browsing/searching for communities to join (including all three join modes: invite, open, approval).
- **Hamburger / side menu (top-left icon, expands the same nav on larger screens):** Profile, More Settings, Logout — MVP only. Deferred for later: Your Posts, Bookmarked, Your Activity.
- The header's top-right corner carries **no icon** — no duplicate notification bell, since Notifications already lives in the bottom nav.

### Canonical Issue Card
One card design is used everywhere an issue appears in a list — Home, a community's Active/Delayed/Resolved/Closed feeds, search results, etc. Only the filtering/sorting around it changes per screen; the card itself does not. Contents, top to bottom:
- Community name (muted, small) + status badge (Open / Acknowledged / In Progress / Resolved / Closed / Not Actionable — neutral styling for now; specific badge colors not yet assigned, independent of the severity-scale decision which is itself confirmed)
- **Delay indicator (added later in planning) — conditional, two tenses:**
  - **Live tense**, shown while the issue is still Open/Acknowledged/In Progress and currently past its threshold: e.g. *"Delayed 19 days · stuck in Acknowledged."* Appears on this card everywhere it's shown — Active, Delayed, Home — not just within the dedicated Delayed tab, since dual-listing means the same card (and the same truth) shows up in both places.
  - **Historical tense**, shown permanently once the issue reaches Resolved or Closed, only if it was *ever* delayed at some point in its life: e.g. *"Was delayed 19 days while Acknowledged."* Computed retroactively from `IssueStatusHistory` (Point 6). Exists specifically to close a loophole: without it, an admin could let something sit ignored for weeks, then resolve it right before anyone notices, and the record would look clean afterward as if nothing happened.
  - If an issue was never delayed, no indicator shows at all — absence is itself the clean signal, same pattern as every other conditional card element.
- Issue title
- Media thumbnail, if the issue has photos/video — shows the first item, with a "+N" badge if more exist, and a play-icon overlay for video
- Engagement row: upvote count (tappable to toggle), comment count, a **compact severity badge** (e.g., "Major · 14 ratings"), and a relative timestamp
- **Severity interaction:** tapping the severity badge expands an inline picker of levels directly within the card (no navigation away); picking a level collapses it back to the updated badge. Keeps rating possible from any feed without cluttering the default card view.

### Home Screen
- **Two tabs, not a single feed:**
  - **Open** — Open issues only, across all joined communities
  - **Updates** — Acknowledged, In Progress, and Resolved issues (within their feedback window), across all joined communities. **Closed issues are excluded from Home** — Closed is the permanent archive, and belongs in a community's own Closed section, not the home feed.
- **Zero communities (new user):** empty state → prompt to **Explore Communities**; secondary text link to "Create a Community." (Tabs aren't shown in this state.)
- Tapping a Home card opens the issue in its parent community’s detail route. Preserve the originating Home tab for Back. Opening the parent community from detail selects the section that contains the issue.

**Layout spec (mobile, ~320–375px width):**
- Header: hamburger icon (left, opens side menu) + "Home" title (centered). No icon on the top-right — Notifications lives only in the bottom nav, no duplicate bell.
- Below the header: **Open / Updates** tab switcher.
- Body: vertically stacked **canonical issue cards** (defined above), filtered per the active tab.
- Empty state: centered icon + "No communities yet" headline + one-line explanation + primary button "Explore communities" + secondary text link "Or create one."
- Bottom nav bar, 4 icon tabs, in order: **Home, Explore (search/discover communities), Communities (joined-communities switcher), Notifications.**

*(Visual wireframe rendered in-chat during this session, including working tab-switch and tap-to-expand severity interactions; this text spec is the durable record for anyone reading the document standalone.)*

### Navigation Principle: Back vs. Hamburger
- **Top-level screens** (Home, Explore, Communities list, Notifications) use the **hamburger** to open the side menu.
- **Sub-screens reached by drilling in** (a specific community, an issue's detail page, Compose, Admin Panel) use a **back-chevron** instead, since the user arrived via a specific path and should retrace it, not jump to the side menu.

### Community Screen (Active / Delayed / Resolved / Closed)

The owner requested a dark palette throughout the app and an optional community photo. An administrator can upload, replace, or remove the photo from the admin panel. Show it above the community title, including in the archived community view. Use the existing verified Cloudinary upload and authorized delivery pipeline.
A single community’s page is reached from the Communities list or from community navigation on an issue. The section mapping below also applies when a community link targets a particular issue.

- **Header:** back-chevron (left) + community name (center, truncates if long) + **admin-only shield icon** (right) linking to the Admin Panel. Subtitle line below the name shows member count + community type tag (e.g., "128 members · Apartment") — display-only, not interactive in MVP.
- **Section tabs:** **Active / Delayed / Resolved / Closed.** Active, Resolved, and Closed are the three true sections from the Status → Section Mapping table; **Delayed is a computed overlay on Active, not a fourth true section** (see Glossary and Point 6).
- **Active tab:** a filter chip ("All statuses ▾" — Open/Acknowledged/In Progress) and a sort chip ("Sort: Recent ▾" — recency/severity/upvotes) sit above the list. Below that, stacked **canonical issue cards**. No "most delayed" sort option here — deliberately decided against, to keep delay visible via the card and the dedicated tab, without reopening the same blended-ranking problem the severity/upvote two-key sort was designed to avoid.
- **Delayed tab (added later in planning):** canonical cards **grouped under severity-tier headers** (Critical / Major / Moderate / Minor, only tiers with at least one delayed issue shown), making the two-key sort visually self-evident rather than trusted blindly. Within each tier, sorted by **longest-overdue first**, with upvote count as the tie-break only for equal overdue durations — delay dominates severity-tier-internal ordering, upvotes never override it. Visible to **all members**, same as every other tab.
- **Resolved tab:** canonical cards, each labeled with its current **Attempt number** (e.g., "Resolved · Attempt 1") instead of a plain status badge, plus a "Rate this fix" prompt if the window is still open and the viewing member hasn't rated yet.
- **Closed tab:** canonical cards shown at reduced visual weight (archived feel) — no severity/upvote interaction, since the issue is permanently settled.
- **Floating "+ Report Issue" button:** bottom-right, visible regardless of which tab is active, since reporting isn't tied to a section.

*(Visual wireframe rendered in-chat during this session, with working tab-switching across Active/Resolved/Closed; the Delayed tab's severity-tier grouping and sort order were separately wireframed later in the conversation, once that feature was designed. This text spec is the durable record for anyone reading the document standalone.)*

### Communities List Screen
Destination of the bottom nav's **Communities** tab — lists every community the user has joined (plus their pending requests).

- **Header:** hamburger (left, top-level screen) + "Communities" title + **"+" icon** (right) — quick shortcut to create or join a community.
- **Each row:** circular avatar (initials placeholder) + community name + subtitle (type tag; **"· Admin"** with a shield icon appended if the user administers that community) + an **unread badge** on the right.
- **Unread badge definition (confirmed):** counts only **new issues posted** in that community since the user's last visit — not status changes, not comments (kept intentionally simple, WhatsApp-group-style). Opening the community resets the count to 0. A community with zero unread shows no badge at all.
- **Pending-approval communities:** shown at reduced opacity with a **"Pending"** pill instead of an unread badge. Still tappable — leads to that community's public pre-join page, where the user can cancel their request (per the earlier rejected-join decision).
- **List sort order (confirmed):** most-recently-active community first — same mental model as a WhatsApp chat list.

*(Visual wireframe rendered in-chat during this session; this text spec is the durable record for anyone reading the document standalone.)*

### Issue Detail Screen
The richest screen — content and available actions change based on status and who's viewing.

**Shared layout (all states):**
- **Header:** back-chevron (left) + **"..." overflow menu** (right). Menu contents are situational: **Report** (any member), **Edit/Delete** (reporter only, while Open), **Add Update** (reporter only, in Acknowledged, In Progress or Resolved).
- **Body, top to bottom:** community name + status badge **+ delay indicator if applicable** (added later in planning — same live/historical-tense element from the canonical card, Point 3; arguably more important here than on any card, since this is where an admin actually acts on it) → **poster header** (small circular avatar + reporter name + relative time, same visual language as a comment — Twitter-style, kept visually distinct from the location line below it) → issue title → location (icon + text, its own standalone row) → media gallery (thumbnails; tapping opens a full gallery, not yet wireframed) → full description → any **Add Update** entries, shown as a timestamped log, visually separated with a left border → engagement row (upvote count, tap-to-expand severity badge, same interaction as the canonical card) → **Comments** section (list + input), open to all members and distinct from Add Update.

**Status-dependent section, inserted below the engagement row:**
- **Open / Acknowledged / In Progress, admin viewing:** an "Admin actions" button row — contextual to current status (e.g., Acknowledged shows Mark In Progress / Resolve / Not Actionable).
- **Open / Acknowledged / In Progress, non-admin reporter viewing:** no admin buttons; "Add Update" available via the overflow menu once Acknowledged+ (per the Reporting Issue flow).
- **Resolved, any member viewing:**
  - Status badge reads plain **"Resolved"** on a first-time resolution; only shows **"· Attempt N"** once the issue has actually been reopened (N ≥ 2) — no need to label a first attempt as such.
  - If N ≥ 2, a collapsible **"▸ N−1 earlier attempts"** row appears above the current resolution card. Expanding it shows compact archived entries per past attempt (its note + why it was reopened — e.g., "flagged not fixed" or "low satisfaction"). Only the current/latest attempt carries live rating and flag controls; past attempts are history only.
  - The **current attempt's resolution note** gets its own bordered card (checkmark icon) with the admin's note + proof photos, kept visually separate from the original description.
  - **Satisfaction rating:** labeled chips, same tap-to-select pattern as the severity picker (Poor / Fair / Good / Great / Excellent), rather than stars or bare numbers — keeps the same "avoid mood-based ambiguity" reasoning we applied to severity, and reuses a component we've already built.
  - **"Not actually fixed"** flag link (styled as a caution/danger action), separate from the satisfaction rating.
- **Closed:** show the final outcome and any Not Actionable reason. Disable new contributions, severity, upvotes and feedback. Point 6 preserves the author’s ability to edit/delete an existing comment while authorized.

*(Visual wireframe rendered in-chat during this session for the Acknowledged/admin and Resolved-with-history/member states, with working severity tap-to-expand and attempt-history expand/collapse; this text spec is the durable record for anyone reading the document standalone.)*

### Compose (Report Issue) Screen
Reached via the **"+ Report Issue"** FAB on a community's page. Same screen for every member — no admin-specific variant.

- **Header:** back-chevron (left) + "Report Issue" title + **Post** button (right, visually disabled until required fields are valid).
- **Context line:** "Posting in [Community Name]" — reinforces that posting always happens inside a specific community (per the confirmed assumption that there's no global cross-community quick-post).
- **Description** — required, multi-line text area.
- **Duplicate-nudge panel** — appears inline, below the description, as the user types; non-blocking. Shows a compact preview of the possible match (title + status + upvotes + posted time) with a dismiss (×). Dismissing simply continues composing; tapping the suggestion itself redirects to that issue's detail page (a different screen — see the Reporting an Issue flow for the "back to draft" banner behavior there).
- **Severity — required.** The reporter must pick a level using the same labeled-chip picker reused across the app (**Minor / Moderate / Major / Critical**, confirmed). **This is required specifically because it guarantees every issue has at least one severity rating from the moment it's created** — otherwise a brand-new issue would have zero ratings, a state we hadn't defined a badge display for. Requiring it here closes that gap entirely rather than needing a special "no ratings yet" UI elsewhere.
- **Photos & video** — optional, up to 5 photos (max 10MB each) and 1 video (max 60s/50MB) per issue, per the confirmed Architecture limits. Add button + thumbnails with a remove (×) overlay.
- **Location** — required text field (marked with a required indicator) + an optional "Pin exact location on map" action for GPS.

*(Visual wireframe rendered in-chat during this session, with a working live duplicate-nudge trigger and dismiss; this text spec is the durable record for anyone reading the document standalone.)*

### Admin Panel Screen (admins only)
Reached via Communities → select a community → Admin Panel (the shield icon from the community header is the shortcut). Three tabs:

- **General:** editable community name and description, invite-code controls, and **Propose Dissolve Community**. Before confirmation, show the seven-day duration, eligible voter count, quorum and strict Yes-majority rule.
- **Members:** **Pending requests** section (approval-mode communities only) — each row is **tap-to-expand**, revealing the requester's optional note (if provided; "No note provided" otherwise) alongside Approve/Reject, rather than showing the note inline by default. Above the full **Members** list (each row: avatar, name, role tag, "..." menu for promote/demote/remove). **The full member list is visible to all members, not just admins** (consistent with the WhatsApp-group model we've used throughout) — admin-only actions (promote/demote/remove) remain admin-only regardless. Disable a sole admin’s ordinary self-demote action. Offer the explicit replacement flow from edge case #3 when other members exist.
- **Member Identifier feature (flat/room/roll number) — explicitly dropped from MVP.** Superseded by the simpler join-request note above, which covers the original motivating case without needing a persistent, visibility-policy-gated field.
- **Reports:** queue of open reports, each tagged with its category (Spam / Offensive-Malicious / Irrelevant / Unverifiable-Insufficient), the reported content, and **Hide** / **Dismiss** actions. Only the person who filed the report can see the filer's identity. A secondary **"Hidden"** view within this tab lists hidden issues, each with an **Un-hide** action.

### Community Info Screen (non-admin members)
The reduced view regular members see instead of the Admin Panel: community name, description, a **tappable member count** (e.g., "128 members") leading to a **read-only member list** — name, avatar, role tag only, no promote/demote/remove actions — and a single **Leave Community** action (destructive styling).

*(Visual wireframe rendered in-chat during this session, with working tab-switching across General/Members/Reports; this text spec is the durable record for anyone reading the document standalone.)*

### Explore Screen
Destination of the bottom nav's **Explore** tab — for discovering communities to join.
- **Header:** hamburger (top-level screen) + "Explore" title.
- **Search bar**, plus a **"Have an invite code?"** link — leads to a simple one-field code-entry input + Join button (not separately wireframed, low complexity).
- **List:** only **Open** and **Approval**-mode communities appear here — Invite-only communities are never publicly discoverable, by design, only joinable via a shared code. Each row: avatar, name, type + member count, and a right-aligned action button — **"Join"** (Open, instant) or **"Request"** (Approval, leads to the Community Preview page below).

### Community Preview Screen (pre-join)
One reusable screen, landed on from multiple entry points: tapping a search result in Explore, or tapping a rejected-join notification (per the earlier decision).
- **Header:** back-chevron only.
- **Body:** avatar, name, type + member count, description, then a mode-dependent action:
  - **Open:** a direct **Join** button (instant membership).
  - **Approval:** a **Request to Join** button that, when tapped, reveals an **optional note field** ("only the admin will see this") + **Send Request** — the same note field defined in the join flow.
  - **Invite-only:** not reachable through Explore (not listed); if landed on directly via a shared link, shows a message that an invite code is required, with a code-entry field.

### Create Community Screen
Reached via the "+" icon on the Communities list or a create action from Explore.
- **Header:** back-chevron + "Create Community" + **Create** button (right, same pattern as Compose's Post button).
- **Fields:** Name (required), Description (optional), Type (free-text, explicitly labeled "descriptive only" to reinforce the Glossary rule that it carries no behavioral logic).
- **Join mode:** a tap-to-select list of three options (Invite code / Open / Approval), each with a one-line explanation — selecting one highlights it. Matches the three modes defined back in Point 2.
- On submit: creator is auto-assigned admin and lands in the new, empty community (per the Onboarding + Join flow's "Create a Community" branch).

*(Visual wireframe rendered in-chat during this session, with a working request-to-join note reveal and join-mode selection; this text spec is the durable record for anyone reading the document standalone.)*

### Responsive Behavior

#### Breakpoints (confirmed)
A single breakpoint, not three — deliberately avoiding a separate tablet-specific design, since this product's core use case (reporting an issue standing in front of it) is mobile-first and a third intermediate layout isn't worth the build effort for MVP.
- **Mobile (< 768px):** everything wireframed above as-is — bottom nav (4 tabs) + hamburger for Profile/Settings/Logout.
- **Desktop/Tablet (≥ 768px):** one unified wide-screen treatment, described below.

#### Navigation (confirmed)
At ≥768px, the bottom nav and hamburger are both **replaced entirely** by a persistent **left sidebar** — the same destinations as the two combined (Home, Explore, Communities, Notifications, then Profile/Settings/Logout below a divider), always visible with icon + label, rather than hidden behind a tap.

#### Content Adaptation Per Screen (confirmed)
- **Feed screens (Home, Community, Communities List, Explore):** same canonical card, same single-column layout — just centered with a comfortable max-width (~640px) rather than stretching edge-to-edge.
- **Compose:** becomes a **centered modal dialog** over the current screen, instead of a full-page navigation.
- **Admin Panel:** same top-tab structure, just centered with max-width — no redesign needed.

#### Issue Detail Layout (confirmed)
**MVP uses Option A — simple drill-in, centered.** Identical behavior to mobile: the same component and route, just wider and centered — no new state model, no new engineering surface. Clicking an issue navigates fully to its page; going back returns to the list.

**Option B — master-detail (list and detail side by side, Gmail/Slack-style) — deliberately deferred, not dropped.** The real distinction driving this isn't "mobile vs. desktop," it's **casual member vs. admin doing active triage work**: a member glancing at one issue is served fine by Option A, but an admin working through a backlog of several open issues in one sitting is the one who'd feel Option A's repeated navigate-away-and-back friction. So Option B is earmarked as a **targeted future enhancement specifically for the Admin Panel's issue-review workflow**, not a blanket requirement applied to every place an issue is viewed — revisit once there's real usage data justifying the added engineering cost (master-detail needs its own selected-issue state model, ideally URL-reflected, plus its own compact content variant for the narrower detail panel).

*(Visual wireframe rendered in-chat during this session, showing the sidebar + Home feed desktop layout; this text spec is the durable record for anyone reading the document standalone.)*

### Accessibility Guidelines
Treated as rules tied to the interaction **patterns** we've already built, rather than per-screen notes — since each pattern (tabs, tap-to-expand, icon buttons, forms) repeats across many screens, fixing it once covers every instance.

#### Already correct by construction
- Status/severity badges are **text labels** ("Major," "Acknowledged"), never color alone. Once badge colors are added (still an open item), they'll be decoration layered on top of text, not the sole signal — safe for colorblind users by design, not as an afterthought.

#### Icon-only controls
Every icon-only button used across the app — hamburger, back-chevron, the "..." overflow menu, bottom nav/sidebar icons — needs an accessible label (e.g. `aria-label="Open menu"`). Visually nothing changes; today a screen reader has nothing to announce for any of these. Icon buttons also need enough padding to reach a **44×44px minimum touch target**, even when the glyph itself is small.

#### Tap-to-expand components
Covers the severity picker, the attempt-history expand, and the pending-request note reveal — all reused across multiple screens. Each needs to be a real `<button>` (keyboard-focusable, activates on Enter/Space, not a styled `<div>` or `<span>`) plus `aria-expanded` so a screen reader knows there's hidden content and whether it's currently open.

#### Tabs
Covers Home's Open/Updates, the Community page's Active/Delayed/Resolved/Closed, and the Admin Panel's General/Members/Reports — one rule, three screens. Standard tab pattern: `role="tablist"`, `aria-selected` on the active tab, and arrow-key navigation between tabs.

#### Forms
Covers Compose, Create Community, and the join-request note. Every field needs a **persistent `<label>`**, not placeholder text alone — placeholders disappear the moment a field is filled and don't count as a label. Required fields (Description, Severity, Location) need `aria-required`, not just a visual asterisk.

#### Media alt text (confirmed)
No per-photo caption field for uploaded media — a generic fallback (e.g., "Photo attached to this issue," "Video attached to this issue") is used instead. Keeps Compose simple and avoids asking reporters to do extra work in the moment they're trying to report a problem quickly.

#### Focus management
Drilling into a screen, or opening Compose as a modal on desktop, should move keyboard focus to the new content; closing a modal should return focus to whatever triggered it.

*(No wireframe for this section — these are implementation rules applied across the existing screens, not a new screen of their own.)*

### Flow: Onboarding + Community Join

1. **Entry:** not logged in → Sign Up / Log In
2. **Sign up:** enter details → verify → optional profile photo → Home (empty state)
3. **Log in:** credentials → Home (empty or feed state depending on membership)
4. **Join — Invite code:** enter/paste code → valid → instant member → community's Active feed. Invalid, revoked or expired → inline error, retry. Already a member → skip straight to Active feed.
5. **Join — Open:** browse/search open communities → select → instant join → Active feed.
6. **Join — Approval:** find community → "Request to Join," with an **optional note field** (e.g., "Flat 104, moved in last month") — visible only to the reviewing admin, never to other members, and not persisted anywhere beyond the request itself → **Pending** state (visible in Communities list); user can cancel their own request.
   - **Approved:** notification → becomes member → Active feed.
   - **Rejected:** notification → tapping it opens the **community's public (pre-join) page** → user may self-initiate another request any time — no cooldown, no admin reinvite required.
7. **Create a Community:** name, type/tag, join mode (invite/open/approval) → creator auto-assigned admin → lands in new community's empty Active feed with a prompt (e.g., "Invite members" / "Post the first issue").

**Confirmed decisions:**
- Home = merged recent-issues feed across joined communities (not a single-community view)
- Communities nav = dedicated switcher/list, decoupled from Home
- Rejected join requests: no cooldown, self-service re-request via the community's public page

### Flow: Reporting an Issue

1. **Entry:** always initiated from within a specific community’s page, from any of its tabs → **"+ Report Issue"** (no global cross-community quick-post for MVP)
2. **Compose:** description and reporter severity (required), photos/video (optional, up to 5 photos/10MB each + 1 video/60s/50MB — confirmed Architecture limits), location text (required) + GPS pin (optional)
3. **Duplicate-nudge:** as fields are filled, non-blocking "Possibly the same as..." suggestions appear — **scoped to Active issues only**. Resolved and Closed issues are excluded; a recurrence of a past problem is always treated as a distinct new issue, never auto-linked.
   - **Taps a suggestion:** redirected to that issue's detail page, with a persistent banner **"Not what you meant? Go back to your draft."** Tapping the banner restores the compose screen with everything preserved. If the user instead engages with the suggested issue (upvote/comment), the original draft is discarded.
   - **Dismissed / none relevant:** continues composing
4. **Submit:** validation (description, severity and location text required) → issue created as **Open** → lands on the issue's detail page, now visible in the community's Active feed
5. **While Open:** owner sees **Edit** and **Delete**
6. **Once acknowledged:** replace Edit/Delete with reporter-only **Add Update** in Acknowledged, In Progress and Resolved. Append a timestamped entry to the running log. Comments are a separate member discussion. Closed issues accept no new entries.

### Flow: Admin Resolution Workflow

1. **Entry:** admin opens a community they administer → Active feed (defaults to Recent, with the Open filter for unacknowledged issues)
2. **Opens an issue's detail page:** sees description + updates log, media, location, severity median, upvotes, comments
3. **Acknowledge:** status updates → reporter + all who reacted (upvoted/commented) notified. This is the point Edit/Delete narrow to "Add Update" on the reporter's side.
4. **In Progress (optional):** admins may skip straight from Acknowledged to Resolved/Not Actionable, or pass through In Progress if there's ongoing work worth signaling → notifies the reporter and everyone who reacted. **Optionally sets an expected resolution date here (added later in planning)** — becomes this issue's personal delay threshold instead of the generic 14 days; revising it later requires a reason and is audit-logged (see Point 6, Delay Tracking & Escalation).
5. **Resolve:** required resolution note + optional proof photos → issue moves to Resolved section (starts its 14-day feedback window) → **the reporter and everyone who reacted (upvoted/commented)**, is notified
6. **Not Actionable:** for a *legitimate* issue the admin can't or won't act on (budget, capacity, jurisdiction) — required, member-visible reason → issue moves straight to **Closed**, staying fully visible in history. No report needed to use this, and it's distinct from Hide below. No dispute/reopen mechanism in MVP — permanent public visibility of the reason is the accountability check.
7. **Post-resolution loop:** members rate satisfaction, optionally flag "not actually fixed" → crossing the threshold auto-reopens the issue, admin notified, back to Acknowledged, ready for step 4 or 5. If the 14-day window passes with no trigger, the issue auto-finalizes to **Closed**.
8. **Moderation sub-flow (separate entry, for defective content):** admin reviews a reported post from the Reports queue — report reasons are **Spam, Offensive/Malicious, Irrelevant, or Unverifiable/Insufficient** — and chooses **Hide** (reason required, references the report; hidden post visible to its author and current admins, audit entry visible only to admins) or **Dismiss report**. **Un-hide (added during Data Model, Point 6):** any admin can later reverse a hide from a dedicated "Hidden" view within the Reports tab — the original report stays a permanent record either way, only the issue's visibility changes back.

**Confirmed decisions:**
- Duplicate-check redirect is non-destructive — draft preserved until the user actively engages elsewhere
- Reporter's post-acknowledgment contributions are additive ("Add Update"), not edits; Delete disabled once Acknowledged
- In Progress is optional in MVP — not a mandatory step between Acknowledged and Resolved/Not Actionable
- All status-change notifications go to everyone who reacted to the issue (upvoted or commented), not just the original reporter
- **Hide vs. Not Actionable:** Hide is for content that's defective in itself (spam, malicious, irrelevant, unverifiable) and requires a prior member report; Not Actionable is for a genuine issue the admin isn't acting on, requires no report, and is always fully visible — the two are never interchangeable
- **Hide visibility:** the issue author, if still a member, and current community admins may view the hidden post. Only current admins may read the moderation audit. Filing a report grants no extra access to the post.

**Allowed edges.** An admin may acknowledge Open, start work on Acknowledged, resolve Acknowledged or In Progress, or mark any visible Active issue Not Actionable. Only the feedback evaluator can move Resolved to Acknowledged. Only the deadline job can move Resolved to Closed. Both Closed and Not Actionable are terminal. Every edge and the initial creation write one IssueStatusHistory entry.

### Flow: Resolution Feedback Loop

1. **Entry:** issue marked Resolved → notification to the reporter and everyone who reacted (upvoted/commented) → opens the resolved issue's detail page. Issue enters the **Resolved** section with a 14-day feedback window.
2. **Detail page shows:** description + update log, current attempt's resolution note, proof photos, satisfaction ratings/flags so far
3. **Rate satisfaction:** labeled chips (Poor / Fair / Good / Great / Excellent) and an optional comment. Members can edit their single rating per attempt until the feedback window ends. Recheck the reopen thresholds after an edit.
4. **Flag "not actually fixed":** requires a reason, submitted against the current attempt
5. **Reopen evaluation, within the 14-day window:**
   - **Minimum participation guard:** at least **4** total responses (ratings + flags combined) before evaluating anything
   - **Trigger A (explicit disagreement):** "not actually fixed" flags ≥ 40% of total responses
   - **Trigger B (implicit dissatisfaction):** average satisfaction ≤ 2/5
   - Either trigger firing, **at any point once the minimum is met** — no need to wait for the window to end — → **auto-reopen**, admin notified with flags/reasons visible
6. **At the 14-day deadline:** disable ratings and flags immediately. The daily job persists Closed and moves the issue into the permanent Closed section. Until it runs, the Resolved card shows that feedback ended and Home Updates excludes it. Admins cannot reopen a Closed issue. A recurrence starts a new issue.
7. **On reopen:** issue returns to Acknowledged → current attempt is archived → admin resolves again, creating a fresh attempt and a fresh 14-day window

**Attempt Versioning**
Each resolution is a numbered **Attempt** (resolution note + proof photos + its own satisfaction/flag tally):
- Reopening archives the current attempt (collapsed but viewable in the issue's history) and records its reopen reason. The next resolution creates the next numbered attempt
- The issue's *current* satisfaction score always reflects only the latest attempt — avoids a stale average misrepresenting the current fix
- Enables a future community metric: resolved-on-first-attempt rate, feeding into the responsiveness score from Point 1

**Admin flag-response power:** explicitly excluded from MVP — no ability to respond to or dismiss individual flags. Keeps the admin surface simple and keeps the reopen decision purely community-aggregate-driven.

**Confirmed:** **Not Actionable** issues move straight to **Closed** (no feedback window needed, since there's no resolution to rate) — same terminal home as a Resolved issue whose window passed without reopening. Closed is the single permanent archive for both paths.

**Write-time rules for feedback.** Use the database time after acquiring the issue lock. Accept a rating/flag only on the latest attempt of an issue still Resolved, strictly before its deadline. One rating row and one flag row from the same member count as two responses. If there are no ratings, skip the average test. Treat 40% and 2/5 as inclusive, and record the flag trigger first if both fire. Write the input, reopen timestamp/reason, new status, history and notifications in one transaction. A stale attempt or a concurrent finalization returns a conflict and the refreshed state.

### Flow: Community & Admin Management

1. **Entry:** Communities nav → select a community → **Admin Panel** (admins only; regular members see a simpler community-info view with just "Leave Community")
2. **Invite management:** generate/revoke invite code or shareable link
3. **Join requests (approval-mode):** pending queue → **Approve** (member added, notified) or **Reject** (requester notified, can self-re-request later)
4. **Promote/demote admins:** member list with a toggle; any admin can promote a member or demote another admin
   - **Confirmed, resolves a previously-open question:** a sole remaining admin cannot self-demote, or leave, while other members exist — both actions require first promoting a replacement via the same "Promote & Leave"-style flow (see Point 2, edge case #3). No longer provisional.
5. **Remove a member:** admin selects member → **Remove**, reason required (audit-logged) → member notified and removed
6. **Leave community:** a member or an admin with another admin present can leave directly. The last admin with other members chooses a successor in Promote & Leave. The only remaining member leaves directly and the community auto-archives.
7. **Dissolve community:** a current administrator opens a seven-day poll. Eligible members, including that administrator, each have one editable Yes/No ballot. At the deadline, quorum and Yes majority determine the outcome. A pass archives the community and a failure starts the cooldown.
8. **Edit community details:** admin updates name/description/type tag

Protect the last-admin rule inside the membership transaction. Serialize conflicting removals, demotions and handoffs for that community, recheck the current admin count, and commit role changes and audit entries together.

---

## 4. Architecture

**Context:** this is a solo project (person + AI agent), zero budget, aimed at a resume/portfolio showcase and an academic course presentation, for up to ~1,000–2,000 users. **Scope is explicitly web-app only** — no native mobile app is being planned for or designed toward right now. Where a clean, modular design happens to make a future extension easier, that's an acceptable side effect of good practice, but it is never itself the reason for a decision here.

**Note on resume/portfolio value:** this was a factor specifically in choosing the **core technology stack** (e.g., Next.js over a split backend). It is not used as a general tiebreaker for decisions below the stack level — those are chosen on technical merit alone from here on.

### System Shape (confirmed)
**Next.js (App Router), full-stack** — one codebase, one deployment, no separate backend framework. Chosen over a split NestJS-backend + separate-frontend setup, and over a Backend-as-a-Service (Supabase/Firebase-style) platform.
- **Why not BaaS:** our domain (status state machine, time-windowed reopening, attempt versioning, dissolve polls, moderation) is rule-heavy, not CRUD-heavy. Most of that logic would still need to be hand-written even on a BaaS platform, so the usual "BaaS saves time" argument is weaker than normal here.
- **Why Next.js full-stack over a separate backend:** less overhead for a solo build (one codebase, one deployment), strong current resume value, and TypeScript/React across the entire stack.

### Database (confirmed)
**PostgreSQL.** Our data is strongly relational and transactional: one severity/satisfaction rating per member, median calculations, duplicate merges that union upvotes, resolutions that create a new Attempt, and audit log entries that must be written atomically with the action they record. A document database would fight us on nearly all of these.

### Styling & Components (confirmed)
**Tailwind CSS + shadcn/ui.** Standard modern Next.js pairing and a strong resume combination in its own right. Practically useful too: shadcn's components are built on Radix UI, which provides real accessibility behavior out of the box (focus management, `aria-*` attributes, keyboard navigation) — directly satisfying several rules from the Accessibility Guidelines rather than needing to hand-build them.

### Client Interactivity Pattern (confirmed)
**Server Actions + React's `useOptimistic`** for immediate-feeling interactions (upvote, severity tap-to-expand, tab switching) — the UI updates instantly, then confirms against the server. No separate state-management library (e.g., TanStack Query) for MVP; one would only be added later if a specific screen genuinely proves it's needed, to avoid over-engineering.

### Service Layer (confirmed)
All business logic and — critically — the **central community-scoped authorization check** (the single most security-sensitive rule in the system: "what is this user's role *in this specific community*?") live in `lib/services/`, called directly by Server Components (reads) and Server Actions (writes). This keeps page components thin and keeps authorization logic in one testable place, independent of any future-app consideration — it's good practice for the web app alone, today.

**No versioned public REST API (`/api/v1/*`) for MVP.** This was earlier justified specifically as "an API for a future native app to call" — since mobile is explicitly out of scope right now, that layer is dropped. Standalone Route Handlers may still exist later for specific technical needs unrelated to "other clients" (e.g., signed upload URLs, third-party webhooks — to be detailed when the File Storage section is reached), not as a general-purpose API mirroring the whole data model.

### Folder Structure (confirmed)
```
app/
  api/auth/[...all]/route.ts      # Better Auth handler
  (auth)/
    login/page.tsx
    signup/page.tsx
    forgot-password/page.tsx
    reset-password/page.tsx

  (app)/                          # layout: sidebar (desktop) / bottom nav + hamburger (mobile)
    page.tsx                      → Home (Open/Updates tabs)
    explore/page.tsx              → Explore
    notifications/page.tsx        → Notifications
    profile/page.tsx              → Profile
    settings/page.tsx             → Settings

    communities/
      page.tsx                    → Communities List
      new/page.tsx                → Create Community
      join/page.tsx               → Join via invite code
      [communityId]/
        page.tsx                  → Community Screen / Preview (renders by viewer role — see below)
        info/page.tsx             → Admin Panel / Community Info (renders by viewer role — see below)
        report/page.tsx           → Compose
        issues/[issueId]/page.tsx → Issue Detail

lib/
  auth.ts              # Better Auth server configuration
  auth-client.ts       # Better Auth React client
  services/            → business logic + the central authorization check
    communities.ts
    issues.ts
    auth.ts             # verified actor and permission helpers
    moderation.ts
```
**Routing principle — one URL per resource, content adapts to viewer role:** rather than separate routes for member vs. non-member or admin vs. member, a single route renders different content based on the viewer's relationship to that resource (e.g., `/communities/[communityId]` shows the Community Preview to a non-member and the Active/Delayed/Resolved/Closed tabs to a member; `/communities/[communityId]/info` shows the Admin Panel to an admin and the reduced Community Info view to other members). Non-members have access only to the pre-join preview. Same "canonical component, context changes what's shown" principle used for the issue card, now applied to routing — and it means a shared community link works correctly for anyone who opens it. Logout is an action (triggered from Profile/Settings), not a route.

### Compose: Modal vs. Full Page (confirmed)
**Next.js Intercepting Routes.** Compose renders as a **modal** when navigated to from within the app (desktop), but as its own **full page** on direct load, refresh, or a shared link — matching the Responsive Behavior decision exactly. *(Implementation note: the precise intercepting-route folder-naming convention is a genuinely fiddly corner of Next.js — verify against current Next.js docs at implementation time rather than relying on syntax written here from memory.)*

### Authentication and Database Sessions (confirmed)

**Better Auth with Prisma and PostgreSQL on Neon.** Better Auth handles email/password registration and sign-in, Google OAuth, session creation and revocation, and the verification and reset flows. The browser holds a session identifier in a cookie. Better Auth resolves that identifier against PostgreSQL. Vigilens checks the current community membership separately on each protected operation, so a demotion or removal takes effect on the next request even when the login session remains valid.

#### Next.js and Prisma setup

1. Pin compatible stable releases of Better Auth, its Prisma adapter and CLI, Prisma, and Next.js. In server-only `lib/auth.ts`, initialize `betterAuth` with `prismaAdapter(prisma, { provider: "postgresql" })` and reuse `lib/prisma.ts`. Generate the auth schema with the pinned Better Auth CLI, review and merge it into `prisma/schema.prisma`, then generate Prisma Client and apply a versioned Prisma migration. Repeat schema review when the auth configuration changes. [Prisma adapter](https://better-auth.com/docs/adapters/prisma)
2. Mount `GET` and `POST` at `app/api/auth/[...all]/route.ts` using `toNextJsHandler(auth)`. Use `createAuthClient` from `better-auth/react` in `lib/auth-client.ts` for sign-up, sign-in, sign-out, and password recovery. If a Server Action directly invokes a cookie-setting Better Auth endpoint, put the `nextCookies()` plugin last. [Next.js integration](https://better-auth.com/docs/integrations/next)
3. Resolve protected actor identity on the server with `auth.api.getSession({ headers: await headers() })`. Pass its verified user ID into the service layer. The service resolves the resource's actual community and rechecks current membership, role and ownership before proceeding. A cookie-presence gate may redirect guests, while protected paths and mutations verify the session and permissions server-side. Keep protected responses out of shared caches.
4. Set `session.cookieCache.enabled: false` and leave Better Auth secondary session storage unconfigured so PostgreSQL remains authoritative. Upstash remains the application rate limiter. Sign-out ends the current session. Revoking a different device's session takes effect on that device's next protected request. Use a per-request session lookup and avoid reusing session or membership results across requests. [Session management](https://better-auth.com/docs/concepts/session-management)

#### Sign-in, verification and recovery

- Set `emailAndPassword.enabled`, `emailAndPassword.requireEmailVerification` and `emailAndPassword.revokeSessionsOnPasswordReset` to `true`. Set `emailVerification.sendOnSignUp: true` and deliver the library-generated URL via Resend from `emailVerification.sendVerificationEmail`. Enable recovery with the Better Auth `sendResetPassword` callback and a same-origin reset page. Preserve the library's token validation and expiry. A successful reset revokes existing sessions. Password-reset requests get a generic response for both existing and unknown addresses. Schedule email dispatch with the serverless runtime's supported background hook and keep credentials and links out of logs. [Email and password](https://better-auth.com/docs/authentication/email-password)
- Configure `socialProviders.google` with the environment-specific OAuth client ID and secret. Register the exact `<BETTER_AUTH_URL>/api/auth/callback/google` URI in Google Cloud. Set `socialProviders.google.requireEmailVerification: true` and use Better Auth's standard verified-email linking flow. Keep the trusted-provider override unset so matching unverified provider emails cannot force-link accounts. Test signing in through both methods for the same verified identity and confirm that a linked account keeps the same application user ID and memberships. [Google sign-in](https://better-auth.com/docs/authentication/google) and [provider verification](https://better-auth.com/docs/concepts/oauth#requireemailverification) · [Account linking](https://better-auth.com/docs/concepts/users-accounts)
- Validate `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` and the configured `RESEND_FROM_EMAIL` sender in `lib/env.ts`. Use environment-specific secrets, HTTPS for hosted environments, and exact trusted origins where additional origins are needed. Use a stable, registered preview origin for Google OAuth checks and isolated test data and mail. The production email flows require a verified Resend sender domain. See Points 7 and 12.
- Link the public `/privacy` page from the sign-in and signup pages. Describe the app’s actual Google data use and use the owner's approved public support address on the page and the Google consent screen. Verify the deployed domain and submit the app for [Google brand verification](https://developers.google.com/identity/verification/authentication-verification).
- The owner approved initial hosted email testing with Resend’s free test sender and one authorized inbox. Reject signup and password-reset requests for other addresses before account writes in this mode. Public email delivery requires a verified sender domain.

#### Acceptance checks

- Exercise verified sign-up, unverified sign-in denial, Google sign-in, sign-out, reset, expired or reused reset links, and account linking. Check that valid verification and reset messages reach an authorized test recipient.
- Open two independent browser sessions. Revoke one and verify it fails on its next protected read and write while the other remains valid. In a separate reset test, start with two active sessions and verify that both lose access after the reset.
- In a separate test, retain a valid session while demoting an administrator or removing a member. The next protected request must reflect the new role or loss of access, including when the user submits a Server Action directly. Check that membership in another community is unaffected.

### Real-Time Strategy (confirmed)
**No WebSockets for MVP.** A WebSocket is a persistent, two-way connection that lets the server push updates the instant they happen (e.g., live chat). Explicitly not used here:
- **Use-case fit:** nothing in this product needs sub-second updates — a new comment or status change being a few seconds or minutes stale is fine for reported community issues.
- **Hosting fit:** WebSockets require holding many connections open simultaneously, a fundamentally different "always-on" server model that doesn't fit typical free-tier serverless Next.js hosting (built around short-lived functions) without standing up a separate always-on process — real added complexity for a solo, zero-budget build.
- **Scale fit:** WebSockets solve "many people must see the same change in the same instant"; at ~1,000–2,000 total users, we're nowhere near needing that.

**What's used instead — fetch-on-load, split by who's affected:**
- **The person taking the action** (e.g., upvoting): feels instant via the `useOptimistic` pattern already decided — UI updates immediately client-side, the Server Action confirms in the background.
- **Other viewers:** see changes on their next navigation or reload. Scope reads to the session, keep protected responses out of shared caches and revalidate the affected issue and feeds after a successful mutation.

### Route Protection (confirmed)
**Coarse authentication gate.** Use the pinned Next.js version’s request interception convention to redirect guests to `/login`, preserving a validated same-origin return path. A cookie-presence check can improve navigation. The authoritative session and community checks run at the service boundary for every protected read/write, including direct Action calls.

### Authorization Model (confirmed)
The fine-grained "what can this specific person do to this specific thing?" layer — the piece called critical since Point 2.

1. **Source of truth:** a `CommunityMembership` table — `userId`, `communityId`, `role` (`member` | `admin`). Directly implements the Point 1 decision that roles are per-community, not account-wide.
2. **One central role-check function**, called as the first line of every service function that needs it (e.g., `resolveIssue()` calls it before touching anything else):
```typescript
async function requireRole(userId, communityId, minRole: 'member' | 'admin') {
  const membership = await getMembership(userId, communityId);
  if (!membership) throw new NotFoundError();
  if (minRole === 'admin' && membership.role !== 'admin') throw new ForbiddenError();
}
```
3. **A separate ownership-check function** for reporter-only actions (Edit/Delete while Open, Add Update) — a different question from community role entirely:
```typescript
function requireOwner(userId, resourceOwnerId) {
  if (userId !== resourceOwnerId) throw new ForbiddenError();
}
```
4. **Placement:** both checks live directly inside the relevant `lib/services/` function, immediately next to the business logic they protect — not in middleware, not scattered across page components. A reader auditing `resolveIssue()` sees the authorization check in the same breath as the action it guards.

**Defense in depth for Server Actions.** Derive the actor from the verified server session. A service receiving an issue, attempt, report or comment ID resolves its actual parent community before running role and ownership checks. Missing session yields 401. A disallowed action on a visible resource yields 403. An inaccessible resource yields 404. Apply the same visibility filter before computing feed counts, duplicate suggestions or issuing media access.

### Service calls used by the screens

Server Components call read services directly. Server Actions validate inputs, then call the same services that enforce permissions. These are internal contracts. Point 8 defines the error result shown to callers.

| Caller | Inputs and checks | Successful result |
|---|---|---|
| Compose / issue edit | Community or issue ID, description, location text, optional coordinate pair, severity and verified attachment references. Resolve the actor from the session. For edits, check ownership and current Open status. | Creation returns the issue ID after atomically storing Open, its creation history, the reporter’s rating and attachments. On a stale edit retain the draft and show the current status. |
| Issue detail / admin actions | Issue ID, expected current status and requested action. Resolve requires a note, optional proof photos. Not Actionable requires a visible Active issue and a reason. | Check the transition and role under lock, then return status, latest attempt and available actions. An obsolete or repeated request cannot create a second attempt. |
| Member interactions | Issue or attempt ID plus desired upvote state, selected level, comment, or flag reason. Check visibility, role and any feedback deadline. | Return authoritative counts/level and any automatic transition. A repeated upvote request for the same state is safe. Roll back optimistic UI on failure. |
| Community admin | Community/request/poll/report ID, decision, successor or reason as applicable. Resolve nested IDs inside their actual community. | Membership, report or poll state and required notifications/audit commit together. A repeated decision cannot reapprove, retally or unhide an unrelated issue. |
| Feeds / notifications | Session, community or joined-community scope, tab, filters, sort and page cursor. For read state, use the recipient’s own notification ID. | Apply visibility before pagination, unread counts and aggregates. Use a stable ID to break remaining ties. Recheck a linked resource before displaying its title, thumbnail or detail. |

### File Storage & Media Pipeline (confirmed)

**Service: Cloudinary (managed media service), not raw object storage + a hand-built pipeline.** Video compression is genuinely resource- and time-heavy, which fights directly against serverless free-tier execution limits — a real risk of becoming the hardest unsolved problem in a solo, zero-budget build. A managed media service bundling storage, CDN, and transformation together **eliminates that problem rather than requiring us to solve it**. *(Exact current free-tier limits not quoted from memory — confirm against Cloudinary's current pricing/limits at implementation time.)*

**Upload flow: direct from client to Cloudinary, not through our server.** Routing file bytes through a Server Action would hit Vercel's request body size and execution time limits, especially for video. Instead, our server issues a short-lived **signed upload token** via a narrow Route Handler, and the client uploads directly to Cloudinary — our server never touches the file bytes. This is the specific, legitimate use for a standalone Route Handler flagged earlier when the general-purpose REST API layer was dropped.

**Processing: no background job needed for media.** Cloudinary supports **URL-based, on-the-fly transformations** — appending parameters to a media URL (resize, auto-quality, etc.) generates the optimized version on first request, caches it, and serves it via CDN from then on. No job queue, no worker process, no ffmpeg to manage. This keeps the upcoming Background Jobs discussion focused entirely on things that actually need it (notifications, the 14-day window, poll resolution) — not media.

**File limits (confirmed — resolves the Point 2 open item):**
- **Photos:** up to 5 per issue, max 10MB each
- **Video:** 1 per issue, max 60 seconds / 50MB

**Security note (expanded in Point 7):** use signed Cloudinary presets with allowed formats and authenticated storage. Cloudinary applies account-level upload size limits. The application checks the provider’s recorded size and duration before claiming an asset, denies delivery before attachment, and removes rejected uploads through orphan cleanup. [Cloudinary upload presets](https://cloudinary.com/documentation/upload_presets)

**Verification before attachment.** Authorize the upload intent for the actor, community and purpose (issue, proof or avatar). Validate the provider’s asset identity, type, bytes and video duration server-side. Count all attachments when committing the parent, including photos added later. Attach an asset only to its intended parent and once. Keep the draft on error and retry or remove an orphan after its upload authorization expires.

**Feasibility check for delivery.** Signed uploads protect the write path. Test access to originals and derived thumbnails after a hide or membership removal, including previously obtained links. The viewer needs the same access as for the parent issue. Test a full 50 MB video and seeking. Some Cloudinary access controls require a paid plan. **Optional architecture:** an authorized app delivery handler can keep provider URLs server-side if it passes the same tests within the free hosting limits. Record the verified mechanism before shipping media. [Cloudinary access controls](https://cloudinary.com/documentation/control_access_to_media)

### Background Jobs & Notifications (confirmed)

**Notifications are in-app only — no external delivery.** Visible solely in the Notifications tab, ordered by recency. No email, SMS, or push for MVP. This significantly narrows what this section actually needs: there is no "fire and forget" / background delivery mechanism required anywhere here.

**Mechanically, a notification is just a row write.** A `Notification` table — `id`, `userId` (recipient), `type`, `relatedIssueId`/`relatedCommunityId`, `message`, `read`, `createdAt`. Written **synchronously**, in the same transaction as the triggering action (e.g., a status change), for each eligible recipient. Cheap even for dozens of reactors — no queue or background job needed, consistent with choosing Postgres specifically for atomic consistency. Reading it for the Notifications screen is a plain query ordered by `createdAt`.

**What genuinely needs a scheduled job — purely time-triggered, no user action involved:**
- The 14-day feedback window closing a Resolved issue into Closed
- The 7-day dissolve poll resolving

Use one daily Vercel Cron Route Handler to close elapsed Resolved windows, finalize elapsed dissolve polls and notify admins about currently eligible delayed issues. A live delay badge can appear before the daily notification. Process overdue rows after missed runs. Authenticate the scheduler, batch work within the execution budget, and recheck each item under lock before committing its outcome.

**What does NOT need a background job — runs inline instead:**
- **Reopen-threshold re-evaluation**, on each new rating/flag, runs synchronously inside the same service function that handles submitting that rating/flag. This was specifically designed to fire "at any point once the minimum is met" (Point 3) — the person whose flag crosses the threshold should see it reopen immediately, not after a batch job runs later. Cheap — a few queries, not real work.
- **Dissolve-poll cooldown check** — a simple inline comparison ("has a poll failed here within the cooldown window?") computed the moment someone tries to propose again. No job needed.

**Gap found and resolved — poll outcome notification (confirmed addition):** proposing a dissolve poll already notifies all members (Point 2), but the outcome itself was never explicitly confirmed to notify them too. Added: all members are notified of the poll's result (pass/fail) when it resolves — same in-app mechanism as every other notification.

Status recipients are the union of the reporter and current upvoters/commenters who can still read the issue. Add admins for reopen. Remove duplicates, including an admin who is also the reporter. Delay alerts are once per status stay. A second run must send no duplicate or stale notifications. For removal/rejection and poll outcomes, keep the recipient’s notification readable while rechecking any linked content.

### Third-Party Services (confirmed)

**Transactional email: Resend.** Needed for one unavoidable reason regardless of the earlier decision to skip notification emails: **password reset**. Email + password login requires a recovery path, or a locked-out user has none at all. Since this infrastructure has to exist anyway, it's also used for **email verification on signup** — a standard anti-abuse baseline, effectively free to add once the reset flow already requires the same service. This resolves a detail left implicit since Point 2 ("sign up and log in" didn't specify verification): **email verification is required on signup.** *(Exact current free-tier limits not quoted from memory — confirm at implementation time.)*

**Production prerequisite.** Resend’s default test sender delivers only to the account owner. Sending verification and reset mail to other users requires an authorized sender on a verified domain. Verify DNS control and send to a second test account. Use an isolated mail sink for local/CI tests. A free Vercel app hostname alone does not meet the sender requirement. [Resend sender-domain restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

**Maps (optional GPS pin): Leaflet + OpenStreetMap.** Members need to drop a pin without search, routing or geocoding. The original choice avoids a separate paid maps integration. Show attribution, load the map on demand and check the tile provider’s usage policy before deployment. Denied geolocation or unavailable tiles must leave text-only reporting usable. [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/)

**Explicitly not needed, and why:**
- **SMS** — no phone-based auth was decided, so no SMS provider.
- **Push notifications** — notifications are in-app only (confirmed above), so no push service (e.g., Firebase Cloud Messaging).
- **Payments** — out of MVP scope since Point 1.
- **Analytics, error tracking, rate-limiting services** — real needs, but they belong to later points (Observability → Point 11; rate-limiting → Point 7, Security), not Architecture's third-party-services scope.

---

## 5. Tech Stack

Most of this stack was already decided in the course of designing Architecture (Point 4), with reasoning written there — this section fills the remaining gaps (ORM, hosting, database hosting, CI/CD, repo host), then closes with a consolidated summary table.

### ORM / Database Access Layer (confirmed)
**Prisma.** Chosen over Drizzle for a solo-build-specific reason: Prisma has by far the largest TypeScript ORM community and documentation base — directly valuable when learning on the fly and hitting unfamiliar problems. Its **migrations are mature and built-in** (`prisma migrate`, generating and tracking migration history automatically), which Point 6 needs directly, and **Prisma Studio** gives a visual browser for the actual data — useful for debugging and for demonstrating the database structure live. Drizzle's traditional edge/serverless advantage (lighter runtime, better cold-start behavior) is addressed instead at the database hosting layer (next decision), so it isn't a Prisma-specific weakness once the right host is chosen.

### App Hosting (confirmed)
**Vercel.** Close to a formality given everything already decided: Vercel is the company behind Next.js, so every Next.js feature already committed to — Server Actions, Route Handlers, Intercepting Routes, Cron Jobs — is first-class and best-documented specifically there. Generous free tier, well-suited to our scale.

### Database Hosting (confirmed)
**Neon**, over Supabase and Railway. Neon is serverless Postgres with **native, excellent connection pooling built in** — directly solves the serverless-plus-database-connections problem that was Drizzle's traditional advantage over Prisma, which is why that concern didn't end up weighing against the Prisma decision above. Supabase was ruled out as bundling unused functionality (its own auth system, auto-generated APIs, realtime subscriptions) that duplicates or conflicts with decisions already made (Better Auth for auth, no real-time features by design) — complexity cost for features that would go unused. Railway was ruled out because its free tier behaves more like time-limited credits than a genuinely free-at-rest tier, which matters for a long-running student/portfolio project with no renewal budget.

### Repo Host (confirmed)
**GitHub.** Standard, free, and Vercel's git integration is built specifically around it.

### CI/CD (confirmed)
**Split responsibility, not one tool doing everything:**
- **Deployment: Vercel's built-in git integration.** Push to `main` deploys to production; every pull request automatically gets its own live preview URL. No custom pipeline needed for this part — it's exactly what the platform is built for.
- **Checks: a separate, lightweight GitHub Actions workflow** (type-check + lint + tests) that runs on every push and must pass — gating quality, not replacing Vercel's deploy. GitHub Actions earns its place specifically for custom pre-deploy steps, not for deployment itself, which Vercel already handles natively. Exact test suite contents are defined in Point 10 (Testing); this workflow is the mechanism that will run them.

### Tech Stack Summary

| Layer | Choice | Why (one line) |
|---|---|---|
| Framework | Next.js (App Router) | Full-stack, one codebase, current and well-documented |
| Language | TypeScript | Type safety end-to-end, pairs with Prisma's generated types |
| Database | PostgreSQL | Relational, transactional — matches our data shape (ratings, attempts, audit log) |
| ORM | Prisma | Mature built-in migrations, largest community, Prisma Studio |
| Styling / UI | Tailwind CSS + shadcn/ui | Standard pairing; accessible components (Radix-based) out of the box |
| Auth | Better Auth with the Prisma adapter | Email/password and Google sign-in with built-in account flows. See Point 4. |
| Sessions | Better Auth database sessions on Neon | Better Auth validates protected requests against sessions stored in PostgreSQL. |
| Media | Cloudinary | Managed storage + CDN + transformation — avoids a hand-built video pipeline |
| Maps | Leaflet + OpenStreetMap | Free, no billing setup, matches the simple pin-drop need |
| Email | Resend | Password reset + signup verification (the only email we need) |
| App Hosting | Vercel | Native home for every Next.js feature already in use |
| DB Hosting | Neon | Serverless Postgres with native connection pooling |
| Repo Host | GitHub | Standard, free, native Vercel integration |
| CI/CD | Vercel (deploy) + GitHub Actions (checks) | Deployment handled by the platform; checks gate it separately |

---

## 6. Data Model

### Entity Inventory (confirmed)
Compiled by working back through every prior point. Grouped by domain; full fields, relationships, constraints, and indexes to follow entity by entity.

The Prisma blocks are design sketches. When creating migrations, declare real relations and foreign keys for the ID fields, retain the specified unique constraints/indexes, and preserve historical rows when memberships are removed. Validate the complete schema and apply its migrations to empty and seeded Postgres databases. Optional schema extensions below are independent of the confirmed tables.

**Identity & Auth** (Better Auth with the Prisma adapter)
- **User** captures the stable application identity and basic profile. Community memberships refer to this user ID.
- **Account** identifies a linked Google account or a credential account. Better Auth stores and verifies credential password hashes.
- **Session** holds revocable login sessions in PostgreSQL, separate from community membership.
- **Verification** supports verification-related data required by Better Auth. Use the schema generated for the pinned configuration and Better Auth's expiry and consumption behavior. Confirm expiry and replay behavior in the Point 4 acceptance checks.

**Community & Membership**
- **Community** — name, description, type tag, join mode, invite code, archived state
- **CommunityMembership** — the central authorization source of truth (userId + communityId + role)
- **JoinRequest** — approval-mode only: requester, optional note, status
- **DissolvePoll**: proposer, seven-day window, electorate size, quorum and outcome
- **DissolvePollElector**: unique poll/user pair in the opening electorate
- **DissolvePollVote** — one per member, Yes/No

**Issues & Content**
- **Issue** — the core entity: reporter, description, location, status
- **IssueMedia** — attached photos/video
- **IssueUpdate** — reporter-only "Add Update" log entries, distinct from Comment
- **Comment** — open to all members
- **IssueStatusHistory** — added later in planning, alongside the Delayed feature: a timestamped record of every status transition, needed to compute "how long has this been stuck here" (and, as a side benefit, the Point 1 success metrics that had no data source until now)

**Interactions**
- **Upvote** — one per member per issue, togglable
- **SeverityRating** — one per member per issue, editable, 4-level (Minor/Moderate/Major/Critical, confirmed above)

**Resolution**
- **Attempt** — one per resolution cycle (note + its own feedback window); a new one is created on each resolution
- **AttemptMedia** — the attempt's proof photos (added during detailed modeling; originally folded into "Attempt" above, broken out as its own table for the same reason IssueMedia is separate from Issue)
- **SatisfactionRating** — one per member per attempt
- **NotFixedFlag** — one per member per attempt, with a reason, **permanent once submitted (confirmed) — no edit or retraction**

**Moderation**
- **Report** — reason (Spam/Offensive-Malicious/Irrelevant/Unverifiable-Insufficient), status, admin's hide decision. **Targets Issues only for MVP (confirmed) — see the tracked gap below.**

**Cross-cutting**
- **AuditLog** — every power-sensitive action: who, what, target, reason, when
- **Notification** — in-app only, per recipient

### Report Scope (confirmed)
**Issues only for MVP — not Comments.** Simpler model (a single `issueId` foreign key, not a polymorphic target), and comment-level reporting was never an actual decision — it only appeared as an inconsistency in an earlier wireframe example, not a designed requirement.

**Known, consciously accepted gap (tracked, not silently dropped):** this means there is currently **no moderation path for an offensive/malicious comment** short of removing the entire member — disproportionate for a single bad comment. If comment moderation is added post-MVP, it should **follow the same report-first pattern as issues**, for consistency with the "no unilateral admin removal" principle established throughout — not a separate, weaker rule invented later under time pressure.

### Entity Detail: Community & Membership (confirmed)
Foundation layer — nearly every other entity hangs off a Community or a CommunityMembership (authorization runs through it directly).

```prisma
model Community {
  id          String    @id @default(cuid())
  name        String
  description String?
  typeTag     String?
  joinMode    JoinMode  // INVITE | OPEN | APPROVAL
  inviteCode  String?   @unique
  isArchived  Boolean   @default(false)
  archivedAt  DateTime?
  createdById String    // FK -> User
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@index([isArchived, joinMode]) // the Explore screen's main query filters on exactly both
}
```
- `createdById` is stored explicitly, not inferred from "earliest ADMIN membership" — creation is an immutable fact that shouldn't depend on mutable role history (a creator could later be demoted or leave).
- No cached `memberCount` — computed live via a `COUNT` on CommunityMembership. At our scale, a live count is cheap and always accurate; caching risks staleness for no real benefit.

```prisma
model CommunityMembership {
  id            String    @id @default(cuid())
  userId        String
  communityId   String
  role          Role      // MEMBER | ADMIN
  joinedAt      DateTime  @default(now())
  lastVisitedAt DateTime?

  @@unique([userId, communityId])
  @@index([communityId])
  @@index([userId])
}
```
- **The single most performance-critical table in the schema** — `requireRole()` hits it on nearly every service call. `@@unique([userId, communityId])` does double duty: the data-integrity constraint (one role per user per community) *and* the exact index that lookup needs.
- The two single-column indexes serve different directions: `communityId` for "list all members" (Admin Panel), `userId` for "list all communities this user belongs to" (Home's merged feed, Communities List).
- **Unread counts:** count visible new issues with `createdAt > COALESCE(lastVisitedAt, joinedAt)`. Use a server-side visit timestamp and update only that member’s row when they open the community. A hidden or merged issue must not leak through a badge.
- **Hard-deleted on leaving a community** — a deliberate, scoped exception to "archive, don't delete." That principle protects *content/history* (communities, issues); Membership is a pure current-relationship record that nothing else references — every rating, comment, and issue links to `userId` directly, never through Membership — so deleting it loses no history at all.

```prisma
model JoinRequest {
  id            String    @id @default(cuid())
  userId        String
  communityId   String
  note          String?
  status        JoinRequestStatus // PENDING | APPROVED | REJECTED | CANCELLED
  pendingMarker Boolean?  // true only while PENDING, else null (see technique below)
  createdAt     DateTime  @default(now())
  resolvedAt    DateTime?
  resolvedById  String?

  @@unique([userId, communityId, pendingMarker])
  @@index([communityId, status])
}
```
- **Conditional-uniqueness technique (resolved, not deferred):** we want "one PENDING request per user per community, but a new one allowed after rejection" — a partial unique constraint in SQL terms. The selected Prisma design uses the nullable marker below. Fix: a nullable `pendingMarker` column, relying on standard SQL behavior that **`NULL` is never equal to another `NULL`** in a unique constraint. Set to `true` only while PENDING (blocking a second pending row for the same pair); the service layer resets it to `null` the moment a request is resolved, after which any number of resolved rows can coexist for that pair — enabling a fresh request post-rejection, matching the no-cooldown decision. Fully expressible in plain Prisma syntax, no raw SQL migration editing needed.
- `resolvedById` is stored directly for fast display ("approved by X") without a join; the same action is *also* captured in AuditLog, per our audit principle — intentional denormalization, not duplicated responsibility.

Cancellation clears the pending marker as part of the same write. Include a CANCELLED outcome if retaining the request. Approval creates membership, records the reviewing admin, clears the marker and notifies the requester atomically. Rejection permits a new pending request immediately.

```prisma
model DissolvePoll {
  id            String    @id @default(cuid())
  communityId   String
  proposedById  String
  startedAt     DateTime  @default(now())
  endsAt        DateTime
  status        PollStatus // ACTIVE | PASSED | FAILED
  eligibleCount Int       // size of the electorate at poll opening
  requiredVotes Int       // fixed quorum for this poll
  resolvedAt    DateTime?
  activeMarker  Boolean?  // true only while ACTIVE, else null — same technique as JoinRequest

  @@unique([communityId, activeMarker])
  @@index([communityId, status])
}
```
- Same conditional-uniqueness technique as JoinRequest, applied to "only one ACTIVE poll per community at a time."
- The cooldown-after-failure check (Point 2) needs no dedicated field — it's an inline query against the most recent `FAILED` poll's `resolvedAt`, exactly as designed.

```prisma
model DissolvePollElector {
  pollId String
  userId String

  @@id([pollId, userId])
}

model DissolvePollVote {
  id       String   @id @default(cuid())
  pollId   String
  userId   String
  vote     VoteChoice // YES | NO
  votedAt  DateTime @default(now())

  @@unique([pollId, userId])
}
```
**Archive poll eligibility and quorum.** Only a current administrator may propose a poll in a non-archived community with at least two members. In one transaction, create the poll and snapshot the IDs of all current members in DissolvePollElector, including the proposer and other administrators. Store the electorate size (N) and required turnout on the poll. The quorum is the greater of two ballots and half of N rounded up. Membership changes do not shrink that quorum.

- A ballot references the electorate row for its own poll/user pair. The unique ballot pair permits at most one ballot for each elector.
- To submit or change a ballot, a voter must be in the opening snapshot and still hold a membership in the community. Each voter has one equally weighted Yes or No ballot. An edit replaces the existing choice before the deadline. New members outside the snapshot cannot vote. An already-cast ballot still counts if a member leaves or is removed. Former members cannot submit or change a ballot while outside the community.
- Close voting at the seven-day deadline, even if the daily job runs later. Pass only when the number of distinct ballots reaches the quorum and Yes exceeds No. Insufficient turnout, a tie or zero votes leaves the community open. With six eligible members, one Yes fails, two Yes and one No pass, and two Yes and two No fail. If the last member leaves during an active poll, mark the poll failed and archive under the separate empty-community rule.
- Finalise once under lock. Record the result and audit details (electorate size, quorum, Yes and No counts and outcome reason). Archive on pass, preserving history. Notify current members of the outcome in the same transaction. Calculate the failure cooldown from the stored resolution time.

### Entity Detail: Issues & Content (confirmed)

**Counts: live-computed, not cached (confirmed, explicit trade-off accepted).** Every canonical card needs upvote count, comment count, and severity median + vote count. Caching these on Issue would mean every interaction becomes a multi-table transactional write (update the child row *and* recompute the cached value); live computation keeps writes single-table and sidesteps an entire class of bugs (a cached value silently drifting from reality) — a real risk in a solo build. PostgreSQL's native `PERCENTILE_CONT` aggregate makes even the severity median a built-in SQL computation, not custom application logic, so this stays performant at our scale. Not a one-way door — switching to cached counts later, if real usage ever justifies it, is a contained change.

**Stored status and section.** The daily job writes `RESOLVED → CLOSED`. Section follows the stored status. Feedback eligibility also checks the current attempt’s deadline, so a late scheduler cannot extend the voting window.

```prisma
model Issue {
  id                     String      @id @default(cuid())
  communityId            String
  reporterId             String
  mergedIntoId           String?     // FK -> Issue. A non-null value marks a retained duplicate.
  description            String
  locationText           String
  locationLat            Float?
  locationLng            Float?
  status                 IssueStatus // OPEN | ACKNOWLEDGED | IN_PROGRESS | RESOLVED | CLOSED | NOT_ACTIONABLE
  notActionableReason    String?     // required when status = NOT_ACTIONABLE, enforced in the service layer
  isHidden               Boolean     @default(false) // added when modeling Moderation below — see note there
  hiddenAt               DateTime?
  inProgressEstimatedAt  DateTime?   // admin's optional self-declared expected resolution date — added later in planning, see Delay Tracking below
  createdAt              DateTime    @default(now())
  updatedAt              DateTime    @updatedAt

  @@index([communityId, status])
  @@index([communityId, createdAt])
  @@index([mergedIntoId])
}
```
**Gap caught and fixed while modeling Moderation (below):** the Hide mechanism was fully designed back in Point 2/3, but `isHidden`/`hiddenAt` were missing from this model when it was first written — Issue had no way to actually represent "this is currently hidden." Added retroactively here rather than left as a silent omission.
```prisma
model DuplicateSuggestion {
  id           String   @id @default(cuid())
  sourceIssueId String
  targetIssueId String
  suggestedById String
  status       DuplicateSuggestionStatus // PENDING | ACCEPTED | DISMISSED
  createdAt    DateTime @default(now())
  decidedById  String?
  decidedAt    DateTime?

  @@index([sourceIssueId, status])
  @@index([targetIssueId])
}
```

**Duplicate merge.** A DuplicateSuggestion stores source and target issue IDs, the suggesting member, status (PENDING, ACCEPTED or DISMISSED), the deciding administrator and decision time. This is separate from the moderation Report. The administrator supplies a reason when confirming a merge.

- The source must be visible and Open. The target must be a visible Open, Acknowledged or In Progress issue in the same community. Both must be distinct and unmerged. A source with merged reports already pointing to it cannot be merged away. An Acknowledged or In Progress source keeps its own work history. Resolved, Closed and Not Actionable issues are ineligible on either side. A recurrence after a completed repair starts a separate issue.
- Preserve the source ID, reporter, description, location, media and status history. Set the source's mergedIntoId to the target ID. The source becomes read-only and drops out of ordinary feeds and counts. Its old link displays a merge notice and a link to the target only for viewers authorised to see both issues. Both original reporters remain credited on their respective records.
- Combine upvotes by user ID. Copy source-only votes and severity ratings to the target, and count overlapping users once. If a member rated both, retain the target severity rating in the combined tally. Keep the source's original vote and rating rows as history. Recompute the target median from distinct member ratings.
- Move comments to the target, preserving IDs, authors and timestamps. Record their original issue ID in Comment.originIssueId. Source attachments stay on the source. Keep the target's status, deadlines and resolution attempts unchanged.
- Lock both issue rows in stable ID order, recheck role, status and visibility and commit the link, contribution changes and review in one transaction. Record an ISSUE_MERGED audit event with source, destination, actor, reason and time. Retries cannot count contributions twice. Apply current permissions to both ends of an old link.

**Other edit persistence.** A deletion timestamp can represent the reporter's Open-only Delete while preserving internal history. A nullable update reference on IssueMedia can associate added photos with the timestamped update. Retain the IssueMedia/AttemptMedia distinction and enforce the original issue-wide attachment limits.

No `initialSeverity` field — the reporter's required severity pick at creation isn't special-cased; it's just a normal `SeverityRating` row, created in the same transaction as the Issue itself, consistent with "the reporter's own rating counts as just one vote" (Point 2).

```prisma
model IssueMedia {
  id                 String    @id @default(cuid())
  issueId            String
  url                String    // Cloudinary-served URL
  cloudinaryPublicId String    // needed to delete/manage the asset via Cloudinary's API later
  type               MediaType // PHOTO | VIDEO
  order              Int       // display order; order 0 = canonical card thumbnail
  createdAt          DateTime  @default(now())

  @@index([issueId])
}
```
`cloudinaryPublicId` is a small, deliberate addition: without it, deleting our database row wouldn't delete the actual file from Cloudinary, leaving orphaned media indefinitely — a real storage-cost/limit concern on a free tier.

```prisma
model IssueUpdate {
  id        String   @id @default(cuid())
  issueId   String
  authorId  String   // always the reporter — enforced via requireOwner(), not a DB constraint
  content   String
  createdAt DateTime @default(now())

  @@index([issueId])
}
```
No `updatedAt` — explicitly append-only/immutable, matching "appends as a timestamped entry... rather than overwriting" (Point 3).

```prisma
model Comment {
  id        String   @id @default(cuid())
  issueId   String
  authorId  String
  originIssueId String? // original issue when moved by a confirmed duplicate merge
  content   String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([issueId])
}
```
**Confirmed:** an authorized author can edit or delete their existing comment in any issue status. `updatedAt` is present (unlike IssueUpdate) to support this. **Deletion is a hard delete**, deliberately different from Issue/Community's archive-don't-delete rule — a comment author controlling their own words is self-expression, not an accountability-relevant action, so it doesn't conflict with the principle guarding against admins silencing *others'* content.

### Entity Detail: Interactions (confirmed)
The simplest entities in the inventory, but with one subtle, deliberate distinction between them.

```prisma
model Upvote {
  id        String   @id @default(cuid())
  issueId   String
  userId    String
  createdAt DateTime @default(now())

  @@unique([issueId, userId])
}
```
- **A true toggle, implemented by row existence** — upvoting inserts the row, un-upvoting deletes it entirely. No boolean "active" flag, since existence *is* the state. No soft-delete either: upvotes aren't power-sensitive actions needing an audit trail.
- `@@unique([issueId, userId])` does its now-familiar double duty: the integrity constraint (one upvote per member per issue) *and* the query index — Postgres can use a composite index's leading column (`issueId`) efficiently even for queries filtering only on that column, so this single constraint covers both "has this user upvoted this issue" and "count all upvotes for this issue" without a redundant second index.

```prisma
model SeverityRating {
  id        String        @id @default(cuid())
  issueId   String
  userId    String
  level     SeverityLevel // MINOR | MODERATE | MAJOR | CRITICAL
  createdAt DateTime      @default(now())
  updatedAt DateTime      @updatedAt

  @@unique([issueId, userId])
}
```
- **Edit-only, not a toggle — deliberately different from Upvote.** A member can change their assessment, but there's no "retract" action: every issue requires at least one severity rating from creation (the reporter's mandatory pick), so allowing arbitrary deletion could bring an issue's rating count to zero in an edge case (e.g., a solo rater deleting theirs). `updatedAt` reflects that ratings are editable, same reasoning as Comment.
- References `issueId` directly, **not** an Attempt — severity describes how bad the underlying problem is, a property of the issue itself, independent of resolution attempts. Contrast with `SatisfactionRating` next, which *does* reference a specific Attempt, since satisfaction is about "how good was *this* fix," not the issue as a whole. Severity doesn't reset or get re-asked on reopen.

### Entity Detail: Resolution (confirmed)
The most structurally rich group — carries the status transitions, reopen/attempt versioning, and the 14-day window logic from Point 3.

```prisma
model Attempt {
  id             String        @id @default(cuid())
  issueId        String
  attemptNumber  Int           // 1, 2, 3... per issue, increments at each resolution
  resolutionNote String
  resolvedAt     DateTime      @default(now())
  resolvedById   String        // the admin who resolved this attempt
  reopenedAt     DateTime?     // null until this attempt triggers a reopen, also null after normal closure
  reopenReason   ReopenReason? // FLAGGED_NOT_FIXED | LOW_SATISFACTION — set only when reopenedAt is set

  @@unique([issueId, attemptNumber])
  @@index([issueId])
  @@index([resolvedAt]) // supports the cron job's live "resolvedAt + 14 days <= now()" query
}
```
- **"Current attempt" is not a stored flag** — derived live as `ORDER BY attemptNumber DESC LIMIT 1` for that issue. A cached "isCurrent" boolean risks going stale if a write path ever forgets to flip it; a live lookup by rank can't drift.
- **No stored `feedbackWindowEndsAt` field** — the cron job compares `resolvedAt + 14 days <= now()` directly. Beyond consistency with the live-computation approach, this avoids needing a backfill migration for every existing row if the 14-day window value ever changes later — a live comparison just picks up the new constant automatically.
- **Clarification (not a new decision):** Since In Progress is an explicitly optional, admin-chosen step, the system's automatic reopen always lands on **Acknowledged** — the admin can move it to In Progress themselves afterward. Follows directly from In Progress being admin-controlled, not a new judgment call.
- **Reopen-reason tie-break rule (confirmed):** the two reopen triggers (flags ≥40%, or average satisfaction ≤2/5) could theoretically both cross threshold on the same incoming rating. Resolved as: **check Trigger A (flags) first; record that reason if it fired; only check Trigger B otherwise** — matches the wireframe's example reasons exactly, and gives a deterministic rule rather than an ambiguous "which one do we log."

For a retry or competing feedback submissions, serialize evaluation on the same issue. Number each new resolution under that lock. A reopen updates the existing attempt’s `reopenedAt` and `reopenReason`. A normal close leaves those fields null and forbids further feedback by status and deadline.

```prisma
model AttemptMedia {
  id                 String   @id @default(cuid())
  attemptId          String
  url                String
  cloudinaryPublicId String
  order              Int
  createdAt          DateTime @default(now())

  @@index([attemptId])
}
```
Separate from `IssueMedia` rather than one shared polymorphic table — same reasoning as keeping Report issue-only (avoiding nullable dual-FK polymorphism). **Deliberately no `type` field** — every mention of resolution proof throughout this project said "photos" specifically, never video, unlike the original issue report which explicitly allows both. Photo-only by design, not an oversight.

```prisma
model SatisfactionRating {
  id        String            @id @default(cuid())
  attemptId String            // NOT issueId — new feedback belongs to the next resolution
  userId    String
  level     SatisfactionLevel // POOR | FAIR | GOOD | GREAT | EXCELLENT
  comment   String?
  createdAt DateTime          @default(now())
  updatedAt DateTime          @updatedAt

  @@unique([attemptId, userId])
  @@index([attemptId])
}
```
**Editable during the feedback window.** Preserve `createdAt` and update `updatedAt` when the member edits their rating. Recheck the reopen thresholds after each edit.

```prisma
model NotFixedFlag {
  id        String   @id @default(cuid())
  attemptId String
  userId    String
  reason    String
  createdAt DateTime @default(now())

  @@unique([attemptId, userId])
  @@index([attemptId])
}
```
**Confirmed: permanent once submitted — no edit, no retraction.** A flag is effectively evidence feeding an accountability mechanism (the reopen trigger); allowing retroactive edits or retraction after it may have already influenced a reopen outcome would conflict with "every power-sensitive action leaves a trace," the principle established throughout this project.

### Entity Detail: Moderation & Cross-cutting (confirmed)

```prisma
model Report {
  id           String       @id @default(cuid())
  issueId      String
  reporterId   String       // always stored internally, regardless of admin-visibility question (see Open Items)
  reason       ReportReason // SPAM | OFFENSIVE_MALICIOUS | IRRELEVANT | UNVERIFIABLE
  status       ReportStatus // OPEN | HIDDEN | DISMISSED
  resolvedById String?
  resolvedAt   DateTime?
  createdAt    DateTime     @default(now())

  @@unique([issueId, reporterId])
  @@index([issueId, status])
}
```
- Keep `reporterId` for the one-report-per-person constraint. Expose the filer identity only to the filer and omit it from moderation views and audit details visible to other members or admins.
- `@@unique([issueId, reporterId])` — one report per person per issue, permanently. Unlike `JoinRequest`, **no** conditional-uniqueness trick to allow re-reporting after a dismissal — reports are moderation tooling, not a core recurring user journey the way joining is, so this simpler rule is a reasonable MVP scope choice, not an unexamined gap.

**Un-hide (confirmed addition — fixes a real gap, Hide was never reversible before now):** any admin can un-hide a previously hidden issue. This flips `Issue.isHidden` back to `false` (logged as its own `AuditLog` entry), while the original `Report` row **stays permanently `HIDDEN`** — an immutable historical record of what was originally decided, never silently erased, consistent with the audit principle. Surfaced in the product via a **"Hidden" view within the Admin Panel's Reports tab** (listing currently hidden `Issue` rows with `isHidden = true`, each with an Un-hide action) — without this, the field would exist in the schema with no way to reach it.

```prisma
model AuditLog {
  id          String      @id @default(cuid())
  communityId String
  actorId     String?     // null only for a system action, such as scheduled poll closure
  action      AuditAction // HIDE_POST | UNHIDE_POST | MEMBER_REMOVED | ADMIN_PROMOTED | ADMIN_DEMOTED | ISSUE_NOT_ACTIONABLE | DISSOLVE_POLL_OUTCOME | IN_PROGRESS_ESTIMATE_REVISED | ISSUE_MERGED
  targetType  String      // "Issue" | "User" | "DissolvePoll"
  targetId    String
  reason      String?     // required for some actions (app-layer enforced), optional for others
  reportId    String?     // FK to the triggering Report for a hide
  details     Json?    // structured poll counts or merge destination when applicable
  createdAt   DateTime    @default(now())

  @@index([communityId, createdAt])
  @@index([targetType, targetId])
}
```
**Why this uses a polymorphic `targetType`/`targetId` pair while `Report` deliberately avoided the same pattern — not an inconsistency, a different usage pattern:** `Report` is read constantly in the app's core operational path (every Reports-queue page load needs to join back to the actual issue content), so a flexible target would force a permanent if/else into frequently-run code. `AuditLog` is read rarely and only as a historical trail ("what happened to issue #123," "what has this admin done") — never joined into live, performance-sensitive application screens. The rule is "avoid polymorphism on anything joined constantly in live operational queries"; a rarely-read historical log is exactly the standard, accepted exception to that rule, industry-wide.

**Deliberately excludes routine status progressions** (Acknowledge, In Progress, Resolve) — the system's expected good-faith workflow, not actions carrying the accountability risk this log exists to guard against; their own timestamps already provide a natural record.

```prisma
model Notification {
  id                 String           @id @default(cuid())
  userId             String           // recipient
  type               NotificationType
  relatedIssueId     String?
  relatedCommunityId String?
  message            String
  read               Boolean          @default(false)
  createdAt          DateTime         @default(now())

  @@index([userId, createdAt])
  @@index([userId, read])
}
```
The two nullable relation columns are **not** the same polymorphism concern as Report — this is a row with two *specific, bounded* possible relations (issue-related or community-related), each its own dedicated column, not one generic typeless target. `@@index([userId, read])` is a small, free addition enabling an unread-count badge at the notification-bell level later, if wanted.

### Entity Detail: Delay Tracking & Escalation (confirmed — added later in planning)
This entire group was added after a gap was raised late in planning: the original design solved "issues reach an owner" but never closed the loop on "an owner who simply never acts." Everything below exists to fix that.

```prisma
model IssueStatusHistory {
  id          String        @id @default(cuid())
  issueId     String
  fromStatus  IssueStatus?  // null for the initial creation entry
  toStatus    IssueStatus
  changedById String?       // null for system-driven transitions (e.g., the cron's RESOLVED→CLOSED)
  changedAt   DateTime      @default(now())

  @@index([issueId, changedAt])
}
```
- **Necessary foundation this feature couldn't exist without:** `Issue.updatedAt` gets overwritten by any edit at all, so it can't reliably answer "how long has this specifically been stuck in Acknowledged?" This table is a full timestamped transition log, purpose-built for that question.
- **Why this doesn't contradict AuditLog's deliberate exclusion of routine status progressions, sitting right above it:** AuditLog exists to flag accountability-risk *actions* (Hide, removal, promotions); IssueStatusHistory exists purely to record *when timing changed*, for every transition, including the routine good-faith ones AuditLog intentionally leaves out. Different purpose, not an inconsistent rule — same "different usage, different answer" reasoning already used to justify AuditLog's own polymorphic shape.
- **A genuine bonus, not the reason this was built:** this table is also what finally makes Point 1's success metric ("% of issues acknowledged within a set time") computable — it had no data source until now.

**Delay thresholds (confirmed), computed live from this table, never stored:**
- **Open:** delayed if `now() − issue.createdAt ≥ 14 days`
- **Acknowledged:** delayed if `now() − [most recent entry where toStatus = ACKNOWLEDGED].changedAt ≥ 14 days`
- **In Progress:** compare `now()` directly with the estimate for this stay. Without one, compare with the time of entry into In Progress plus 14 days. An estimate is an absolute deadline. Overdue duration is the time since the applicable deadline.

**Guarding the estimate against quiet abuse (confirmed):** an admin could otherwise keep pushing `inProgressEstimatedAt` back indefinitely to dodge ever appearing delayed. Fix: **setting it the first time requires no reason; revising an already-set estimate requires one**, logged as an `AuditLog` entry (`IN_PROGRESS_ESTIMATE_REVISED`, added to the enum above) — reuses infrastructure already built rather than inventing new tracking, consistent with "every power-sensitive action leaves a trace."

**Sort order within the Delayed tab (confirmed) — two keys, not a blended score:**
1. **Primary: severity tier** (Critical → Major → Moderate → Minor)
2. **Secondary, only within the same tier: longest-overdue first**, with **upvote count as the tie-break** when overdue durations are equal. Use issue ID for any remaining tie

Deliberately **delay-dominant, not upvote-dominant**, within a tier: a Major issue delayed 19 days outranks a Major issue delayed 15 days *regardless of upvotes*. This is the part that makes Delayed functionally different from Active rather than "Active, filtered" — if popularity could still win the ordering here, an unpopular-but-genuinely-neglected issue could keep losing exactly the same contest it already loses on Active. No blended numeric formula (severity + delay + upvotes with made-up weights) — same reasoning as every other place in this project that chose two clean keys over an arbitrary weighted score.

**Visibility (confirmed):** the Delayed tab is visible to **all members**, not admin-only — consistent with the community-wide-pressure philosophy used everywhere else (e.g., severity ratings, satisfaction ratings), not treated like the admin-only Reports queue.

**Dual-listing, not a move (confirmed):** a delayed issue is **not removed from Active** — it appears in both Active and Delayed simultaneously. Delayed is a live query layered on top of Active ("Open/Acknowledged/In Progress issues past threshold"), not a status an issue transitions into. The moment an admin acts on it, it simply stops matching the query — no explicit "un-delay" transition needed, same reasoning as why Hide never needed its own status either.

**Historical indicator on Resolved/Closed cards (confirmed):** once an issue leaves Active, if it was *ever* delayed at some point, its card permanently shows a past-tense note ("Was delayed 19 days while Acknowledged"), computed from the status history and deadlines in force during each stay. Exists specifically to close a loophole: without it, resolving something right before anyone notices it was neglected would leave a clean-looking record, as if nothing happened — same instinct as showing "took 3 attempts" rather than hiding a bumpy resolution history.

**Reconstructing a revised estimate.** A transition timestamp and the latest value of `inProgressEstimatedAt` cannot tell whether a previous deadline was missed. Record the first estimate, effective time, status-history entry, and old/new deadlines on revision. Keep the required revision reason. At transition or revision, compare the time with the deadline then in force, including an overrun that began and ended between cron runs. Preserve the evidence across reopen. A new stay uses the fallback until it has its own estimate.

**Optional schema implementations.** Extend the existing status history and estimate audit payload with those fields, or store effective deadline intervals keyed by the stay. Either must reproduce the historical badge after an overdue estimate is moved forward. For delay-alert deduplication, a timestamp on the stay or a unique event/recipient key can meet the retry requirement. Choose one representation in the migration rather than maintaining both.

**Notification:** the same daily job checks for eligible delayed issues and notifies current admins once per status stay. Recheck the issue’s status and visibility at delivery. Persist evidence of the event so overlapping runs or a retry cannot send it twice.

**Deliberately not built (confirmed, not a silent gap):** no "most delayed" sort option added to Active or Home's own sort chips, and delay is **not** blended into Active/Home's default ranking. Delay surfaces only via the card's conditional indicator (wherever the card appears) and the dedicated Delayed tab — kept separate from a true multi-signal ranking system, which is intentionally left to the person's own planned future direction (see Open Items: ML-based feed ranking).

---

## 7. Security

### Existing security controls
- **Auth and authorization:** Point 4 defines Better Auth, revocable database sessions and the central `requireRole()` and `requireOwner()` checks.
- **SQL injection:** Prisma uses parameterized queries by default, protected as long as the project never drops into raw string-concatenated SQL. If `$queryRaw` is ever needed, it must use tagged template literals, not string concatenation, to stay safe.
- **HTTPS:** provisioned automatically by Vercel for every deployment — nothing to configure.

### Password Hashing (confirmed)
Better Auth hashes and verifies passwords through its built-in credential flow. Keep password hashes, session identifiers, verification tokens and reset links out of client responses and logs.

### Input Validation (confirmed)
**Zod.** Pairs specifically well with the Server Actions pattern already chosen: one schema per form validates incoming data server-side *and* can drive client-side validation UI, with type inference shared between both — no duplicated validation logic between client and server.

### CSRF (confirmed)
Use the framework’s Server Action origin protections and Better Auth’s callback/CSRF protections. Check the origin on custom cookie-authenticated write handlers, and authenticate the cron handler separately. Every mutation still authorizes its actor against the actual resource.

### XSS (confirmed)
Render descriptions, comments, update logs and user-supplied reasons as plain text. React escapes text in JSX. Never use `dangerouslySetInnerHTML` with user content.

### Secrets Management (confirmed)
**`.env.local`** for local development (gitignored, never committed). **Vercel's Environment Variables dashboard** for production/preview secrets — database URL, Better Auth secret and base URL, Google OAuth credentials, Cloudinary and Resend API keys. Standard practice, stated explicitly rather than left implicit.

### Rate Limiting (confirmed)
**Upstash Redis + `@upstash/ratelimit`.** Lightweight, serverless-friendly, free tier — the standard pairing for a Vercel app needing rate limiting without running a dedicated Redis server. Apply shared limits to Better Auth email sign-in, verification resends and password-reset requests at the server boundary, and to issue/comment creation in the service layer. Cover the actual handlers used by the client and test from separate function instances. Exact thresholds are an implementation-time detail; the mechanism is confirmed now.

### Backups (confirmed)
**Neon's built-in point-in-time recovery** — not custom backup tooling. Consistent with the philosophy used throughout (Cloudinary for media, Better Auth for auth): lean on what the chosen host already solves rather than rebuilding it. *(Exact current retention window on the free tier — confirm at implementation time, not quoted from memory.)*

---

## 8. Project Structure

### Expanded Folder Structure (confirmed)
Point 4 defined `app/` and a thin `lib/services/`; filling in the rest:

```
prisma/
  schema.prisma
  seed.ts

lib/
  services/           # business logic + requireRole/requireOwner (Point 4)
  validations/        # Zod schemas — one per form/action
  errors.ts           # custom error classes (see Error Handling below)
  env.ts              # validated, typed environment variables (see below)
  constants.ts        # centralizes every "magic number" already decided —
                       #   14-day window, 7-day poll, 40% threshold, 4-response minimum,
                       #   5 photos/10MB, 1 video/60s/50MB, etc.
  auth.ts             # Better Auth server config and Prisma adapter
  auth-client.ts      # Better Auth React client
  prisma.ts           # Prisma client singleton
  cloudinary.ts
  email.ts            # Resend config
  rate-limit.ts       # Upstash config

components/
  ui/                 # shadcn primitives (generated)
  ...                 # shared custom components — issue-card.tsx (the canonical card),
                       #   nav-sidebar.tsx, bottom-nav.tsx, severity-picker.tsx, etc.

middleware.ts         # coarse route gate; use the naming convention for the pinned Next.js version
```
**`constants.ts` is worth calling out specifically:** every numeric threshold locked in across this project — reopen %, feedback window days, file size caps — has so far lived scattered through prose across many sections. Centralizing them in one file means changing, say, the 14-day window later is a one-line edit, not a hunt through the codebase.

**Tests: colocated** (e.g., `issue-card.test.tsx` next to `issue-card.tsx`), not a separate mirrored `tests/` tree — easier to spot a file with no test next to it, and the more common modern convention. Exact test *content* is Point 10's job; this just establishes where they'll live.

### Naming Conventions (confirmed)
- **Files:** kebab-case (`issue-card.tsx`), matching Next.js's own convention (`page.tsx`, `layout.tsx`); **components themselves** stay PascalCase inside the file (`export function IssueCard()`).
- **Database naming:** Prisma's PascalCase defaults are kept as-is — **no `@@map`/`@map` directives** to force snake_case tables/columns. That convention mismatch mainly matters when multiple tools/languages query the database directly; this project is Prisma-only end-to-end, so there's no real downside, and it avoids extra noise in every model. A conscious choice, not an oversight.
- **Booleans:** `is`/`has` prefix (`isHidden`, `isArchived`) — already the pattern used unintentionally throughout Point 6's data model; formalized here.
- **Server Actions / service functions:** verb-first (`createIssue`, `resolveIssue`, `requireRole`) — matches everything already written.

### Linting & Formatting (confirmed)
**ESLint (`eslint-config-next`) + Prettier**, deliberately chosen over a newer all-in-one tool like Biome — maximum compatibility with Next.js-specific lint rules and the most available documentation, which matters for a solo learner. **TypeScript `strict: true`** — already Next.js's default, confirmed explicitly here rather than left assumed. Pre-commit enforcement (Husky + lint-staged) is deferred to Point 9 (Git workflow), to avoid deciding it twice.

### Environment Configuration (confirmed)
- **`.env.example`** committed to the repo — lists every required variable *name* with no real values, so the project is actually runnable by someone else from a fresh clone (including faculty evaluating it).
- **`lib/env.ts` — validated at startup, not accessed raw.** Reuses Zod (Point 7) for a second purpose: parse `process.env` through one schema once, export a typed `env` object, and use that everywhere instead of scattered raw `process.env.X` calls. A missing or malformed variable fails loudly at startup instead of crashing mysteriously deep in a later request.
- **Neon + Vercel database branching:** Neon supports an isolated database branch per PR preview, mirroring git branches but for data — preview deployments can get their own throwaway database automatically, never touching production data. A "free" capability from the stack already chosen. *(Exact current setup — confirm at implementation time.)*

### Error Handling (confirmed)
- **A small custom error taxonomy in `lib/errors.ts`:** `UnauthorizedError` (401), `ForbiddenError` (403) — already implied by the `requireRole`/`requireOwner` examples in Point 4, formalized here — plus `NotFoundError` (404), `ValidationError` (400, Zod failures), `ConflictError` (409, e.g. a duplicate join request).
- **Server Action error pattern (two deliberate paths, not one):** *expected, user-facing* errors (validation failed, "you're not allowed to do this") **return a structured result** (`{ success: false, error: "..." }`) for inline display. *Unexpected* errors (a bug, the database being down) **throw**, caught by Next.js's file-based `error.tsx` boundary. A root-level `error.tsx` is enough for MVP; nested boundaries can be added later if a specific section needs custom recovery UI.
- **`not-found.tsx`** renders inaccessible or absent page resources. Translate the service’s `NotFoundError` to Next.js `notFound()` at the page boundary.
- **Never leak internals to the client** — unexpected errors always map to a generic, safe message; only the project's own intentional error types get specific, friendly text, since those are safe by construction.

- **External failures and retries.** An upload or mail outage gets a retryable, generic message. Password-reset responses must not disclose whether an address exists. Limit responses carry retry timing. Preserve form inputs after a recoverable failure and refresh affected reads after commit. For retryable creates, reuse a stable submission ID and prevent a second commit for the same actor and submission.

**Scope note:** where errors actually get logged/tracked is **Point 11 (Observability)**, not here — this section defines the throwing/catching *pattern*, not the destination.

---

## 9. Development Workflow

**Context:** solo team of two — the person + AI agent. The workflow below is deliberately adapted for that, not team-sized process stripped down to nothing, nor process abandoned for lack of a second human.

### Branching (confirmed)
**Trunk-based, not GitFlow.** `main` is always deployable; short-lived feature branches split off it and merge back via PR. GitFlow's `develop`/`release`/`hotfix` branches solve a coordination problem across many developers that doesn't exist here — trunk-based is simpler *and* what most companies actually use now, making it the more resume-relevant choice too.

**Branch naming:** `type/short-description`, tied to a GitHub Issue number where one exists — e.g. `feat/12-severity-rating-picker`, `fix/23-duplicate-nudge-bug`. Types match the commit convention below.

### Commits (confirmed)
**Conventional Commits** (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`) — the real industry standard, enables automated changelogs later if ever wanted. Enforced via a `commitlint` + Husky commit-msg hook — this is the pre-commit tooling explicitly deferred from Point 8 to here.

### PR Review — the solo-specific answer (confirmed)
**Not skipped, and not self-review in disguise.** A PR isn't just "someone else looks at it" — it's also CI running (the lint/typecheck/test workflow from Point 5), Vercel auto-generating a clickable preview URL, and a forced pause to read the diff in GitHub's review UI, which catches things editor-view doesn't. Throwing PRs away for lack of a second human would lose most of that value.

**The genuinely solo-specific piece: AI agent as reviewer.** Before merging, the diff is pasted for a review pass — checked against this document's confirmed decisions (did this actually call `requireRole` correctly? does it match the confirmed `Attempt` versioning logic? etc.). A real second opinion, not disguised self-review.

**Full flow:** feature/logic/schema change → branch → PR → CI passes + AI agent review pass + preview clicked through → **squash merge** (keeps `main`'s history clean — one commit per feature — while the branch itself can carry messy "wip"/"fix typo" commits guilt-free).

**Pragmatic exception:** trivial, zero-risk changes (a typo, a README edit) go direct-to-`main` — a process that creates friction on genuinely harmless changes is a process that gets abandoned.

**Branch protection on `main`:** requires the Point 5 CI workflow to pass before merge.

### Issue Tracking (confirmed)
**GitHub Issues**, not a separate tool like Jira or Linear — zero cost, native PR-linking (`Closes #12`), and itself a transferable, widely-used skill. Lightweight labels: `bug`, `enhancement`, `chore`. Created once the project moves from planning into actual implementation — this document is the spec; GitHub Issues is where it gets broken into trackable build work.

### Explicitly Ruled Out (not silently skipped)
- **Semantic version tags/releases** — this is a continuously-deployed web app, not a distributed package; Vercel's deployment history and commit SHAs already serve that role.
- **A formal CHANGELOG file** — optional nice-to-have, not core for MVP.

---

## 10. Testing

### Test Levels (for reference)
- **Unit tests** — one function, completely alone (e.g., does `requireRole()` correctly reject a non-admin?)
- **Integration tests** — several pieces together, hitting a real database (e.g., does resolving an issue create an Attempt row *and* update status, correctly, together?)
- **E2E (end-to-end) tests** — an automated browser literally clicks through the real app like a user would
- **Accessibility tests** — automated scans enforcing the Point 3 Accessibility Guidelines as real checks, not just a document section

### Tools (confirmed)
- **Vitest** for unit/integration tests — the current TypeScript standard, fast, minimal configuration.
- **Playwright** for E2E, over Cypress — multi-browser capable, a visual mode for watching the browser act (useful for learning), and accessibility scanning integrated using `@axe-core/playwright`, which is how Point 3's Accessibility Guidelines become enforced CI checks rather than just intentions.
- **Testing Library** for component-level tests — forces querying elements the way a screen reader would ("find the button labeled X"), not by implementation detail. A component that's hard to test this way is usually also a component with an accessibility problem — the tool and the accessibility goal reinforce each other.

### What Gets Tested — Prioritized, Not Exhaustive (confirmed)
Testing everything isn't realistic or even standard practice for a solo project. The real question is what's actually risky if it breaks, not raw coverage.

**High priority — novel, rule-heavy logic where a bug is a real correctness or security problem:**
- `requireRole()` / `requireOwner()` — the single most important thing to test in the app; a bug here is a security hole
- Reopen-threshold logic (40% flags OR ≤2/5 satisfaction, the 4-response minimum guard, the tie-break rule)
- Attempt versioning on reopen
- Status transitions (verify permitted skips such as Acknowledged directly to Resolved, and reject other edges; `NOT_ACTIONABLE` requires a reason)
- Severity median calculation
- Dissolve poll logic (opening electorate, quorum and strict Yes majority, ballot edits, ties, insufficient turnout and late votes)
- **The conditional-uniqueness NULL tricks on JoinRequest and DissolvePoll** — subtle, exactly the kind of thing that looks correct in code review but silently breaks
- **Delay threshold computation and the Delayed-tab sort** (added later in planning) — the 14-day/estimate-based threshold logic per status, the severity-tier-then-delay-then-upvotes sort, and the historical "was ever delayed" retroactive check are exactly the kind of rule-heavy, easy-to-get-subtly-wrong logic this list exists to flag

**Medium priority:**
- A handful (not all) of complete "golden path" E2E journeys — sign up → join/create → report → admin resolves → satisfaction rating
- Form validation (the Zod schemas from Point 7)

**Explicitly skipped for MVP (named, not silently dropped):**
- Exhaustive UI snapshot testing — low value, high maintenance (a tiny CSS tweak breaks dozens of snapshots for no real bug caught)
- A full cross-browser E2E matrix — Chromium only for MVP
- Load/performance testing — not needed at 1,000–2,000 users, consistent with how everything else has been scoped

**No blanket coverage-percentage target.** Chasing a number like "70% coverage" is a known trap — easy to hit with shallow tests on trivial code while still missing the risky logic above. Naming *what* gets tested, not chasing a metric.

### Database Testing Strategy (confirmed)
**A real database, not a mocked one** — specifically, a **dedicated Neon branch just for tests** (reusing the database-branching feature from Point 8), reset before each run. The conditional-uniqueness NULL trick (Point 6) is exactly the kind of subtle, real-SQL-behavior detail a mocked database would hide a bug in — its correctness depends on genuine Postgres behavior, so it needs genuine Postgres to verify it.

Scope test resets to a verified test-only connection. Isolate simultaneous runs in separate schemas/databases or serialize resets. PR preview branches use synthetic fixtures. Keep production credentials, private media and real user data out of previews.

### CI Wiring (completes the Point 5 placeholder)
**Two-speed strategy, deliberately:**
- **On every push:** the GitHub Actions workflow (Point 5) runs typecheck + lint + Vitest (unit/integration) — fast enough to not slow down iteration.
- **On pull requests specifically:** Playwright E2E tests run against the actual **Vercel preview URL** for that PR, not a separately spun-up local server — slower, so reserved for PRs rather than every push.

---

## 11. Observability

### Audit Logs (already complete — cross-reference, not a new decision)
Fully satisfied by the `AuditLog` table from Point 6 (hide/unhide, member removal, promotions/demotions, poll outcomes). No new design needed here.

### Error Tracking (confirmed)
**Sentry.** Industry standard, generous free tier, official Next.js SDK that plugs directly into the `error.tsx` boundary pattern from Point 8 — when an unexpected error throws and hits that boundary, that's precisely where it also gets reported to Sentry. Unminifies production stack traces (via source maps) back into readable code.

**Scope rule, tied directly to Point 8's error taxonomy:** Sentry captures only **unexpected, thrown** errors — never the expected ones (`ForbiddenError`, `ValidationError`) that return a structured result and display inline. Someone correctly being blocked by the system isn't a bug; sending every one of those to Sentry would bury real problems in noise.

### Structured Logging (confirmed)
**Pino, no separate log-aggregation service.** Vercel already captures everything written to stdout in its own log dashboard — the real question is whether logs are *searchable* once there, not where they go. A free-text `console.log` string isn't; a consistent JSON shape (`{ level, message, context, timestamp }`) is. Pino is the lightweight standard for exactly this — formats and writes to stdout, no persistent process or paid service needed, consistent with leaning on infrastructure already in place.

**Security note (ties to Point 7):** logs must never include sensitive fields (passwords, full PII) in the logged context.

### Metrics — Two Different Things, Deliberately Separated (confirmed)
- **Infrastructure metrics:** use Vercel’s available traffic and performance measurements. Verify the enabled Analytics/Speed Insights features and quotas on the actual account before relying on them.
- **Product metrics** (the Point 1 success metrics — % acknowledged in time, median resolution time, reporter return rate, etc.): answerable **directly via SQL against our own database**, since every needed field already lives there. **No dashboard** — that was explicitly excluded from MVP scope back in Point 1 ("analytics dashboards"), and building one now would quietly reverse that decision. For MVP these are ad-hoc queries run when needed (e.g., before a faculty presentation), not a live UI.

  For reproducible results, record the cohort, observation date, time limit for acknowledgment and denominators. Use first Acknowledged and first Resolved from history, count distinct repeat reporters, measure current admin visits over 30 days, and state which attempts are included in satisfaction. Show sample counts and report an empty sample as “no data.”

**Explicitly ruled out:** a third-party behavior-analytics tool (e.g., PostHog) — same Point-1-scope reasoning, plus it would introduce privacy questions not yet designed for (that's Point 14, not here).

### Health Check (confirmed)
A minimal **`/api/health`** Route Handler running a trivial `SELECT 1` against Neon, returning 200 on success. Vercel already confirms "is my app serving requests"; it doesn't confirm "is the database connection actually working" — the one thing worth a dedicated check. Cheap, genuinely useful for narrowing down "is it the app or the database" when debugging.

**Deferred, not built into MVP:** an external uptime monitor (e.g., a free UptimeRobot tier) pinging this endpoint — reasonable future addition, but this is a personal/academic project without a real 24/7 uptime commitment to justify it now.

---

## 12. Deployment

### Environments (confirmed)
Mapped onto the stack already chosen, not three traditional separate setups built from scratch.

- **Local development:** a dedicated **Neon branch called `dev`** — consistent with leaning on managed infrastructure throughout, rather than installing and managing local Postgres.
- **Staging — not a separate persistent environment.** Vercel's per-PR preview deployments, each paired with its own Neon preview branch (Point 8), already *are* a staging environment: a disposable, production-like place to verify changes before merge. A second, separate persistent "staging" on top of that would be redundant infrastructure — same instinct applied everywhere else in this project (no WebSockets, no microservices).
- **Production:** `main` branch → Vercel production deployment → production Neon branch.

### Domain & DNS (confirmed)
**Use the free Vercel subdomain for the app.** A custom web domain is an optional future upgrade. The separate sender-domain requirement for production auth mail is recorded in Point 4.

### Database Migrations (confirmed)
- **Locally:** `prisma migrate dev` creates and applies new migrations against the `dev` branch, committed to the repo as migration files.
- **On deploy:** `prisma migrate deploy` runs as part of the production build step, applying pending migrations before the new app code goes live. *(Exact current Vercel build-command wiring — verify at implementation time.)*
- **Ties to Point 9:** a schema migration is exactly the kind of high-risk change that benefits from the AI-agent-as-reviewer PR pattern — specifically checking it doesn't destructively alter or drop data.

- **Release order:** validate the exact PR commit against migrated, synthetic preview data. Serialize production migrations, confirm the correct database target, and stop promotion on failure. Verify `/api/health` (200 on a successful DB probe, 503 on failure) and smoke-test login, a scoped issue read and an authorized write after promotion.

### Rollback Strategy (confirmed — honest about what's easy vs. genuinely hard)
- **App code: trivial.** Vercel keeps every previous deployment and supports instant one-click rollback — a platform feature relied on, not built.
- **The database is the real hazard, named plainly rather than glossed over:** if a migration already altered the schema (e.g., dropped a column) and the app code is then rolled back, the old code can be incompatible with the new database shape — a genuine, unsolved-by-default deployment risk.
- **Two mitigations:**
  1. **Prefer backward-compatible migrations as standing project discipline** — add new columns as nullable, deprecate old columns before actually removing them in a later migration, rather than breaking and changing in the same deploy.
  2. For genuine disaster recovery, **Neon's point-in-time recovery** (already the backup strategy confirmed in Point 7) is the real safety net — cross-referenced, not re-decided here.

Appropriately scoped for a pre-launch academic/portfolio project rather than a live business with paying users — not enterprise-grade, but the backward-compatible-migration habit is cheap to follow and worth adopting regardless.

---

## 13. Operations

### Backups, Monitoring & Disaster Recovery (already substantially decided — cross-reference, not new)
- **Backups:** Neon's point-in-time recovery (Point 7, reconfirmed in Point 12's rollback strategy).
- **Monitoring:** Sentry for errors + the `/api/health` endpoint (Point 11).
- **Disaster recovery:** the backward-compatible-migrations discipline + Neon's point-in-time recovery as the real safety net (Point 12). No new mechanism needed — these three pieces together already constitute the disaster-recovery story.

Verify the actual Neon recovery window. Rehearse restoration to an isolated branch and check relational counts and media references before switching traffic. Check Cloudinary recovery separately because restoring Postgres does not restore media bytes.

### Dependency Updates (confirmed — new ground)
**Dependabot** (free, native to GitHub, zero separate setup) configured for two things:
- **Security vulnerability alerts** — flagged and auto-PR'd as soon as a known vulnerability is published in a dependency this project uses.
- **Routine version updates** — batched weekly rather than opened per-package per-day, to avoid a constant trickle of low-value PRs demanding attention.

Every Dependabot PR **goes through the exact same CI + AI-agent-review pipeline as any other PR** (Point 9) — dependency updates are not treated as a lesser-scrutiny special case, since a bad update is just as capable of breaking the app as a bad hand-written change.

### Maintenance Ownership (confirmed)
Solo project — the person is the sole owner and maintainer, with an AI agent as an ongoing collaborator for review, debugging, and extending this plan. Worth stating plainly rather than leaving implicit, since "who owns this" is a genuine Point 13 question even when the honest answer is one line.

## Build sequence and handoff

Use each stage’s acceptance checks as the exit criteria for its feature PRs. Keep the evidence with the implementation. The repository’s BTech report template supplies an academic reporting format. Its sample chapters do not define app behavior.

| Stage and prerequisites | Implement | Verify before moving on |
|---|---|---|
| 1. Set up the project (Points 4, 5, 8, 9, 12) | Pin the Node, package manager, Next.js, Prisma and auth versions under evaluation. Scaffold App Router with strict TypeScript, styling and linting. Create an isolated Neon dev branch, environment validation, an initial migration, synthetic seed and a CI build. Validate the Better Auth and Prisma version pairing, then run the sender and media feasibility checks early. | From a clean checkout, install with the lockfile, populate local configuration, generate Prisma Client, apply migrations, seed, run the dev server and open the health endpoint. Demonstrate a clean build. Record each provider check as passed or blocked with its dependency. |
| 2. Identity and community access (after setup) | Generate and migrate the Better Auth schema. Build verified registration, login, logout, reset, Google callback and profile with database sessions. Configure local, stable test and production origins. Build the community-scoped service checks, creation, discovery, preview, invite and approval flows. | Use two communities, a user who is an admin in only one, and an outsider. Run the Point 4 sign-in, account-linking, reset, session-revocation and membership checks. Verify revoked invite, duplicate pending request, cancel/re-request, rejection notification and atomic approval. Test the service directly as well as through the UI. |
| 3. Community governance (after membership) | Implement roster, handoff, poll snapshots, voting, archive, audit and member notifications. Resolve the repeat-poll cooldown and archive access policy. | Verify proposer and voter eligibility, one ballot per member, immutable quorum and late-vote rejection. With six eligible members, one Yes fails, two Yes and one No pass, and a tie fails. Check that an already-cast ballot survives member removal and that retries record one outcome. |
| 4. Reporting and participation (after scoped access) | Build required Compose fields, upload verification, optional pin, draft-preserving suggestions, issue/edit/update flows, feeds, unread badges, comments, upvotes and severity. Complete the title and fractional-median decisions before final card acceptance. | At mobile and desktop widths, post with required inputs, and with the maximum permitted media. Reject excess count, size or duration. Fail an upload and recover the draft. A repeated submit produces one issue with one initial rating. Check a stale edit, member removal, contribution persistence and a tied median. |
| 5. Resolution, feedback and delay (after issues, history and notifications) | Implement the allowed transitions, attempt/proof creation, clocks, retryable daily work and historical delay badge. Complete the satisfaction-edit and re-entry decisions for their controls. | At three responses no reopen occurs. With five responses, two flags meet 40% exactly. Four ratings averaging 2 trigger the other rule. Test both triggers together, flags without ratings, at/before deadline and a stale attempt. Race feedback against cron. Check a single notification per eligible recipient, a fresh attempt on the next resolution and historical delay after a revised estimate. |
| 6. Moderation and duplicates (after scoped reads and interactions) | Implement report, hide/dismiss, unhide, admin audit, duplicate review and transactional merge. Apply visibility to reads and counts. | Verify hide/unhide and restricted audit access. Merge an Open source into an eligible target. Check vote deduplication, target severity precedence, comment provenance, both reporters and old-link access. Reject ineligible statuses and cross-community targets. Retry the merge and check that contributions are counted once. |
| 7. Release and operate (after feature checks) | Apply preview migrations, run the Point 10 tests against the PR deployment, rehearse compatible rollback and database recovery, then promote the reviewed commit using Point 12. Confirm actual quotas/backups, job authentication and error reporting. | Complete signup → join → report → acknowledge → resolve → rate in Chromium. Verify keyboard-only forms, focus restoration, accessible labels and 375/768 px layouts. Test health 503 during a DB outage, a missed/overlapping daily job and protected media after access removal. Run the product metric queries on known seed data. Verify Sentry/logs contain no passwords, tokens, private content or precise GPS. |

### Point 15. Documentation

Provide a fresh-clone README with the pinned tool versions, environment variable names, exact install, migrate, seed, dev, build and test commands, plus preview and production setup. Include the expected health response and how to distinguish a missing variable, failed migration and provider outage. Document the daily job, how to rerun it safely, the rollback/restore procedure, and which decisions remain open. Use two synthetic accounts for a short member/admin demo, including an issue that reopens and a poll that fails. Verify the README by following it in a clean checkout before the course presentation.
