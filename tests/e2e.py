import base64, hashlib, json, re, sys, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright

import os, tempfile
# End-to-end test against `npm run dev` with the seeds in tests/ (see README).
# The Worker must be started with PORTAL_URL=http://127.0.0.1:8789 (and KB_CODE_LOGIN:on): VAs sign in
# through the Portal (single sign-on), and the mock Portal below answers /api/verify-ticket for them.
#   pip install playwright; npm pack pdfjs-dist@3.11.174 and unpack it to tests/.cache/pdfjs (for PDF text)
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
D = tempfile.mkdtemp() + '/'
CHROME = os.environ.get('CHROME')  # optional path to a Chromium binary
B = 'http://127.0.0.1:8787'

# ---- a mock LSH Training Portal: a ticket is base64 JSON {first, last, batch}, and verify-ticket trusts it ----
class MockPortal(BaseHTTPRequestHandler):
    def do_POST(self):
        body = {}
        try: body = json.loads(self.rfile.read(int(self.headers.get('content-length') or 0)) or b'{}')
        except Exception: pass
        if self.path == '/api/verify-ticket':
            try: out, code = {'ok': True, **json.loads(base64.urlsafe_b64decode(body.get('ticket', '')))}, 200
            except Exception: out, code = {'ok': False, 'code': 'signature'}, 401
        else:
            out, code = {}, 404
        data = json.dumps(out).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(('127.0.0.1', 8789), MockPortal).serve_forever, daemon=True).start()
def ticket(first, last, batch=''):
    return base64.urlsafe_b64encode(json.dumps({'first': first, 'last': last, 'batch': batch}).encode()).decode()
ok = []
def check(cond, label):
    ok.append((bool(cond), label))
    print(('PASS ' if cond else 'FAIL ') + label, flush=True)


def home(pg):
    # The program opens on Featured, so a load lands there and the library home never renders on its
    # own: app.js sends an empty hash (and a bare '#/') to '#/featured'. A hash change after load is
    # routed normally, so that is how these checks get to the library and its .hero landmark.
    pg.wait_for_selector('#top-nav')
    if pg.evaluate('location.hash') != '#/':
        pg.evaluate("location.hash = '#/'")
    pg.wait_for_selector('.hero')


def jget(pg, url):
    return pg.evaluate("async u => (await fetch(u)).json()", url)
def jpost(pg, url, data, origin=None):
    return pg.evaluate("""async ([u, d]) => { const r = await fetch(u, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(d)});
        let b = {}; try { b = await r.json(); } catch (e) {} return {status: r.status, ok: r.ok, body: b}; }""", [url, data])
def fetchinfo(pg, url, headers=None):
    return pg.evaluate("""async ([u, h]) => { const r = await fetch(u, {headers: h || {}}); const buf = await r.arrayBuffer();
        const d = await crypto.subtle.digest('SHA-256', buf); const hex = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2,'0')).join('');
        return {status: r.status, len: buf.byteLength, sha: hex, cd: r.headers.get('content-disposition') || '', ct: r.headers.get('content-type') || '', cr: r.headers.get('content-range') || ''}; }""", [url, headers])

with sync_playwright() as p:
    br = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))

    # ---- make a small real webm with MediaRecorder ----
    tmp = br.new_page()
    tmp.goto(B + '/favicon.png')
    b64 = tmp.evaluate("""async () => {
        const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d');
        const rec = new MediaRecorder(c.captureStream(15), { mimeType: 'video/webm;codecs=vp8' }); const chunks = [];
        rec.ondataavailable = e => chunks.push(e.data); rec.start(200);
        let t = 0; const iv = setInterval(() => { g.fillStyle = `hsl(${t*20},70%,50%)`; g.fillRect(0,0,320,240); g.fillStyle='#fff'; g.font='40px sans-serif'; g.fillText('LSH '+t, 60, 130); t++; }, 66);
        await new Promise(r => setTimeout(r, 2500)); clearInterval(iv); rec.stop(); await new Promise(r => rec.onstop = r);
        const buf = await new Blob(chunks).arrayBuffer(); let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s);
    }""")
    open(D + 'demo.webm', 'wb').write(base64.b64decode(b64))
    tmp.close()

    # ================= ADMIN =================
    # test files: a real PDF with text, a 25 MB file (the video is recorded in the browser above)
    text = "BT /F1 18 Tf 72 720 Td (Hospital lien reduction worksheet: pro rata formula) Tj ET"
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            f"<< /Length {len(text)} >>\nstream\n{text}\nendstream", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    pdf = b"%PDF-1.4\n"; offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(pdf)); pdf += f"{i} 0 obj\n{o}\nendobj\n".encode()
    x = len(pdf); pdf += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode() + b"".join(f"{o:010d} 00000 n \n".encode() for o in offs)
    pdf += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n".encode()
    open(D + 'worksheet.pdf', 'wb').write(pdf)
    big = os.urandom(25 * 1024 * 1024 + 12345); open(D + 'big-walkthrough.mp4', 'wb').write(big)   # a big file of a kind the library can show
    open(D + 'handouts.zip', 'wb').write(b'PK\x05\x06' + bytes(18))                                   # a kind it cannot: the upload is refused
    BIG_SHA = hashlib.sha256(big).hexdigest()
    PJ = HERE + '.cache/pdfjs/package/build/'
    def cdn(route):
        name = route.request.url.rsplit('/', 1)[1]
        route.fulfill(path=PJ + name, content_type='application/javascript') if name.startswith('pdf') else route.abort()
    A = br.new_context(viewport={'width': 1360, 'height': 900})
    a = A.new_page()
    errs = []
    a.on('pageerror', lambda e: errs.append(str(e)))
    a.goto(B + '/')
    a.wait_for_selector('#f-va')
    check('isn’t open yet' in a.inner_text('#app'), 'gate says the library is not open before a code is set')
    a.click('[data-tab="admin"]')
    a.fill('#g-user', 'trainer1'); a.fill('#g-pass', 'wrong')
    a.click('#f-admin button[type=submit]'); a.wait_for_function("document.getElementById('g-err2').textContent.length > 0", timeout=8000)
    check('Incorrect' in a.inner_text('#g-err2'), 'wrong admin password is refused')
    a.fill('#g-pass', 'admin-pass'); a.click('#f-admin button[type=submit]')
    home(a)
    check('Admin' in a.inner_text('#top-nav'), 'admin signs in with portal credentials')

    a.goto(B + '/#/admin'); a.wait_for_selector('#code-form')
    a.fill('#code', 'lsh-team-2026'); a.click('#code-form button'); a.wait_for_timeout(700)
    # (each grant redraws the Admin page after a round trip: wait for the name itself, not a fixed 0.7 s, which a slow runner can miss)
    def admin_shows(text):
        try:
            a.wait_for_function('t => document.getElementById("app").innerText.includes(t)', arg=text, timeout=8000)
            return True
        except Exception:
            return False
    a.fill('#rev-name', 'Kim Lee'); a.fill('#rev-batch', 'Batch 10'); a.select_option('#rev-role', 'reviewer'); a.click('#rev-form button')
    check(admin_shows('Kim Lee'), 'reviewer added')
    a.wait_for_selector('#rev-form'); a.fill('#rev-name', 'Jo Cruz'); a.fill('#rev-batch', 'Batch 11'); a.select_option('#rev-role', 'tenured'); a.click('#rev-form button')
    check(admin_shows('Jo Cruz'), 'tenured access given to Jo Cruz')
    # The imports have no buttons on the Admin screen any more; they stay as admin API actions, run deliberately.
    def import_legacy():
        total = 0
        for _ in range(20):
            r = jpost(a, B + '/api/admin', {'action': 'import-legacy'})['body']
            total += r.get('imported', 0)
            if not r.get('remaining') or not r.get('imported'):
                break
        return total
    check(import_legacy() == 3, 'old Knowledge Base posts imported (3)')
    import_legacy()
    lib = jget(a, B + '/api/library')
    check(lib['totals']['entries'] == 2, f"import is idempotent; 2 published entries (got {lib['totals']['entries']})")

    # imported entry keeps stats and reply
    res = jget(a, B + '/api/entries?q=medicare')
    check(res['total'] == 1 and '[[' in res['entries'][0].get('snippet', ''), 'full-text search finds the imported Medicare post with a highlighted snippet')
    med = res['entries'][0]
    e1 = jget(a, B + f"/api/entries/{med['id']}")
    check(e1['stats']['helpful'] == 7 and len(e1['comments']) == 1, 'imported post kept its helpful votes and reply')
    check('https://www.cob.cms.hhs.gov/MSPRP/' in e1['entry']['body'], 'old link carried into the body')

    # ================= VA =================
    V = br.new_context(viewport={'width': 1360, 'height': 900})
    V.route('https://cdnjs.cloudflare.com/**', cdn)
    v = V.new_page()
    v.on('pageerror', lambda e: errs.append(str(e)))
    v.goto(B + '/'); v.wait_for_selector('#f-va')
    v.fill('#g-name', 'Jo Cruz'); v.fill('#g-batch', 'Batch 11'); v.fill('#g-code', 'nope')
    v.click('#f-va button[type=submit]'); v.wait_for_timeout(600)
    check('isn’t right' in v.inner_text('#g-err'), 'wrong team code is refused')
    v.fill('#g-code', 'lsh-team-2026'); v.click('#f-va button[type=submit]'); home(v)
    check('Review' not in v.inner_text('#top-nav'), 'a VA has no review tab')
    check('waiting for review' in v.inner_text('#app'), 'VA sees their imported pending post on the home page')

    # the team code gives Info Access only; Jo's tenured access applies once she signs in through the Portal
    v.goto(B + '/#/new'); v.wait_for_timeout(600)
    check('Info Access is view-only' in v.inner_text('#app'), 'a team-code session has Info Access only')
    v.goto(B + '/?ticket=' + ticket('Jo', 'Cruz', 'Batch 11')); home(v)

    # add an entry with a video, a PDF and a 25 MB file
    v.goto(B + '/#/new?collection=lien'); v.wait_for_selector('#ed')
    check('lien' in (v.input_value('#ed-col') or '').lower(), 'the editor prefills the collection by name')
    v.fill('#ed-type', 'Training video')
    v.fill('#ed-sec', 'Day 17 · Lien Negotiator Training')
    v.fill('#ed-title', 'Walkthrough: negotiating a hospital lien')
    v.fill('#ed-sum', 'A recorded session on reducing a hospital lien with the pro rata formula.')
    v.click('[data-t="markdown"]')   # the markdown itself, on its own tab; the Word-style surface is tests/rich-editor.cjs
    v.fill('#ed-body', '## Steps\n\n1. Pull the itemized bill\n2. Apply the **pro rata** reduction\n\n- [ ] Send the reduction letter\n\n| Item | Amount |\n|---|---|\n| Bill | $12,000 |')
    v.fill('#ed-tags', 'hospital lien, reduction')
    v.set_input_files('#ed-file', [D + 'demo.webm', D + 'worksheet.pdf', D + 'big-walkthrough.mp4'])
    v.wait_for_function("[...document.querySelectorAll('#up .file')].length === 3 && ![...document.querySelectorAll('#up .file')].some(x => x.textContent.includes('%'))", timeout=120000)
    upText = v.inner_text('#up')
    check(upText.count('Ready') == 3, 'all three files uploaded (25 MB file in 3 parts)')
    v.screenshot(path=D + 'kb-editor.png', full_page=True)
    v.click('#ed-save'); v.wait_for_selector('.entry-head', timeout=15000)
    check('waiting for review' in v.inner_text('#app'), 'new VA entry waits for review')
    new_id = int(re.search(r'#/e/(\d+)', v.url).group(1))
    check(v.evaluate("document.querySelector('video') && document.querySelector('video').src.includes('/files/')"), 'the author can play their own pending video')

    # other VA can't see it yet (Kim signs in through the Portal, so her reviewer role applies)
    O = br.new_context(); o = O.new_page()
    o.goto(B + '/?ticket=' + ticket('Kim', 'Lee', 'Batch 10')); home(o)
    check('Review' in o.inner_text('#top-nav'), 'the reviewer VA sees the review tab')

    # suggest an edit on the imported Medicare post
    v.goto(B + f"/#/e/{med['id']}/edit"); v.wait_for_selector('#ed')
    check(v.inner_text('#ed-save') == 'Send suggestion', 'VA editing someone else’s entry sends a suggestion')
    v.click('[data-t="markdown"]')
    v.fill('#ed-body', v.input_value('#ed-body').replace('65 days', '45 to 65 days'))
    v.fill('#ed-note', 'Updated the typical wait'); v.click('#ed-save'); v.wait_for_selector('.entry-head')
    check('Your suggested edit is waiting' in v.inner_text('#app'), 'suggestion waits; live version unchanged')
    check('45 to 65 days' not in v.inner_text('.md'), 'live body still shows the old text')
    v.fill('#reply-body', 'Called the lien unit first, saved a week.'); v.click('#reply-form button'); v.wait_for_timeout(800)

    # ================= REVIEWER (Kim, a VA) =================
    o.goto(B + '/#/review'); o.wait_for_selector('.queue')
    qtxt = o.inner_text('#app')
    check('New entries (2)' in qtxt and 'Suggested edits (1)' in qtxt and 'Comments (1)' in qtxt, 'review queue lists 2 new entries, 1 edit, 1 comment')
    # compare the suggestion
    sugg = [r for r in jget(o, B + '/api/review')['revisions'] if not r['isNew']][0]
    o.goto(B + f"/#/v/{sugg['id']}"); o.wait_for_selector('.diff')
    check('45 to 65 days' in o.inner_text('.diff'), 'comparison shows the changed line')
    o.screenshot(path=D + 'kb-compare.png', full_page=True)
    o.click('[data-d="approve"]'); o.wait_for_selector('.queue, .card')
    newrev = [r for r in jget(o, B + '/api/review')['revisions'] if r['entryId'] == new_id][0]
    r = jpost(o, B + f"/api/revisions/{newrev['id']}", {'decision': 'reject'})
    check(r['status'] == 400, 'sending back requires a note')
    r = jpost(o, B + f"/api/revisions/{newrev['id']}", {'decision': 'approve'})
    check(r['ok'], 'reviewer approves the new video entry')
    cm = jget(o, B + '/api/review')['comments'][0]
    jpost(o, B + '/api/comments', {'action': 'review', 'id': cm['id'], 'decision': 'approve'})
    r = jpost(o, B + f"/api/entries/{new_id}", {'action': 'official', 'official': True})
    check(r['status'] == 403, 'a reviewer cannot mark entries official')

    # ================= after approval =================
    e2 = jget(v, B + f"/api/entries/{med['id']}")
    check('45 to 65 days' in e2['entry']['body'] and e2['entry']['versions'] == 2, 'approved suggestion is live; 2 versions kept')
    ent = jget(v, B + f'/api/entries/{new_id}')['entry']
    files = {f['kind']: f for f in ent['files']}
    check(ent['status'] == 'published' and len(ent['files']) == 3, 'new entry published with its 3 files')

    # file integrity and range requests (as a third person, Kim)
    z = [f for f in ent['files'] if f['name'].endswith('.mp4')][0]
    full = fetchinfo(o, B + f"/files/{z['id']}/x?download=1")
    check(full['sha'] == BIG_SHA, '25 MB file comes back byte-for-byte')
    check('attachment' not in full['cd'], 'nothing is served as a download, even with ?download=1')
    r = jpost(o, B + '/api/files', {'action': 'start', 'name': 'handouts.zip', 'size': 2048})
    check(r['status'] >= 400 and 'page' in r['body'].get('error', ''), 'a .zip cannot be added to the library')
    rg = fetchinfo(o, B + f"/files/{files['video']['id']}/v", {'Range': 'bytes=0-99'})
    check(rg['status'] == 206 and rg['len'] == 100 and rg['cr'].startswith('bytes 0-99/'), 'video supports Range requests (206)')
    check(fetchinfo(o, B + f"/files/{files['pdf']['id']}/p")['ct'] == 'application/pdf', 'PDF served inline as application/pdf')

    # search reaches text inside the PDF (extracted in the browser at upload)
    s = jget(o, B + '/api/entries?q=rata')
    check(any(x['id'] == new_id for x in s['entries']), 'search finds words inside the uploaded PDF')

    # video plays
    o.goto(B + f'/#/e/{new_id}'); o.wait_for_selector('video')
    o.wait_for_function("document.querySelector('video').readyState >= 1", timeout=15000)
    check(o.evaluate("document.querySelector('video').duration > 1"), 'the training video loads in the player')
    o.screenshot(path=D + 'kb-entry.png', full_page=True)

    # admin: history, restore, official, archive, purge
    a.goto(B + f"/#/e/{med['id']}/history"); a.wait_for_selector('.versions')
    check(a.inner_text('.versions').count('View') == 2, 'history lists both versions')
    first = jget(a, B + f"/api/entries/{med['id']}/history")['versions'][-1]['id']
    a.goto(B + f'/#/v/{first}'); a.wait_for_selector('#v-restore'); a.click('#v-restore'); a.wait_for_selector('.entry-head')
    e3 = jget(a, B + f"/api/entries/{med['id']}")['entry']
    check('45 to 65 days' not in e3['body'] and e3['versions'] == 3, 'restoring an old version adds a third version')
    jpost(a, B + f'/api/entries/{new_id}', {'action': 'official', 'official': True})
    check(jget(a, B + '/api/entries?official=1')['total'] == 1, 'admin marks the entry official')
    jpost(a, B + f'/api/entries/{new_id}', {'action': 'archive'})
    check(not any(x['id'] == new_id for x in jget(v, B + '/api/entries?q=hospital')['entries']), 'archived entry drops out of search')
    X = br.new_context(); x = X.new_page(); x.goto(B + '/'); x.wait_for_selector('#f-va')
    x.fill('#g-name', 'Sam Tan'); x.fill('#g-code', 'lsh-team-2026'); x.click('#f-va button[type=submit]'); home(x)
    check(fetchinfo(x, B + f"/files/{files['video']['id']}/v")['status'] == 404, 'an archived entry’s video is hidden from other VAs')
    check(fetchinfo(v, B + f"/files/{files['video']['id']}/v")['status'] == 200, 'the uploader can still open their own file')
    jpost(a, B + f'/api/entries/{new_id}', {'action': 'unarchive'})
    check(any(x['id'] == new_id for x in jget(v, B + '/api/entries?q=hospital')['entries']), 'restored entry is searchable again')

    # a typed-in collection and type make a new shelf and a new kind
    r = jpost(a, B + '/api/entries', {'collection': 'Settlement Negotiation', 'type': 'Playbook', 'title': 'Opening settlement talks',
        'summary': '', 'body': 'How to open settlement talks with an adjuster after the demand goes out.', 'tags': '', 'credits': '', 'files': []})
    check(r['ok'], 'an entry can be filed under a typed-in collection and type')
    lib2 = jget(a, B + '/api/library')
    cnew = next((c for c in lib2['collections'] if c['name'] == 'Settlement Negotiation'), None)
    check(bool(cnew) and cnew['slug'] == 'settlement-negotiation' and cnew['count'] == 1, 'the typed collection becomes a real shelf')
    check('Playbook' in lib2['types'], 'the typed type is listed with the usual kinds')
    r2 = jpost(a, B + '/api/entries', {'collection': 'settlement negotiation', 'type': 'Playbook', 'title': 'Countering a lowball offer',
        'summary': '', 'body': 'What to send back when the first offer comes in far below the demand.', 'tags': '', 'credits': '', 'files': []})
    check(r2['ok'], 'the same collection name, in any case, is accepted')
    shelves = [c for c in jget(a, B + '/api/library')['collections'] if c['slug'] == 'settlement-negotiation']
    check(len(shelves) == 1 and shelves[0]['count'] == 2, 'no duplicate shelf; both entries file into it')

    # screenshots: home, collection, mobile
    a.goto(B + '/'); home(a); a.screenshot(path=D + 'kb-home.png', full_page=True)
    a.goto(B + '/#/c/lien'); a.wait_for_selector('.toc'); a.screenshot(path=D + 'kb-collection.png', full_page=True)
    M = br.new_context(viewport={'width': 390, 'height': 844}); m = M.new_page()
    m.goto(B + '/'); m.wait_for_selector('#f-va'); m.fill('#g-name', 'Jo Cruz'); m.fill('#g-batch', 'Batch 11'); m.fill('#g-code', 'lsh-team-2026'); m.click('#f-va button[type=submit]'); home(m)
    check(m.evaluate('document.documentElement.scrollWidth') <= 390, 'no sideways scroll on a phone')
    m.goto(B + f'/#/e/{new_id}'); m.wait_for_selector('video'); m.screenshot(path=D + 'kb-mobile.png', full_page=False)

    r = jpost(a, B + f'/api/entries/{new_id}', {'action': 'purge', 'confirm': 'DELETE'})
    check(r['ok'] and fetchinfo(a, B + f"/files/{z['id']}/x")['status'] == 404, 'admin purge removes the entry and its files')
    ex = jget(a, B + '/api/admin/export')
    check('versions' in ex and len(ex['versions']) >= 5, 'backup export has every version')

    # a bundled document by its file name: the Training Portal's day decks link to an article this way (#/doc/<file>)
    for _ in range(12):
        r = jpost(a, B + '/api/admin', {'action': 'import-bundled'})['body']
        if not r.get('remaining'):
            break
    res = jget(a, B + '/api/resolve?ref=seed:lesson-3p-claims-what-to-share')
    check(res.get('success') and res.get('id'), 'a bundled document resolves by its file name')
    a.goto(B + '/#/doc/lesson-3p-claims-what-to-share')
    a.wait_for_function("location.hash.startsWith('#/e/') && document.getElementById('app').innerText.toLowerCase().includes('share with the insurer')", timeout=15000)
    check(a.evaluate('location.hash') == f"#/e/{res.get('id')}", 'a #/doc/ link opens that article')
    head = a.inner_text('#app h1')
    check("Can't Share" in head and "Can'T" not in head, f"a title's contraction stays as written in title case ({head})")

    # bundled pages add themselves when a link asks for one (src/bundled.js): a training topic that was never imported
    res = jget(a, B + '/api/resolve?ref=train:L6-T5')
    check(res.get('success') and res.get('id'), 'a training topic that was never imported resolves (added on the spot)')
    a.goto(B + '/#/topic/L6-T5')
    a.wait_for_function("location.hash.startsWith('#/e/')", timeout=15000)
    check(a.evaluate('location.hash') == f"#/e/{res.get('id')}", 'a #/topic/ link opens that topic')
    # a bundled page an admin deleted is not added back, and its link says so
    gone = jget(a, B + '/api/resolve?ref=seed:lesson-ody-invoices')
    r = jpost(a, B + f"/api/entries/{gone.get('id')}", {'action': 'purge', 'confirm': 'DELETE'})
    jpost(a, B + '/api/admin', {'action': 'import-bundled'})
    after = jget(a, B + '/api/resolve?ref=seed:lesson-ody-invoices')
    check(r['ok'] and not after.get('success') and 'removed' in (after.get('error') or ''), 'a bundled page an admin deleted stays out of the library')
    # a link opened before signing in: the page opens right after the sign-in
    C2 = br.new_context(); c2 = C2.new_page()
    c2.goto(B + '/#/doc/lesson-insurance-coverage'); c2.wait_for_selector('#f-va')
    c2.fill('#g-name', 'Jo Cruz'); c2.fill('#g-batch', 'Batch 11'); c2.fill('#g-code', 'lsh-team-2026'); c2.click('#f-va button[type=submit]')
    try:
        c2.wait_for_function("location.hash.startsWith('#/e/') && document.getElementById('app').innerText.toLowerCase().includes('coverage')", timeout=15000)
        landed = True
    except Exception:
        landed = False
    check(landed, f"a link opened before signing in lands on its page after the sign-in ({c2.evaluate('location.hash')})")
    C2.close()

    check(not errs, 'no page errors ' + '; '.join(errs[:3]))
    br.close()

bad = [l for c, l in ok if not c]
print(f'\n{len(ok) - len(bad)}/{len(ok)} passed')
sys.exit(1 if bad else 0)
