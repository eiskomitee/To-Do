/* Vorschau ohne Server: ahmt die benutzten Supabase-Aufrufe nach und speichert nur in diesem Browser.
   Wird nur geladen bzw. benutzt, wenn config.js keine Server-Adresse enthält. */
(() => {
  const KEY = 'demo_db', AUTH = 'spross_auth';
  const store = (() => { try { localStorage.setItem('demo_t', '1'); localStorage.removeItem('demo_t'); return localStorage; } catch { return null; } })();
  const read = () => { try { return JSON.parse(store.getItem(KEY)); } catch { return null; } };
  const DB = read() || { users: [], spross_items: [], spross_logs: [], spross_members: [], spross_households: [], spross_push_subs: [] };
  const D = window.__demo = { DB, lat: 60, off: false, maxRows: 1000, calls: [], save() { store?.setItem(KEY, JSON.stringify(DB)); } };
  const me = () => { try { return JSON.parse(localStorage.getItem(AUTH)).user; } catch { return null; } };
  const copy = (x) => JSON.parse(JSON.stringify(x ?? null));
  const wait = () => new Promise((r) => setTimeout(r, D.lat));
  const NET = { data: null, count: null, status: 0, error: { message: 'TypeError: Failed to fetch', code: '' } };
  const down = () => D.off || !navigator.onLine;
  const mine = () => DB.spross_members.filter((m) => m.user_id === me()?.id).map((m) => m.household_id);
  const visible = (t, r) => t === 'spross_households' ? mine().includes(r.id) : t === 'spross_push_subs' ? r.user_id === me()?.id : mine().includes(r.household_id) && (!r.private || r.user_id === me()?.id);
  const itemBase = () => ({ status: 'aktiv', checklist: [], private: false, assigned_to: null, done_reset_at: null, remind_type: 'none', remind_time: null, remind_date: null, remind_days: null, remind_every: null, target_minutes: null, emoji: null, sort: 0, done_at: null, created_at: new Date().toISOString() });
  function from(t) {
    let op = 'select', v = null, one = 0, rng = null, cnt = false; const f = [], ord = [];
    const o = {
      select(_, x) { if (x?.count) cnt = true; return o; }, order(c, x) { ord.push([c, x?.ascending === false ? -1 : 1]); return o; },
      limit(n) { rng = [0, n - 1]; return o; }, range(a, b) { rng = [a, b]; return o; },
      eq(k, x) { f.push((r) => (r[k] ?? null) === x); return o; }, is(k, x) { return o.eq(k, x); },
      gte(k, x) { f.push((r) => r[k] >= x); return o; }, lt(k, x) { f.push((r) => r[k] < x); return o; },
      single() { one = 2; return o; }, maybeSingle() { one = 1; return o; },
      insert(x) { op = 'ins'; v = x; return o; }, upsert(x) { op = 'ups'; v = x; return o; }, update(x) { op = 'upd'; v = x; return o; }, delete() { op = 'del'; return o; },
      then(a, b) { return run().then(a, b); }
    };
    async function run() {
      const val = copy(v); await wait(); if (down()) return NET;
      D.calls.push([t, op, val]);
      const rows = DB[t], hit = (r) => visible(t, r) && f.every((g) => g(r)); let res;
      if (op === 'ins' || op === 'ups') {
        if ('household_id' in val && !mine().includes(val.household_id)) return { data: null, status: 403, error: { code: '42501', message: 'row-level security' } };
        const k = t === 'spross_push_subs' ? 'endpoint' : 'id', old = rows.find((r) => r[k] === val[k]);
        if (old && op === 'ins') return { data: null, status: 409, error: { code: '23505', message: 'duplicate key' } };
        if (old) res = [Object.assign(old, val)]; else { const n = { ...(t === 'spross_items' ? itemBase() : {}), ...val }; rows.push(n); res = [n]; }
      } else if (op === 'upd') { res = rows.filter(hit); res.forEach((r) => { Object.assign(r, val); if (r.tree_id && r.status !== 'fertig' && t === 'spross_items') r.tree_id = null; }); }
      else if (op === 'del') { res = rows.filter(hit); DB[t] = rows.filter((r) => !res.includes(r)); }
      else res = rows.filter(hit);
      if (op !== 'select') D.save();
      const count = cnt ? res.length : null;
      res = [...res].sort((a, b) => { for (const [c, d] of ord) { if (a[c] < b[c]) return -d; if (a[c] > b[c]) return d; } return 0; });
      if (rng) res = res.slice(rng[0], rng[1] + 1);
      res = res.slice(0, D.maxRows);
      if (one === 2 && res.length !== 1) return { data: null, status: 406, error: { code: 'PGRST116', message: 'no rows' } };
      return { data: copy(one ? res[0] : res), count, error: null, status: 200 };
    }
    return o;
  }
  /* wie spross_history in supabase/migrations */
  function history(before) {
    const ls = DB.spross_logs.filter((l) => visible('spross_logs', l) && +new Date(l.logged_at) < +new Date(before));
    const day = (x) => new Date(x).toLocaleDateString('sv-SE'), days = {}, kinds = {}, g = {};
    let points = 0, minutes = 0, last = null;
    for (const l of [...ls].sort((a, b) => (a.logged_at < b.logged_at ? -1 : 1))) {
      points += l.points || 0; minutes += l.minutes || 0; last = l.logged_at; days[day(l.logged_at)] = (days[day(l.logged_at)] || 0) + 1;
      const k = kinds[l.kind] || (kinds[l.kind] = { n: 0, pts: 0, min: 0 }); k.n++; k.pts += l.points || 0; k.min += l.minutes || 0;
      const key = l.item_id || 'frei:' + l.title.trim().toLowerCase();
      const e = g[key] || (g[key] = { key, item_id: l.item_id || null, title: l.title, emoji: l.emoji, n: 0, pts: 0, min: 0, sess: 0, first: l.logged_at, last: l.logged_at });
      e.n++; e.pts += l.points || 0; e.min += l.minutes || 0; e.sess += l.minutes ? 1 : 0; e.last = l.logged_at; e.title = l.title; e.emoji = l.emoji;
    }
    return { points, count: ls.length, minutes, last, days, kinds, groups: Object.values(g) };
  }
  const rpcs = {
    spross_ensure_household() {
      const u = me(); if (!u) return null; const m = DB.spross_members.find((x) => x.user_id === u.id); if (m) return m.household_id;
      const id = crypto.randomUUID(); DB.spross_households.push({ id, invite_code: id.slice(0, 6).toUpperCase() }); DB.spross_members.push({ household_id: id, user_id: u.id, display_name: null }); D.save(); return id;
    },
    spross_hidden_points: () => DB.spross_logs.filter((l) => l.private && l.user_id !== me()?.id && mine().includes(l.household_id)).reduce((s, l) => s + l.points, 0),
    spross_history: (a) => history(a.p_before),
    // wie in supabase/migrations/…_wald.sql
    spross_forest: (a) => ({
      base: DB.spross_logs.filter((l) => l.tree_id && mine().includes(l.household_id) && (l.logged_at < a.p_before || (l.private && l.user_id !== me()?.id))).reduce((s, l) => s + l.points, 0),
      trees: (DB.spross_trees || []).filter((t) => mine().includes(t.household_id))
    }),
    spross_plant() {
      const h = mine()[0], ls = DB.spross_logs.filter((l) => l.household_id === h && !l.tree_id), points = ls.reduce((s, l) => s + l.points, 0);
      if (points < 3600) throw new Error('Der Baum ist noch nicht ausgewachsen');
      const id = crypto.randomUUID(), started_at = ls.reduce((m, l) => (l.logged_at < m ? l.logged_at : m), ls[0].logged_at);
      (DB.spross_trees = DB.spross_trees || []).push({ id, household_id: h, started_at, finished_at: new Date().toISOString(), points });
      ls.forEach((l) => { l.tree_id = id; });
      DB.spross_items.filter((i) => i.household_id === h && !i.tree_id && i.kind === 'projekt' && i.status === 'fertig').forEach((i) => { i.tree_id = id; });
      D.save(); return id;
    },
    spross_unplant() {
      const t = (DB.spross_trees || []).filter((x) => mine().includes(x.household_id)).pop();
      if (!t || Date.now() - new Date(t.finished_at) > 7 * 864e5) throw new Error('Zurückholen geht nur eine Woche lang');
      DB.spross_trees = DB.spross_trees.filter((x) => x !== t); [...DB.spross_logs, ...DB.spross_items].forEach((x) => { if (x.tree_id === t.id) x.tree_id = null; }); D.save();
    }
  };
  const session = (u) => { const s = { user: { id: u.id, email: u.email } }; localStorage.setItem(AUTH, JSON.stringify(s)); return { data: { user: s.user, session: s }, error: null }; };
  D.client = {
    from,
    async rpc(n, a) { await wait(); if (down()) return NET; D.calls.push(['rpc', n, copy(a)]); if (rpcs[n]) { try { return { data: rpcs[n](a || {}), error: null }; } catch (e) { return { data: null, error: { code: 'P0001', message: e.message } }; } } return { data: null, error: { code: 'P0001', message: 'Code nicht gefunden' } }; },
    functions: { invoke: async () => ({ data: {}, error: null }) },
    auth: {
      getSession: async () => ({ data: { session: me() ? { user: me() } : null }, error: null }),
      async signUp({ email }) {
        await wait(); if (down()) return NET; D.calls.push(['auth', 'signUp']);
        if (!/^[^@\s]+@[^@\s]+\.\w+$/.test(email)) return { data: {}, error: { code: 'validation_failed', message: 'Unable to validate email address: invalid format' } };
        if (DB.users.some((u) => u.email === email)) return { data: {}, error: { code: 'user_already_exists', message: 'User already registered' } };
        const u = { id: crypto.randomUUID(), email }; DB.users.push(u); D.save(); return session(u); // Passwort wird in der Vorschau nie gespeichert
      },
      async signInWithPassword({ email }) { await wait(); if (down()) return { data: {}, error: { message: 'Failed to fetch' } }; const u = DB.users.find((x) => x.email === email); return u ? session(u) : { data: {}, error: { message: 'Invalid login credentials' } }; },
      signOut: async () => { if (down()) return { error: { message: 'Failed to fetch' } }; localStorage.removeItem(AUTH); return { error: null }; }
    }
  };
})();
