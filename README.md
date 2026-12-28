# 📚 LSH Atlas

_The repository is still called LSH-Knowledge-Base, and the site keeps its address (`lsh-knowledge-base.legalsupporthelp.workers.dev`)._

LSH Community Library: official SOPs, training videos, guides and know-how from the whole community, on its own site. It replaces the old Knowledge Base page in the LSH Training Portal (`/kb.html`) and takes over its code, posts, replies, votes and views.

## What it does

- **A library, not a feed.** Entries sit in **collections**, one per program or role: Foundational Training, Reception, Intake, Lien Negotiation, Case Management, EA / PA and so on. Inside a collection, entries are grouped by **section** (for example "Day 17 · Lien Negotiator Training"), with a table of contents. Admins add, rename, reorder and archive collections.
- **Real uploads.** Tenured VAs, reviewers and admins can upload PDFs, images, audio, plain-text files and **training videos**, up to 5 GB each. Word, Excel and PowerPoint files are refused: the library shows every file in the page and hands nothing out as a download, so their content goes in as a page.
  - Files go to Cloudflare R2 in 10 MB parts, three at a time, and each part is retried if it fails.
  - Videos play in the page and can seek, and PDFs open inline. Nothing is served as a download (`?download=1` is ignored).
- **Writing that looks the way you want.** The editor has a formatting toolbar: **bold**, *italic*, underline, colored text, links and photos placed right in the text (the 🖼️ Photo button uploads the image and drops it where the cursor is). The same markup can be typed by hand (`**bold**`, `*italic*`, `++underline++`, `{color:#D33}…{/color}`, `[text](https://…)`), and the Preview tab shows the page as readers will see it. Everything stays safe Markdown (`js/md.js`): the text is HTML-escaped first, so nothing a VA types can run as code.
- **Pasting keeps its formatting.** Paste a table, or bold, italic or underlined text, from Word, Google Docs or a spreadsheet straight into the Write box, and it turns into this library's own markdown instead of flattening to plain text: a pasted table becomes `| pipe | table |` rows, bold stays `**bold**` (Google Docs writes bold as a styled span, not a `<b>` tag, and that's read too), and a spreadsheet's plain tab-separated paste becomes a table the same way. A plain paste with no formatting to carry over pastes as plain text, same as before (`js/paste-format.js`; unit-tested in `tests/paste-format.cjs`).
- **Autoformat existing articles (Admin → Library maintenance).** Runs the same kind of cleanup on entries already in the library: a plain-text table lined up with tabs, a bare `|`, or two or more spaces becomes a real table, and a short "Label:" at the start of a line (`Note:`, `Duration:`, `Date:` and the like — the style already used by hand in most of the library's own pages) is bolded. Only an entry whose body actually changes gets a new version (`autoformatBody` in `src/util.js`, the `autoformat-body` admin action, 12 entries per call, repeated until none remain — the same pattern as the `tidy-titles` admin action; unit-tested in `tests/autoformat-body.cjs`). An entry that's already formatted, or whose author typed the markup by hand, is left exactly as it is.
- **Nothing is lost.**
  - Every save adds a version. Nothing is overwritten.
  - The history shows every version and compares any version with the current one. The comparison is word for word: only the words that were removed are struck out and only the words that were added are highlighted — whole sentences are never crossed out over a one-word change — and long unchanged stretches fold away so the exact edit stands out.
  - Admins can restore any earlier version at once; a reviewer's restore waits for approval like any other edit.
  - Removing an entry archives it. Only an admin can delete permanently, by typing DELETE.
  - Admin → **Download a backup** exports every entry and version as JSON.
- **Search that scales.** Search runs on the server (SQLite FTS5 in D1). It covers titles, summaries, content, tags, sections and the **text inside uploaded PDFs and plain-text files**, which the browser extracts at upload. Results are ranked, highlighted and paged.
- **Community review.**
  - **Only tenured VAs, reviewers and admins can edit.** Info Access readers can read and search, and nothing else (no entries, edits, Glossary changes or notes).
  - **Every edit waits for approval.** A new entry, an edit (to anyone's entry, your own included), a restore of an earlier version, a Glossary term and an "update current info" note are all held until approved. The current version stays up until then.
  - **Only an admin's own edits go live at once.** A reviewer's edits wait too, and nobody can approve their own change: another reviewer or an admin does (the server refuses it; admins are the final authority).
  - An approval never changes Official, and an edit written against an older version is refused (409) once the page has changed, so it can't overwrite a newer edit or bring back a removed file; the author redoes it. A reviewer's own notes wait too, nobody approves their own note, only admins bring an archived entry back, and a file's search text can't be changed once it is on a page. The old team-code sign-in (`KB_CODE_LOGIN=on`) is Info Access only. A Glossary term an admin removed stays removed when the Glossary is imported again.
  - A reviewer who wants to fix someone else's new entry that isn't live yet approves it or sends it back with a note; only its author or an admin edits it.
  - Admins can make trusted VAs **reviewers**, so admins aren't the bottleneck.
  - Only admins mark entries **Official**, change settings or delete permanently.
- Helpful votes, view counts, featured entries, "experience from the team" replies, a contributors directory and a "My contributions" page.

## Who can get in

- **Everyone signs in once, on the LSH Training Portal** and opens LSH Atlas from there. The Portal sends them here with a short-lived signed ticket (`?ticket=…`); this Worker hands it back to the Portal's `/api/verify-ticket` to check (so it needs no shared secret) and starts a 12-hour session with their name and batch from their Portal account. There is no second sign-in. `PORTAL_URL` (default `https://cm-training-activity.pages.dev`) points at the Portal.
- **Collaborators without a Portal account register on LSH Atlas itself** (sign-in page → Trainee Portal tab → Collaborators → Register: name, organisation, email, password). The account waits until an admin approves it under **Admin → Collaborators**; then they sign in here with their email and password, read everything and add or suggest articles (reviewed as everyone's are). Admins can reject, suspend, restore, or make one a reviewer. Accounts live in `kb_members` (passwords PBKDF2, as the Portal stores them); every request re-checks that the account is still approved.
- **Admins always type the admin password here**: the same one as on every LSH platform (`MASTER_ADMIN_PASSWORD`, which the Portal holds, so the Worker asks the Portal's `/api/login` to check it). There is no username box: it signs in as the Master Account. No ticket signs an admin in; the Portal opens this site on the **Admin Portal** tab (`?admin=1`).
- The old **team access code** sign-in is off. It works only if the variable `KB_CODE_LOGIN` is set to `on` (the end-to-end tests do that).
- The portal's site lock (Master Control) closes this site too.
- **A link opened before signing in is not lost.** If someone opens a link to a page (`#/e/…`, `#/doc/…`, `#/topic/…`, `#/go/…`) while signed out, the site remembers it (`kb-return` in the browser, for 30 minutes); the sign-in page says so, and once they are signed in (through the Portal, which always lands on the library's start) that page opens instead of the start, once.

## 🧭 Blueprint (how LSH Atlas works, for VAs and for admins)

**🧭 Blueprint** is a full-screen slide deck at `#/blueprint`, opened from the LSH Training Portal's Blueprint menu (`/api/launch?tool=kb&to=blueprint`). The library itself has no Blueprint button (`tests/blueprint.cjs` checks that).
- **VA blueprint** (shown as the Trainee blueprint; a cover and 8 slides), for everyone signed in: what LSH Atlas is, signing in, finding what you need, videos and files, adding to the library, editing and suggesting, replies, votes and your contributions, and reviewers.
- **Admin blueprint** (shown as the Trainer blueprint; admins only; a cover and 8 slides): signing in as an admin, the team access code, the review queue, reviewers, Official and Featured, history, restore, archive and delete, collections and sections, and import and backup.
- Admins get both as tabs; VAs and reviewers only the VA deck.
- **Moving around:** ◀ ▶, the ← → keys or the contents strip. Esc closes it.
- **Numbering:** the cover is ★ Cover (the counter says "Cover · 8 slides"); the slides are 1 to 8 everywhere: the contents strip, the counter ("8 / 8" on the last), the slide's heading and footer, and the PDF's page footers.
- **⬇ Download PDF:** the deck that's showing, as a landscape PDF with one page per slide, made from the deployed site each time and stamped with the deploy (the page's ETag) and the date.
- **Files:** the slides are in `public/js/blueprint-content.js`. `public/js/lsh-blueprint.js` (the page and the PDFs) is the same file on every LSH platform: change it in one, copy it to all. Test: `tests/blueprint.cjs`.

## Files

| Path | What it is |
|---|---|
| `src/index.js` | The Worker: routing, sign-in, entries, versions, review, replies, admin, import, backup |
| `src/files.js` | Uploads (R2 multipart) and file streaming with Range support |
| `src/bundled.js` | Bundled pages keep themselves in the library: `syncBundled` (the schedule), `resolveRef` (a link to a page not yet added adds it), `planChange` (the safety rules) and `fixLinks` (the link rules) |
| `public/seed/links.json` | The link rules: links that moved (old → new address), links that no longer work, and links checked and found working |
| `src/db.js` | Tables, collections, making a version live, the search index |
| `src/util.js` | Tokens, passwords and cookies, in the same formats as the portal; `autoformatBody` for the **Autoformat existing articles** admin action |
| `public/` | The site: `index.html`, `css/app.css`, `js/app.js` (all pages), `js/upload.js`, `js/md.js` (safe Markdown), `js/paste-format.js` (turns a pasted table or bold/italic/underlined text into that Markdown), `js/blueprint-content.js` and `js/lsh-blueprint.js` (the 🧭 Blueprint) |
| `tests/` | End-to-end tests and local seed data |
| `wrangler.jsonc` | Worker config and bindings |
| `.github/workflows/checks.yml` | The checks GitHub runs on every pull request and push |

## The front page (Featured and Library)

LSH Atlas opens on **Featured** (`#/featured`); **Library** (`#/`) is the same page with no filter on, plus Recently added and Most helpful. Both are `hub()` in `public/js/app.js`. Every number on it is the entry's own data:

- **Editor's Pick** is the newest starred entry (★ Feature Article, the `featured` flag), the first of `/api/library`'s `featured` list. Its *Key Takeaway* is the summary, or the first real paragraph of the body when there is no summary.
- **⏱ N min** is the live body's word count (from the search index) at 200 words a minute, worked out by the Worker (`readMin`); it isn't shown when the body is empty. **📎** is the files attached to the live version, **👁** the reads counted on the article, **✓ Official** the official flag. The files are shown in the page, never downloaded, so the spotlight says "Attached Files".
- The **filter chips** read the shelf (collection), section, title, tags, type and summary. Shelves are named by program, not practice area, so: **✨ Must-Read** = starred; **⚖️ Personal Injury** = Case Management, Intake, Insurance, Provider, Medsum & Demands or Lien shelves, or words like "personal injury", "injury", "accident", "PI"; **🌐 Cross-Practice** = Practice Areas, Litigation, Calendar, Reception, EA / PA, Foundational or General shelves (or a practice-area name such as family law or mass tort), unless it names personal injury; **⚡ Beyond-Legal Ops** = Tools & Systems or Productivity & Soft Skills shelves, or words like tools, software, systems, automation, productivity; **📎 Has Templates** = has files attached, or says "template".
- The **Quick-Start Collections** are reading paths over the same fields: **🚀 Day-1 Essentials** (Foundational, or "Day 1", onboarding, overview, essentials, introduction, getting started); **📞 Intake & Call Scripts** (Intake or Reception, or intake, call, script, phone); **📑 Demand & Liens** (Medsum & Demands or Lien, or demand, lien, subrogation, reduction); **🤖 Automation & Ops** (Tools & Systems, or automation, Zapier, workflow, tools, software, systems, operations). A path with nothing in it shows *Coming soon* and can't be opened.
- The chip, path and category stay in the address (`?lens=`, `?path=`, `?cat=`), so Back from an article returns to the same view.

## Comments · update current info

Every page ends with a **Comments · update current info** section. Tenured team members, reviewers and admins can send a note that something is out of date and what it should say now (`kind` = `update`), or add a plain comment; Info Access readers see the notes but cannot send any (a note is a suggested edit, so it follows the same rule). A note waits for a reviewer (it appears in the review queue with an *Update to current info* badge) unless a reviewer or admin wrote it. Once approved it shows on the page; a reviewer updates the page and presses **Mark page updated**, which adds a *✓ Page updated* badge. The `kind` column is added to `kb_comments` automatically.

## Pages that came from Tettra

Nothing marks them: a page that came from the firm's Tettra reads like any other, with no tag and no badge. Where it came from is not the reader's concern. The text does not mention Tettra either — links to other Tettra pages go to their LSH Atlas pages, and the five file attachments (four PDFs and a training video) are copied into the library and linked as `/att/<id>`, so no link points at Tettra's storage. The `copy-images` admin action copies the images and the attachments.

Re-running step 1 updates pages imported earlier, and archives any page that is no longer in `public/seed/tettra.json` — that is how the company-policy and software-tutorial pages (Tools & Applications, Automation, Marketing, Accounting, Document Generation, Company Information, VA and Client Management) left the library: the converter excludes those categories, so the import archives what it no longer carries. Archived pages keep every version and an admin can bring one back.

## Glossary (top bar → Glossary)

A dictionary kept apart from the entries: `lib_terms` (term, meaning, example, category). The page has a search box (it matches the term or any word of its meaning), A to Z letter links, category chips and one card per term; a library search also shows matching terms above the entries. It starts with about 970 terms: 62 from the two Tettra pages (7 legal terms from "LSH Legal Jargon", 55 medical abbreviations from "Medical Terminologies and Abbreviations") and 330 general US legal-industry terms, with the most in personal injury (claims, evidence, injuries, treatment, damages, accident types) written from general knowledge (`scripts/glossary_extra.py`: Legal, Litigation, Personal Injury, Insurance & Liens and Medical-Legal; plain-English meanings, and rules differ by state, so a reviewer should check them). `scripts/glossary_us.py` adds about 580 more across the whole of US law (civil procedure, evidence, contracts, torts, criminal, property, family, estates and trusts, business, employment, immigration, insurance and Latin phrases). The Glossary loads these itself the first time it is opened empty. Add more by editing those files and running `scripts/tettra_convert.py`, or on the page itself. They load themselves the first time the Glossary opens with no terms (`importGlossary`); `POST /api/admin {"action": "import-glossary"}` loads them again. Changes follow the same rule as entries. Tenured VAs and reviewers use **Suggest a term**, **Suggest an edit** and **Suggest removal** (a removal needs a reason); each is held in `lib_term_changes` and appears under **Review → Glossary changes**, where an admin or another reviewer (never the person who made it) approves or sends it back with a note. Admins add, edit and delete directly. A term someone has edited is not overwritten by a later import (`edited` = 1). Everyone signed in can read it; Info Access readers cannot suggest changes.

## Bundled pages keep themselves in the library

Every page in the bundles (`public/seed/docs.json`, `training.json` and `tettra.json`) is added to the library by the Worker itself; no one has to press an import button. Two things do it:
- **A link adds its page.** `#/doc/<file>`, `#/topic/<lesson>-T<topic>` and `#/go/<Tettra id>` ask `/api/resolve`; a bundled page that is not in the library yet is added there and then and the link opens it.
- **The schedule fills in the rest.** Every 10 minutes (the `*/10` cron in `wrangler.jsonc`) `syncBundled` adds up to 25 missing pages and brings unedited ones up to date with their bundle. It remembers a fingerprint of the bundles (`kb_settings` `bundled`), so once everything is in step a run does nothing; each run is logged in `kb_settings` `bundled_run`. Admins can still run it at once through the API (`POST /api/admin {"action": "import-bundled"}`, `import-training` or `import-tettra`); the Admin screen has no import buttons any more.

The safety rules (`planChange`):
- text someone edited in the library is never overwritten (only a page whose live text is still the one an import wrote is updated);
- a title someone changed (for example put in sentence case) is kept, and so is any other field changed by hand;
- nothing is archived or brought back from the archive, and a page waiting for review is left alone;
- a page an admin deleted is remembered (`lib_ref_gone`) and never added back; its links say it was removed;
- a handout imported earlier as a PDF attachment becomes the text page its bundle now holds;
- a course handout that the hourly course sync keeps in step is left to that sync.

**The link rules** (`public/seed/links.json`, applied by `fixLinks` to every bundled page as it is added or updated, and to unedited imported pages no longer in a bundle): a link that moved gets its new address; a link that no longer works keeps its words, loses the link and says *(link no longer works)*; a link marked dead that was checked and works loses the mark; a link to a Tettra page (which needs a Tettra login) goes to that page in the library (`/#/go/<id>`) or, if it is not in the library, says *(an old page that is not in the library)*. To fix a link, add it to `links.json`; the next run applies it. Test: `node tests/bundled-sync.cjs`.

## Bundled documents

`public/seed/docs.json` holds the Demand Phase and Case Management handouts as Markdown (headings, lists, tables), made from the PDFs with `scripts/pdf_to_md.py`. Each one is published as a page of the library (by the schedule above), not as a PDF in a viewer, and the search is refreshed. A handout imported earlier as a PDF attachment is rewritten as a page (`legacy_ref` = `seed:<file name>`). The Worker answers 404 for `/seed/*` and handles every request first (`run_worker_first`), so the bundled data is only reachable through the library.

**Case Management Training handouts.** The 15 handouts of the Case Management Training course (John Doe v. Robert Smith) are in the **Case Management** collection, one section per training day: `CM Training · Day 1 · Intake, Claims & Property Damage`, `Day 2 · Claim Set Up & Treatment`, `Day 3 · Pre-Demand Audit, the Demand & Settlement Negotiation`, `Day 4 · Reductions, Lien Negotiation & ADR` and `Day 5 · Litigation & Dropped Cases`. The course has no Handouts page of its own any more: its **📚 LSH Atlas** link opens this collection through the Portal (`/api/launch?tool=kb&to=cmkb`). Trainers add more with **+ Add to Case Management** and type the day's section name; an admin's entry goes live at once, anyone else's waits for review as usual. Seven of them (the treatment-phase gaps, MedPay & first-party coordination, pre-demand & reduction review, advanced UM demand, settlement release clauses, the safe release form and the mediation binder checklist) were converted from the course's files with `pdf_to_md.py` and `docx_to_md.py`; four that were in Medsum & Demands moved here with the rest, and the bundled-page import (`import-bundled`) moves them (each move is a new version).

## Word documents (scripts/docx_to_md.py)

**Course handouts kept in step with the course.** A handout that a course repository writes as an HTML page (the source of its PDF) is listed in `COURSE_HANDOUTS` in `src/sync.js` with its GitHub address. Every hour (the cron in `wrangler.jsonc`) the Worker fetches it, turns it into the library's Markdown (`handoutToMd`: headings, paragraphs, nested lists, bold and italic, tables) and, if the text changed, publishes it as a new version of its page ("Updated from the course handout", by LSH Case Management Training), so a correction in the course reaches LSH Atlas by itself. A page someone edited by hand is left alone: it is only updated while its live version is one LSH Atlas's own tools wrote (the import, the sync, sentence case or autoformat), and the run's log says which pages it skipped. Admins can run it at once with `POST /api/admin {"action": "sync-course-handouts"}`. `node scripts/sync_course_handouts.mjs` (or `--repo <course checkout>`) writes the same text into `public/seed/docs.json`, so the bundled-page import never brings an older copy back. The first is the Case Management course's **Operational Conflict Resolution: Intake, Planning & Treatment** (`build/case-flow/documents/handouts/` in Case-Management-Training).

A Word file becomes a page with `python3 scripts/docx_to_md.py file.docx` (headings, bold and italic, links, nested bullet and numbered lists, tables; needs `pip install python-docx`). The Markdown goes into `public/seed/docs.json` like any other document. The three Demand training files (Demand Framework, the Demand Upskill Training Guide SOP and the Demand Training job description and SOPs) were added this way, in the Medsum & Demands collection. The page text supports nested lists (two spaces per level).

## Procedures from Word files (scripts/add_docx.py)

`python3 scripts/add_docx.py file.docx --title … --collection … --type SOP --tags … --key short-name` adds a Word document as a page of `public/seed/docs.json` (converted by `docx_to_md.py`, checked for lost words, summary from the first paragraph). `FIXES` in that script are applied to every page: they take the name of the firm the procedures came from, its web and e-mail domain, and a saved card's last digits out, so the library names no firm (an e-mail reads `litigation@[firm domain]`). The 22 procedure documents added so far are the six numbered litigation procedures (initiation, service of pleadings, pending response, discovery, scheduling depositions, mediation and CME, proposal for settlement), setting motions for hearings, e-filing, motion to withdraw, serving through the Secretary of State, Sunbiz company search, clearing the calendars, IME client notices, medical records and bills, file review for demands and reductions, SR and CS to clients, unresponsive clients, new files, first-stage intake, the litigation paralegal role description, health subrogation set-up and the PI litigation phases. Usernames and passwords found in a source are never copied in.

## Scanned procedures (scripts/lessons/pi-training/)

Two PDFs with no text layer were transcribed by hand from their page images: a 36-page personal injury new-hire training (new-hire checklist, calls, case phases, tasks and notes, roles, naming documents and folders, welcome call, documenting in the case system, 2-week calls and balance verification, treatment case review, pre-demand requirements, invoices, withdrawal and termination) and a 4-page client onboarding packet (contract for legal services, HIPAA authorization, power of attorney). They are 14 Markdown files, added to `docs.json` with `scripts/add_lesson.py --section …`: 13 pages in Case Management under the section "Personal Injury Team Procedures", and the sample packet in Intake under "Onboarding". The firm's name, address, phone and staff names are left out (the packet shows `[Firm Name]`), and no credentials are copied. `docs.json` entries can carry a `section`, which the bundled-page import applies. A reviewer should read the transcriptions against the originals.

## Written lessons (scripts/add_lesson.py)

A lesson written for LSH Atlas, not taken from a PDF or Tettra, lives as Markdown in `scripts/lessons/` and is added to `public/seed/docs.json` with `python3 scripts/add_lesson.py scripts/lessons/<file>.md --title … --summary … --collection … --tags …`; the schedule publishes it (and updates it if the text changes, unless someone edited it in the library). The first is **Insurance Coverage in Personal Injury Claims: What Applies, Who Pays and How to Find It** (about 3,000 words, in Insurance Communication): the coverages in an injury claim, 1P and 3P claims, who pays first with a worked example, the coverage hunt, reading a declarations page, common coverage problems and a quick-reference table. It is written from general knowledge of US insurance practice, so a reviewer should check state-specific points.

The second is **How to calculate non-economic damages** (about 3,000 words, in Medsum & Demands): what pain and suffering and the other non-economic losses are, why there is no formula, the support team's role (gather and organize, never quote a value), how a value is built step by step, the multiplier, per diem, evaluation-software and comparable-verdict methods with worked examples, what raises or lowers the value, limits that vary by state (comparative fault, no-fault thresholds, caps), an evidence checklist, the damages section of the demand and common mistakes. Also written from general knowledge, so an attorney should check it.

A third page is a transcription of an image-only infographic, **What happens after a car accident in Florida? The property damage claim process** (in Insurance Communication): the six steps (intake, liability, insurance and coverage, vehicle damage, repair or total loss, documentation and follow-up), what is gathered at each and the skill used.

A fourth is **Opening a 3P claim: what you can and can't share with the insurer** (in Insurance Communication), the Foundational Training's Day 10 rule for opening a claim or checking for one with the third party's insurer, expanded: share the client's first and last name, the license plate, city and state and the firm's phone number; never the date of birth, email address, Social Security number or VIN; why, what to have ready, how to word the call and decline, what to note afterwards, and how a 1P call differs.

A fifth is **Common Insurance Providers** (in Insurance Communication), from the Foundational Training's Day 7 Intake Specialist Training: the eight auto insurers trainees hear most on intake calls (UAIG, State Farm, Progressive, Allstate, Liberty Mutual, GEICO, Travelers, USAA), who each is, the company and brand names on their cards and letters, their general claims lines, where to find the right carrier (ID card, declarations page, police report, adjuster's letter), what to collect about insurance on an intake call, and non-standard, rideshare and commercial policies. The Training Portal's Day 7 Insurance Providers slide links to it as `#/doc/lesson-common-insurance-providers`. The claims numbers were checked against the carriers' own sites in October 2026; a reviewer should re-check them now and then.

**Linking to a page from outside** (the Training Portal and other platforms):
- `#/doc/<file>` opens a bundled document by its file name in `docs.json` (a written lesson's is `lesson-<name>`), e.g. `#/doc/lesson-3p-claims-what-to-share`;
- `#/topic/<lesson>-T<topic>` opens a training topic, e.g. `#/topic/L6-T5`;
- `#/go/<Tettra id>` opens a page that came from Tettra;
- `#/e/<id>` opens any entry by its id (use it for pages written in the library itself).

The first three work before the page has an id: the link adds it (`/api/resolve?ref=seed:<file>`, `train:<lesson>-T<topic>` or `tettra:<id>`). A link to a page that was archived, is waiting for review or was deleted says so.

## Titles in sentence case

An ALL-CAPS title or heading is shown in sentence case ("WRITE A WINNING DEMAND LETTER" becomes "Write a winning demand letter"; mixed-case titles are not touched). `scripts/sentence_case.py` does it for the bundled files (`python3 scripts/sentence_case.py` rewrites `public/seed/*.json`, and the converters `tettra_convert.py`, `add_docx.py` and `add_lesson.py` apply it themselves). The Worker applies the same rules to a title when an entry is saved (`fixTitle` in `src/util.js`), and the `tidy-titles` admin action (`POST /api/admin {"action": "tidy-titles"}`) fixes entries already in the library (each fix is a new version, so the history keeps the old title). Acronyms (SOP, PIP, ADR, ERISA and so on) and a few proper nouns (Medicare, Medicaid, United States) keep their capitals; the lists are in both files. Long bold sentences in capitals inside a contract are left alone, because they are emphasis.

## Training topics

`public/seed/training.json` has one page for each topic of the Foundational Training lessons 1 to 8 (68 pages: 6, 11, 9, 6, 9, 11, 9 and 7 per lesson), made by `node scripts/training_topics.mjs <Foundational-Training repo>`. A topic is the part of a lesson between its slide-list dividers (`FT_TOPICS` in that repo's `js/ft-updates.js`); its page is the text of those slides under the slides' own headings. Each page is in the **Foundational Training** collection, in a section named for its lesson, tagged `training` and `lesson N`. The schedule adds them and updates one whose lesson's text changed (unless it was edited in the library) (`legacy_ref` = `train:<lesson>-T<topic>`). Trainer-only material (the Training Guide, facilitator's notes, answer sheets) is not used.

## Tettra import

`public/seed/tettra.json` holds the 46 pages of LSH's Tettra export that are about the law practice itself (made by `python3 scripts/tettra_convert.py <export.json>`: the HTML becomes the library's Markdown, owner e-mails are dropped). The schedule adds them (`POST /api/admin {"action": "import-tettra"}` does it at once and also archives pages left out below, 12 per call): each Tettra category becomes a collection, each subcategory a section, and the page's owner, created and updated dates are kept (`legacy_ref` = `tettra:<id>`). `copy-images` copies the 629 images into R2 (`kb/img/<hash>`, 15 per call) so they stay if Tettra is closed; until then an image is copied the first time someone opens it. Images are served at `/img/<hash>` to signed-in readers only. When the last page is in, the starter collections that have nothing in them (Reception, Intake and so on) are archived, so only collections with knowledge in them are listed; Admin can bring one back. `reindex` rebuilds the search for every published entry (it also runs by itself after steps 1 and the handouts); a collection's name is searchable, so "VA Management" finds that category's pages. Running step 1 again also brings pages imported earlier up to date with the file. **Left out as company policies:** the three sections "I. Company Information", "II. Client Management" and "II. VA Management" (13 pages); step 1 archives any of them imported earlier (hidden, every version kept; an admin can restore one). **Brought up to date:** links to other Tettra pages go to their LSH Atlas pages, "Tettra article" reads "LSH Atlas article", the Tettra login that was in the Task Assessment Manual is removed, links that no longer work (`scripts/dead_links.json`) say "(link no longer works)", and the 19 pages whose dates stop at 2023 or earlier carry a "Needs review" note and the `needs-review` tag. **LSH Atlas is limited to the law practice itself** (intake, claims and case work, bills and records, demands, medical summaries and liens, litigation, practice areas). Also left out: software tutorials ("III. Tools & Applications": Clio, Filevine, Lawmatics, LawPay, Airtable, PracticePanther, Monday.com, Nitro Pro), "III. Service: Document Generation" (Filevine and Lawmatics), "III. Service: Automation" (Zapier), "III. Service: Marketing" (video editors), "III Service: Accounting/Bookkeeping" (QuickBooks), and three general VA-skills pages ("Email Management", "Ways to Manage Your Email Inbox", "Upskill on your FREE TIME"). They are in `EXCLUDE_CATEGORIES` and `EXCLUDE_TITLES` in `scripts/tettra_convert.py`; take a name out of those lists and run the converter to bring it back. Also left out as company-internal: "LSH Marketing Products", "LSH Task Assessment Manual (TAM)" and Tettra's 10 starter templates (step 1 archives any of them imported earlier). The two dictionary pages, "LSH Legal Jargon" and "Medical Terminologies and Abbreviations", are the Glossary instead of entries. Also left out: one page deleted in Tettra, the empty "asd" test page, and "How to Install Nitro Pro" (instructions for a cracked copy).

## Storage

| Binding | What | Shared with |
|---|---|---|
| `TRAINING_DB` (D1 `lsh-training-activities-db`) | `lib_*` tables (collections, entries, versions, files, reviewers, search) plus the old `kb_*` tables for the code, replies, votes and views | LSH Training Portal |
| `DB` (D1 `lshcasemanagementtraining-trainingcrmlogins`) | Read-only: admin sign-in (`users`) and the site lock (`site_state`) | LSH Training Portal |
| `FILES` (R2 `lshtraining`) | Uploaded files, under `kb/files/<year>/<month>/<id>/<name>` | EA/PA portal (its `DOCUMENTS` bucket) |

The tables are created automatically on the first request.

## Deploy

1. Deploy the Worker from this repository. Either:
   - connect the repo in **Cloudflare → Workers & Pages → Create → Import a repository**, or
   - run `npm install` then `npx wrangler deploy`.

   Use the Cloudflare account that holds the portal's D1 databases and the `lshtraining` R2 bucket. The Worker is `lsh-knowledge-base`, at `https://lsh-knowledge-base.legalsupporthelp.workers.dev/` unless you add a custom domain.
2. Add the secret `SESSION_SECRET`: a long random string, set in **Settings → Variables and Secrets** or with `npx wrangler secret put SESSION_SECRET`.
3. Open the site and sign in on the **Admin** tab with your portal login. Then:
   - copy the old Knowledge Base's posts, replies, votes and views with `POST /api/admin {"action": "import-legacy"}`, repeated until nothing remains (the Admin screen no longer has an Import posts button);
   - in **Admin → Who can add to the library**, name the tenured VAs and reviewers.
4. The portal's 📚 LSH Atlas links open this site through `/api/launch?tool=kb`, which signs trainees in.

**Limits.**
- Each upload part is 10 MB, which is under the Workers request limit, so file size isn't limited by the plan. This site caps files at 5 GB.
- R2 has no download (egress) fees. Storage above R2's free 10 GB is billed per GB-month.

## Develop and test

```
npm install
npm run seed:local                          # a test admin (trainer1 / admin-pass) and three old-style posts
echo "SESSION_SECRET=dev-secret" > .dev.vars
npx wrangler dev --var KB_CODE_LOGIN:on --var PORTAL_URL:http://127.0.0.1:8789   # http://127.0.0.1:8787; the end-to-end test runs a mock Portal on 8789
pip install playwright && npm pack pdfjs-dist@3.11.174 && mkdir -p tests/.cache/pdfjs && tar xzf pdfjs-dist-3.11.174.tgz -C tests/.cache/pdfjs
npm test                                    # end-to-end checks; start from fresh local data (rm -rf .wrangler/state, seed again)
npm run test:blueprint                      # the 🧭 Blueprint; needs Node Playwright and jsPDF (npm install --no-save playwright jspdf@4.2.1, npx playwright install chromium)
npm run test:paste-format                   # paste autoformatting; pure logic, no server or browser needed
npm run test:autoformat-body                # autoformatting existing articles; pure logic, no server or browser needed
npm run test:bundled-sync                   # bundled pages and the link rules; pure logic, no server or browser needed
```

The tests cover:
- sign-in (the code and admin login)
- the import
- a 25 MB upload in parts, checked byte for byte
- video Range requests and playback
- search inside a PDF
- suggestions, review, history, restore, official, archive and purge
- the 🧭 Blueprint (`tests/blueprint.cjs`): a VA gets the VA deck only and an admin both; every slide fits on a laptop and on a phone; both PDFs have a page per slide; the numbers match everywhere (Cover, then 1 to n, never n + 1)
- paste autoformatting (`tests/paste-format.cjs`): a pasted table, bold/italic/underline (including Google Docs' styled-span bold), a link and a list convert to this library's markdown; plain text with nothing to convert is left alone; a spreadsheet's tab-separated paste becomes a table the same way
- bundled pages (`tests/bundled-sync.cjs`): a missing page is added; an edited text is never overwritten; a renamed page keeps its title; archived and pending pages are left alone; a PDF stub becomes a text page; moved, dead and Tettra links are fixed; only doc, topic and Tettra references are accepted
- links (in `npm test`): a #/topic/ link opens its page, a deleted bundled page stays out, and a link opened signed out opens after the sign-in
- autoformatting existing articles (`tests/autoformat-body.cjs`): a plain-text table (by tabs, a bare `|`, or wide spaces) becomes a real table, a leading "Label:" is bolded, running it twice changes nothing the second time, and a heading, list, quote or already-valid table is left exactly as it is

**Checks on GitHub** (`.github/workflows/checks.yml`): every pull request and every push to the default branch builds the Worker without deploying (`wrangler deploy --dry-run`) and runs all of the tests above against a local `wrangler dev` with fresh, seeded data. A red **Checks** status means something broke; the log says which step.
