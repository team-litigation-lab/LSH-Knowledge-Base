import { getCookie, readToken, personKey, nowIso } from './util.js';

// Storage for LSH Atlas.
//
// D1 TRAINING_DB (shared with the LSH Training Portal, so the old Knowledge
// Base's team code, posts, replies, votes and views carry over):
//   kb_settings       team access code hash and version (same rows the portal used)
//   kb_comments / kb_stats / kb_votes / kb_rate   reused as-is; entries use the ref "e:<id>"
//   lib_collections   the library's shelves: one per program or role
//   lib_entries       one row per entry, with the live version's listing fields copied in
//   lib_revisions     every version of every entry, never overwritten
//   lib_files         uploaded files; the bytes live in R2 (FILES) under kb/files/
//   lib_entry_files   which files the live version of each entry shows (for access checks)
//   lib_roles         community reviewers
//   lib_fts           full-text search over the live version of each published entry
// D1 DB (the portal's accounts database, read-only here): admin sign-in and the site lock.

export const TYPES = ['Training video', 'SOP', 'Guide', 'Checklist', 'Template', 'Reference', 'Tip', 'Lesson learned', 'Question'];

export const DEFAULT_COLLECTIONS = [
    ['foundational', 'Foundational Training', 'The Standard Foundational Training program: day-by-day material, recordings and handouts.'],
    ['reception', 'Reception', 'Answering calls, greeting clients, messages and routing.'],
    ['calendar', 'Calendar Management', 'Scheduling, calendaring, reminders and docketing.'],
    ['intake', 'Intake & Client Communication', 'New-client intake, screening, and keeping clients informed.'],
    ['insurance', 'Insurance Communication', 'Claims, adjusters, policy limits and coverage letters.'],
    ['provider', 'Provider Communication & Records', 'Medical providers, records and bills requests, and follow-ups.'],
    ['lien', 'Lien Negotiation & Subrogation', 'Liens, reductions, payoffs, Medicare, Medicaid and health plans.'],
    ['case-management', 'Case Management', 'Running a case file from sign-up to settlement.'],
    ['ea-pa', 'EA / PA', 'Executive and personal assistant work for attorneys.'],
    ['litigation', 'Litigation & Discovery', 'Pleadings, discovery, e-filing and court deadlines.'],
    ['demands', 'Medsum & Demands', 'Medical summaries, demand letters and settlement packages.'],
    ['practice-areas', 'Practice Areas', 'Mass tort, family, immigration, estate planning, business and real estate law.'],
    ['tools', 'Tools & Systems', 'The software LSH VAs use every day, and how to use it well.'],
    ['skills', 'Productivity & Soft Skills', 'Writing, time management, and working with attorneys and clients.'],
    ['general', 'General', 'Everything else the community wants to keep.']
];

// The old Knowledge Base's categories and types, for the import.
export const LEGACY_COLLECTION = {
    'Case Management': 'case-management', 'EA / PA': 'ea-pa', 'Intake & Client Communication': 'intake',
    'Medical Records & Billing': 'provider', 'Demands & Negotiation': 'demands', 'Liens & Subrogation': 'lien',
    'Litigation & Discovery': 'litigation', 'Calendaring & Docketing': 'calendar', 'Mass Tort': 'practice-areas',
    'Family Law': 'practice-areas', 'Immigration Law': 'practice-areas', 'Estate Planning': 'practice-areas',
    'Business Law': 'practice-areas', 'Real Estate & Property': 'practice-areas', 'Tools & Systems': 'tools',
    'Productivity & Soft Skills': 'skills', 'General': 'general'
};
export const LEGACY_TYPE = { 'Tip': 'Tip', 'How-to guide': 'Guide', 'Checklist': 'Checklist', 'Template': 'Template', 'Lesson learned': 'Lesson learned', 'Question': 'Question' };

const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS kb_settings (key TEXT PRIMARY KEY, value TEXT)`,
    `CREATE TABLE IF NOT EXISTS kb_comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, article_ref TEXT NOT NULL, body TEXT NOT NULL,
        author_name TEXT NOT NULL, author_batch TEXT, author_key TEXT NOT NULL, by_admin INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending', review_note TEXT, reviewed_by TEXT, reviewed_at TEXT,
        created_at TEXT NOT NULL, ip TEXT)`,
    `CREATE INDEX IF NOT EXISTS kb_comments_ref ON kb_comments (article_ref, status)`,
    `CREATE TABLE IF NOT EXISTS kb_stats (article_ref TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0, helpful INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS kb_votes (article_ref TEXT NOT NULL, voter TEXT NOT NULL, created_at TEXT, PRIMARY KEY (article_ref, voter))`,
    `CREATE TABLE IF NOT EXISTS kb_rate (ip TEXT NOT NULL, kind TEXT NOT NULL, bucket INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, kind, bucket))`,
    `CREATE TABLE IF NOT EXISTS lib_collections (
        slug TEXT PRIMARY KEY, name TEXT NOT NULL, blurb TEXT, sort INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS lib_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, live_rev INTEGER,
        collection TEXT NOT NULL, section TEXT, type TEXT NOT NULL, title TEXT NOT NULL, summary TEXT, tags TEXT,
        official INTEGER NOT NULL DEFAULT 0, featured INTEGER NOT NULL DEFAULT 0,
        has_video INTEGER NOT NULL DEFAULT 0, file_count INTEGER NOT NULL DEFAULT 0,
        author_name TEXT NOT NULL, author_batch TEXT, author_key TEXT NOT NULL, by_staff INTEGER NOT NULL DEFAULT 0,
        legacy_ref TEXT UNIQUE, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, published_at TEXT,
        review_note TEXT, reviewed_by TEXT, reviewed_at TEXT)`,
    `CREATE INDEX IF NOT EXISTS lib_entries_list ON lib_entries (status, collection, updated_at)`,
    `CREATE INDEX IF NOT EXISTS lib_entries_author ON lib_entries (author_key)`,
    `CREATE TABLE IF NOT EXISTS lib_revisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, entry_id INTEGER NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL,
        note TEXT, author_name TEXT NOT NULL, author_batch TEXT, author_key TEXT NOT NULL, by_staff INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL, review_note TEXT, reviewed_by TEXT, reviewed_at TEXT)`,
    `CREATE INDEX IF NOT EXISTS lib_revisions_entry ON lib_revisions (entry_id, id)`,
    `CREATE INDEX IF NOT EXISTS lib_revisions_status ON lib_revisions (status)`,
    `CREATE TABLE IF NOT EXISTS lib_files (
        id TEXT PRIMARY KEY, r2_key TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, mime TEXT,
        kind TEXT NOT NULL, status TEXT NOT NULL, upload_id TEXT, text TEXT,
        uploader_name TEXT, uploader_key TEXT NOT NULL, created_at TEXT NOT NULL, completed_at TEXT)`,
    `CREATE INDEX IF NOT EXISTS lib_files_uploader ON lib_files (uploader_key)`,
    `CREATE TABLE IF NOT EXISTS lib_entry_files (entry_id INTEGER NOT NULL, file_id TEXT NOT NULL, PRIMARY KEY (entry_id, file_id))`,
    `CREATE INDEX IF NOT EXISTS lib_entry_files_file ON lib_entry_files (file_id)`,
    `CREATE TABLE IF NOT EXISTS lib_images (hash TEXT PRIMARY KEY, src TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending')`,
    `CREATE TABLE IF NOT EXISTS lib_terms (
        id INTEGER PRIMARY KEY AUTOINCREMENT, term TEXT NOT NULL, definition TEXT NOT NULL, example TEXT, category TEXT NOT NULL DEFAULT 'General',
        source TEXT, ref TEXT UNIQUE, edited INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS lib_terms_term ON lib_terms (term COLLATE NOCASE)`,
    `CREATE TABLE IF NOT EXISTS lib_term_gone (ref TEXT PRIMARY KEY)`,   // bundled terms an admin removed: a re-import must not bring them back
    `CREATE TABLE IF NOT EXISTS lib_ref_gone (ref TEXT PRIMARY KEY, at TEXT)`,   // bundled pages an admin deleted: src/bundled.js leaves them out
    // Glossary changes wait here for approval: a new term, an edit to one, or a request to remove one.
    `CREATE TABLE IF NOT EXISTS lib_term_changes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, term_id INTEGER, action TEXT NOT NULL, term TEXT, definition TEXT, example TEXT, category TEXT,
        status TEXT NOT NULL DEFAULT 'pending', author_name TEXT NOT NULL, author_batch TEXT, author_key TEXT NOT NULL,
        review_note TEXT, reviewed_by TEXT, reviewed_at TEXT, created_at TEXT NOT NULL, base TEXT)`,
    `CREATE INDEX IF NOT EXISTS lib_term_changes_status ON lib_term_changes (status, id)`,
    `CREATE TABLE IF NOT EXISTS lib_roles (person_key TEXT PRIMARY KEY, name TEXT NOT NULL, batch TEXT, role TEXT NOT NULL, granted_by TEXT, granted_at TEXT)`,
    // 🤝 Collaborators who register on LSH Atlas itself (no Portal account): email + password (PBKDF2, as the Portal stores them),
    // status pending -> approved | rejected, and an approved one can be suspended. Their reader key is 'member:<id>'.
    `CREATE TABLE IF NOT EXISTS kb_members (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, org TEXT,
        pw TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, decided_by TEXT, decided_at TEXT, last_login TEXT)`,
    `CREATE VIRTUAL TABLE IF NOT EXISTS lib_fts USING fts5(title, summary, body, tags, files, tokenize = 'porter unicode61')`
];

let ready = null;   // the promise, so a cold instance's parallel requests all wait on one run, not one each
export function ensureSchema(db) {
    if (!ready) ready = checkSchema(db).catch((e) => { ready = null; throw e; });   // a failed run must not mark the schema ready
    return ready;
}
/* ⚡ A fingerprint of SCHEMA, kept in kb_settings once a build has run. A cold instance reads that one row (one round trip)
   and builds only when it differs, instead of three round trips (the batch, the ALTER, the count) before every first request.
   Any edit to SCHEMA changes the fingerprint, so the next cold instance runs the full build again. */
const SCHEMA_V = (() => {
    let h = 5381;
    for (const ch of SCHEMA.join('\n') + '|kb_comments.kind') h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    return 's1-' + h.toString(36);
})();
async function checkSchema(db) {
    const row = await db.prepare(`SELECT value FROM kb_settings WHERE key = 'schema_v'`).first().catch(() => null);   // no table yet: build
    if (row && row.value === SCHEMA_V) return;
    await buildSchema(db);
    await setSetting(db, 'schema_v', SCHEMA_V);
}
async function buildSchema(db) {
    // One batch, not one round trip per statement: on a cold Worker instance this is the first thing
    // every request waits for, and there are two dozen statements.
    await db.batch(SCHEMA.map((s) => db.prepare(s)));
    try { await db.prepare(`ALTER TABLE kb_comments ADD COLUMN kind TEXT`).run(); } catch (e) { /* the column is already there */ }   // 'update' = a note about out-of-date information
    const n = await db.prepare(`SELECT COUNT(*) AS n FROM lib_collections`).first();
    if (!n || !n.n) {
        const now = nowIso();
        await db.batch(DEFAULT_COLLECTIONS.map(([slug, name, blurb], i) =>
            db.prepare(`INSERT OR IGNORE INTO lib_collections (slug, name, blurb, sort, created_at) VALUES (?, ?, ?, ?, ?)`).bind(slug, name, blurb, (i + 1) * 10, now)));
    }
}

export async function getSetting(db, key) {
    const row = await db.prepare(`SELECT value FROM kb_settings WHERE key = ?`).bind(key).first();
    return row ? row.value : null;
}
export async function setSetting(db, key, value) {
    await db.prepare(`INSERT INTO kb_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(key, value).run();
}

// The portal's site-wide lock (Master Control) closes this site too.
export async function siteLocked(env) {
    if (!env.DB) return false;
    try {
        const row = await env.DB.prepare(`SELECT locked FROM site_state WHERE id = 1`).first();
        return !!(row && row.locked);
    } catch (e) {
        return false;   // no site_state table: nothing is locked
    }
}

/* ---------- who is asking ---------- */
export const READER_COOKIE = 'lshkb';
export const ADMIN_COOKIE = 'lshkb_admin';

/* 🔁 Still allowed on the Portal? (code inventory 2026-10-16 #7) A Knowledge Base session is signed for hours, but the Portal can
   revoke or suspend the account behind it in the meantime: every request re-checks the Portal's own users table (env.DB, the
   same database the Portal uses), with the answer kept for a minute per person so a page's burst of requests reads it once.
   Refused when the Portal's account for this person exists and is not Approved, or was deleted (Revoke: the Portal keeps the
   username in deleted_users). Allowed when the table can't be read (never lock everyone out on a database hiccup), for the
   Master Account, and for a name no Portal account has ever had (the old team-code sign-in, a name typed with the Master
   password). */
const PORTAL_OK_TTL_MS = 60 * 1000;
const portalOkCache = new Map();
const squash = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
// A name in one comparable form: lower case, no dots or commas, no single-letter middle initial, no suffix (Jr, Sr, II…). "Tom R.
// Admin", "Tom R Admin" and "Tom Admin, Jr" are all "tom admin"; "Maria Q De la Cruz" is "maria de la cruz". (Security review 2026-11-19)
const plain = (t) => squash(String(t || '').replace(/[.,]/g, ' ')).split(' ').filter((w, i, a) => w && !(i > 0 && i < a.length - 1 && w.length === 1) && !(i > 0 && /^(jr|sr|ii|iii|iv)$/.test(w))).join(' ');
const fullNames = (u) => [plain([u.first_name, u.last_name].join(' ')), plain([u.first_name, u.mi, u.last_name, u.suffix].filter(Boolean).join(' '))];
export function _resetPortalCheck() { portalOkCache.clear(); }
async function portalStillAllows(env, kind, ident) {
    if (!env.DB) return true;
    const key = kind + '|' + JSON.stringify(ident);
    const hit = portalOkCache.get(key);
    if (hit && Date.now() - hit.at < PORTAL_OK_TTL_MS) return hit.ok;
    let ok = true;
    try {
        let rows = [], gone = false;
        if (kind === 'uid') {
            // the Portal account id the ticket carried: the exact account, never a name. Gone (deleted) or not Approved: refused,
            // and an admin's must still be an admin
            const u = await env.DB.prepare(`SELECT status, user_type FROM users WHERE id = ?`).bind(ident.u).first();
            rows = u && (!ident.admin || u.user_type === 'Admin') ? [u] : [];
            gone = !u || (ident.admin && u.user_type !== 'Admin');
        } else if (kind === 'username') {
            const u = await env.DB.prepare(`SELECT status FROM users WHERE username = ?`).bind(ident.username).first();
            rows = u ? [u] : [];
            if (!rows.length) gone = !!(await env.DB.prepare(`SELECT 1 AS x FROM deleted_users WHERE username = ? LIMIT 1`).bind(ident.username).first().catch(() => null));
        } else {
            const name = plain(ident.name), batch = String(ident.batch || '').trim();
            const admin = kind === 'admin-name';
            const { results } = await env.DB.prepare(`SELECT * FROM users WHERE ${admin ? "user_type = 'Admin'" : "(user_type IS NULL OR user_type != 'Admin')"} AND ? LIKE lower(trim(first_name)) || ' %'`).bind(squash(ident.name)).all();
            rows = (results || []).filter(u => fullNames(u).includes(name) && (admin || !batch || String(u.batch_id || '').trim() === batch));
            if (!rows.length) {
                const del = await env.DB.prepare(`SELECT full_name, batch_id, user_type FROM deleted_users`).all().catch(() => ({ results: [] }));
                gone = (del.results || []).some(d => (admin ? d.user_type === 'Admin' : d.user_type !== 'Admin')
                    && plain(d.full_name) === name
                    && (admin || !batch || String(d.batch_id || '').trim() === batch));
            }
        }
        ok = rows.length ? rows.some(u => u.status === 'Approved') : !gone;
        // an admin session named by a Portal ticket must find its Portal admin account: none found at all is refused (fail closed)
        if (kind === 'admin-name' && !rows.length) ok = false;
    } catch (e) { ok = !(kind === 'admin-name' || (kind === 'uid' && ident.admin)); }   // (a database error never locks a reader out; an admin's check fails closed)
    portalOkCache.set(key, { ok, at: Date.now() });
    if (portalOkCache.size > 5000) portalOkCache.clear();
    return ok;
}

// { admin, reviewer, staff, tenured, contributor, tier, adminUser, who:{name,batch,key} } or null (no access).
// Tiers: "info" (a trainee: reads the library, nothing else), "tenured" (can add, edit and upload; every change waits for approval),
// "reviewer" (approves other people's changes; their own still wait for someone else), "admin" (the only one whose edits go live at once).
export async function getReader(request, env) {
    const db = env.TRAINING_DB;
    const adm = await readToken(getCookie(request, ADMIN_COOKIE), env.SESSION_SECRET);
    if (adm && adm.adm) {
        const name = adm.name || adm.username;
        // (the Portal account behind it: a Portal admin's own username, or the trainer named on their Portal ticket; the Master
        // Account and a name typed with the Master password have none)
        const u = String(adm.username || '');
        const still = u === 'LSHADMIN123' || adm.src === 'master' ? true
            : adm.u ? await portalStillAllows(env, 'uid', { u: String(adm.u), admin: true })
            : u.startsWith('admin:') ? await portalStillAllows(env, 'admin-name', { name: adm.name || u.slice(6) })
            : await portalStillAllows(env, 'username', { username: u });
        if (!still) return null;
        return { admin: true, reviewer: false, staff: true, tenured: false, contributor: true, tier: 'admin', adminUser: adm.username,
            who: { name, batch: 'Admin', key: 'admin|' + String(adm.username).toLowerCase() } };
    }
    const p = await readToken(getCookie(request, READER_COOKIE), env.SESSION_SECRET);
    if (!p || !p.kb) return null;
    if (p.m) return memberReader(db, p);   // 🤝 a collaborator who registered here
    const legacy = !p.sso;
    if (legacy) {   // an old team-access-code session: only while the code sign-in is switched on, and until the code changes
        if (String(env.KB_CODE_LOGIN || '').toLowerCase() !== 'on') return null;
        const version = await getSetting(db, 'code_version');
        if (!version || p.v !== version) return null;   // the code changed since they signed in
    }
    // a Portal sign-in: the trainee's Portal account must still be Approved (a team-code session has no Portal account)
    if (!legacy && !(await (p.u ? portalStillAllows(env, 'uid', { u: String(p.u) }) : portalStillAllows(env, 'reader', { name: p.name, batch: p.batch || '' })))) return null;
    let key = personKey(p.name, p.batch);
    if (key.startsWith('admin|')) key = 'user:' + key;   // only a real admin sign-in gets an 'admin|' key
    const role = legacy ? null : await db.prepare(`SELECT role FROM lib_roles WHERE person_key = ?`).bind(key).first();   // a team code proves nothing about who is typing, so it never carries a role
    const reviewer = !!(role && role.role === 'reviewer'), tenured = !!(role && role.role === 'tenured');
    // Someone who signed in from the Portal has Info Access (view only) unless an admin made them tenured or a reviewer.
    const contributor = reviewer || tenured;
    return { admin: false, reviewer, staff: reviewer, tenured, contributor, tier: reviewer ? 'reviewer' : (contributor ? 'tenured' : 'info'),
        adminUser: null, who: { name: p.name, batch: p.batch || '', key } };
}

/* 🤝 A collaborator's session: their account must still be approved (checked every request, the answer kept for a minute per
   account, like the Portal check above). They read and contribute (their entries and edits are reviewed, as everyone's);
   an admin can make one a reviewer (lib_roles, key 'member:<id>'). */
const MEMBER_OK_TTL_MS = 60 * 1000;
const memberCache = new Map();
export function forgetMember(id) { memberCache.delete(String(id)); }
async function memberReader(db, p) {
    const id = String(p.m);
    let hit = memberCache.get(id);
    if (!hit || Date.now() - hit.at > MEMBER_OK_TTL_MS) {
        const m = await db.prepare(`SELECT m.status, m.name, m.org, r.role FROM kb_members m LEFT JOIN lib_roles r ON r.person_key = 'member:' || m.id WHERE m.id = ?`).bind(id).first();
        hit = { at: Date.now(), m };
        memberCache.set(id, hit);
    }
    const m = hit.m;
    if (!m || m.status !== 'approved') return null;
    const reviewer = m.role === 'reviewer';
    return { admin: false, reviewer, staff: reviewer, tenured: !reviewer, contributor: true, tier: reviewer ? 'reviewer' : 'tenured', member: true,
        adminUser: null, who: { name: m.name, batch: m.org || 'Collaborator', key: 'member:' + id } };
}

// Per-connection limit: `limit` hits of `kind` per 10 minutes. True when over.
export async function overLimit(request, db, kind, limit) {
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const bucket = Math.floor(Date.now() / 600000);
    try {
        await db.prepare(`INSERT INTO kb_rate (ip, kind, bucket, hits) VALUES (?, ?, ?, 1)
            ON CONFLICT(ip, kind, bucket) DO UPDATE SET hits = hits + 1`).bind(ip, kind, bucket).run();
        const row = await db.prepare(`SELECT hits FROM kb_rate WHERE ip = ? AND kind = ? AND bucket = ?`).bind(ip, kind, bucket).first();
        if (Math.random() < 0.05) await db.prepare(`DELETE FROM kb_rate WHERE bucket < ?`).bind(bucket - 1).run();
        return !!(row && row.hits > limit);
    } catch (e) {
        return false;
    }
}

/* ---------- entries ---------- */
export const refOf = (id) => 'e:' + id;

// Make a revision the live version of its entry: copy its listing fields onto
// the entry, point lib_entry_files at its files, and refresh the search index.
export async function makeLive(db, entryId, revId, { publish = true, reviewer = null } = {}) {
    const rev = await db.prepare(`SELECT * FROM lib_revisions WHERE id = ? AND entry_id = ?`).bind(revId, entryId).first();
    if (!rev) throw new Error('That version no longer exists.');
    const d = JSON.parse(rev.data);
    const now = nowIso();
    const files = d.files || [];
    const entry = await db.prepare(`SELECT status, published_at FROM lib_entries WHERE id = ?`).bind(entryId).first();
    const status = publish ? 'published' : entry.status;
    const stmts = [
        db.prepare(`UPDATE lib_revisions SET status = 'superseded' WHERE entry_id = ? AND status = 'live' AND id != ?`).bind(entryId, revId),
        db.prepare(`UPDATE lib_revisions SET status = 'live', reviewed_by = COALESCE(?, reviewed_by), reviewed_at = COALESCE(?, reviewed_at) WHERE id = ?`)
            .bind(reviewer, reviewer ? now : null, revId),
        db.prepare(`UPDATE lib_entries SET live_rev = ?, status = ?, collection = ?, section = ?, type = ?, title = ?, summary = ?, tags = ?,
            official = ?, has_video = ?, file_count = ?, updated_at = ?, published_at = COALESCE(published_at, ?) WHERE id = ?`)
            .bind(revId, status, d.collection, d.section || '', d.type, d.title, d.summary || '', (d.tags || []).join(','),
                d.official ? 1 : 0, files.some(f => f.kind === 'video') ? 1 : 0, files.length, now, status === 'published' ? now : null, entryId),
        db.prepare(`DELETE FROM lib_entry_files WHERE entry_id = ?`).bind(entryId),
        ...files.map(f => db.prepare(`INSERT OR IGNORE INTO lib_entry_files (entry_id, file_id) VALUES (?, ?)`).bind(entryId, f.id))
    ];
    await db.batch(stmts);
    await reindex(db, entryId);
}

// Search holds only published entries' live versions.
export async function reindex(db, entryId) {
    await db.prepare(`DELETE FROM lib_fts WHERE rowid = ?`).bind(entryId).run();
    const e = await db.prepare(`SELECT e.status, r.data, (SELECT name FROM lib_collections WHERE slug = e.collection) AS cname FROM lib_entries e JOIN lib_revisions r ON r.id = e.live_rev WHERE e.id = ?`).bind(entryId).first();
    if (!e || e.status !== 'published') return;
    const d = JSON.parse(e.data);
    const ids = (d.files || []).map(f => f.id);
    let fileText = (d.files || []).map(f => f.name).join(' ');
    if (ids.length) {
        const { results } = await db.prepare(`SELECT text FROM lib_files WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
        fileText += ' ' + (results || []).map(r => r.text || '').join(' ');
    }
    await db.prepare(`INSERT INTO lib_fts (rowid, title, summary, body, tags, files) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(entryId, d.title, d.summary || '', d.body || '', (d.tags || []).join(' ') + ' ' + (d.section || '') + ' ' + (e.cname || ''), fileText.slice(0, 400000)).run();
}

// A search box's words → an FTS5 query: every word must match, the last one as a prefix.
export function ftsQuery(q) {
    const words = String(q || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
    if (!words.length) return null;
    return words.slice(0, 12).map((w, i, a) => `"${w}"${i === a.length - 1 ? '*' : ''}`).join(' ');
}
