'use strict';
// Shared by the browser and the deterministic, two-device sync tests.
(function (root) {
  const uid = () => crypto.randomUUID();
  const strings = list => Array.isArray(list) && list.every(x => typeof x === 'string');
  const id = x => typeof x === 'string' && x.length > 0;
  const fail = code => { throw new Error(code); };

  function validate(db, demoIds = []) {
    if (!db || !Array.isArray(db.jobs) || !Array.isArray(db.cubes) || !Array.isArray(db.trash) ||
        !strings(db.cfg?.categories) || typeof db.cfg.cities !== 'string' || typeof db.cfg.companies !== 'string')
      fail('invalid');
    const jobs = new Set(demoIds);
    for (const j of db.jobs) {
      if (!id(j?.id) || jobs.has(j.id) || !Array.isArray(j.types) ||
          !j.types.every(n => Number.isInteger(n) && n >= 0 && n < 5) ||
          (j.labels && !strings(j.labels)) || typeof j.title !== 'string') fail('invalid');
      jobs.add(j.id);
    }
    const faces = list => strings(list) && list.every(key => jobs.has(key));
    const colors = n => Number.isInteger(n) && n >= 0 && n < 9;
    for (const c of [...db.cubes, ...db.trash]) {
      if (!id(c?.id) || typeof c.name !== 'string' || !Array.isArray(c.faces) || c.faces.length < 6 ||
          !c.faces.every(faces) || !Array.isArray(c.colors) || c.colors.length !== c.faces.length ||
          !c.colors.every(colors) || (c.layout && (!strings(c.layout) || c.layout.length !== c.faces.length)) ||
          (c.stash && (!Array.isArray(c.stash) || c.stash.some(pair => !Array.isArray(pair) ||
            !faces(pair[1]?.ids) || !strings(pair[1]?.removed) || !colors(pair[1]?.color))))) fail('invalid');
    }
    if (new Set(db.cubes.map(c => c.id)).size !== db.cubes.length) fail('invalid');
    return db;
  }

  // Keep the primary layout and filters. Any differing copy gets a fresh ID;
  // carry its references along, including hidden faces and recycled cubes.
  function combine(primary, secondary) {
    const result = structuredClone(primary);
    const extra = structuredClone(secondary);
    const known = new Map(result.jobs.map(j => [j.id, j]));
    const remap = new Map();
    for (const job of extra.jobs) {
      const old = known.get(job.id);
      if (old && JSON.stringify(old) === JSON.stringify(job)) continue;
      if (old) {
        remap.set(job.id, uid());
        job.id = remap.get(job.id);
      }
      result.jobs.push(job);
    }
    const mapId = key => remap.get(key) || key;
    const used = new Map([...result.cubes, ...result.trash].map(c => [c.id, c]));
    for (const group of ['cubes', 'trash']) {
      for (const cube of extra[group]) {
        cube.faces = cube.faces.map(face => face.map(mapId));
        for (const [, slot] of cube.stash || []) {
          slot.ids = slot.ids.map(mapId);
          slot.removed = slot.removed.map(mapId);
        }
        const old = used.get(cube.id);
        if (old && result[group].includes(old) && JSON.stringify(old) === JSON.stringify(cube)) continue;
        if (old) {
          cube.id = uid();
          cube.custom = true;
          cube.name += ' · 副本';
        }
        if (group === 'trash') cube.trashId = uid();
        result[group].push(cube);
        used.set(cube.id, cube);
      }
    }
    if (!result.active) result.active = result.cubes[0]?.id || '';
    return result;
  }

  // Import into an untouched monthly placeholder without hiding new jobs in a copy.
  // Preserve renamed, recolored, rearranged, and recycled cubes.
  function importGuest(account, guest) {
    const primary = structuredClone(account);
    if (!account.jobs.length && guest.jobs.length) {
      primary.cubes = primary.cubes.filter(c => {
        const month = /^(\d{4})-(\d{2})$/.exec(c.id);
        if (!month || !guest.cubes.some(g => g.id === c.id && !g.custom)) return true;
        return c.name !== month[1] + ' 年 ' + Number(month[2]) + ' 月' ||
          Object.keys(c).some(key => !['id','name','colors','faces'].includes(key)) ||
          c.faces.length !== 6 || c.faces.some(face => face.length) ||
          c.colors.some((color,i) => i !== color);
      });
    }
    // Reimporting a pre-tracking guest library should not clone every tracked job.
    // If both sides contain distinct notes, keep both versions as usual.
    const known = new Map(primary.jobs.map(j => [j.id, j]));
    const jobs = guest.jobs.map(j => {
      const old = known.get(j.id);
      if (!old?.progress || j.progress) return j;
      const {progress, ...original} = old;
      return JSON.stringify(original) === JSON.stringify(j) ? old : j;
    });
    const next = combine(primary, {...guest, jobs});
    if (!account.jobs.length && guest.jobs.length && guest.cubes.some(c => c.id === guest.active)) {
      const imported = next.cubes.find(c => c.id === guest.active && !primary.cubes.some(p => p.id === c.id));
      if (imported) next.active = imported.id;
    }
    return next;
  }

  // IndexedDB transactions serialize writes from tabs. A stale tab may never
  // overwrite a more recent offline edit, including after sign out.
  async function cache(key) {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('questcube-sync-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('spaces');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    function transaction(write, expected, value) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('spaces', write ? 'readwrite' : 'readonly');
        const store = tx.objectStore('spaces');
        const read = store.get(key);
        let stale = false;
        read.onsuccess = () => {
          if (!write) return;
          if (read.result?.stamp !== expected) {
            stale = true;
            tx.abort();
          } else if (value) store.put(value, key);
          else store.delete(key);
        };
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = () => reject(new Error(stale ? 'stale' : 'storage'));
      });
    }
    return { read: () => transaction(false), write: (stamp, value) => transaction(true, stamp, value),
      close: () => db.close() };
  }

  function api(client, owner) {
    const table = () => client.from('questcube_spaces');
    async function query(builder) {
      const {data, error} = await builder.abortSignal(AbortSignal.timeout(18000)).maybeSingle();
      if (error) {
        if (error.code === '23505') return null; // simultaneous first writes
        if (error.code === '23514') fail('invalid');
        if (['42501', 'PGRST205', '42P01'].includes(error.code)) fail('config');
        fail('network');
      }
      return data;
    }
    return {
      read: full => query(table().select('version,updated_at' + (full ? ',payload' : '')).eq('owner', owner)),
      write(base, version, payload) {
        const op = base
          ? table().update({version, payload}).eq('owner', owner).eq('version', base)
          : table().insert({owner, version, payload});
        return query(op.select('version,updated_at'));
      },
    };
  }

  class Space {
    constructor({disk, remote, check, apply, canApply, status}) {
      Object.assign(this, {disk, remote, check, apply, canApply, status});
      this.queue = Promise.resolve();
      this.edits = 0;
    }
    async open() {
      this.row = await this.disk.read();
      if (this.row) this.check(JSON.parse(this.row.payload));
      return this.row;
    }
    set(row) {
      const expected = this.row?.stamp;
      this.row = {...row, stamp: uid()};
      const next = this.row;
      this.queue = this.queue.then(() => this.disk.write(expected, next));
      this.queue.catch(e => {
        this.blocked = e.message === 'stale' ? 'stale' : 'storage';
        if (!this.closed) this.status(this.blocked);
      });
      return this.queue;
    }
    edit(db, base = this.row?.base || null) {
      const payload = JSON.stringify(db);
      if (this.row?.payload === payload && this.row.base === base) return this.queue;
      this.edits++;
      this.status(this.conflict ? 'conflict' : 'pending');
      return this.set({...this.row, base, payload, dirty: true, edit: uid()});
    }
    async refresh(remote) {
      if (this.closed) return;
      if (!remote) {
        if (this.row) fail('missing');
        return this.status('first');
      }
      const data = this.check(JSON.parse(remote.payload));
      if (this.row?.dirty) {
        this.conflict = remote;
        return this.status('conflict');
      }
      if (!this.canApply()) return this.status('waiting');
      // Install synchronously before awaiting disk so a new user edit cannot
      // be acknowledged under the wrong revision.
      const saved = this.set({base: remote.version, payload: remote.payload,
        confirmed: remote.updated_at, dirty: false});
      this.apply(data);
      await saved;
    }
    async run() {
      await this.queue;
      if (this.closed || this.conflict) return;
      if (!this.row?.dirty) {
        const row = await this.remote.read(!this.row);
        if (this.closed || this.row?.dirty) return;
        if (!this.row) return this.refresh(row);
        if (row?.version !== this.row.base) return this.refresh(await this.remote.read(true));
        return;
      }
      // Record the attempted version before sending. If the response is
      // lost, a later retry can recognize our own commit (even after reload).
      if (this.row.attempt) {
        const head = await this.remote.read(false);
        if (this.closed) return;
        const {version, edit} = this.row.attempt;
        if (head?.version === version) {
          await this.ack(head, edit);
          if (!this.row.dirty || this.closed) return;
        } else if ((head?.version || null) !== this.row.base) {
          return this.refresh(await this.remote.read(true));
        }
      }
      const {base, edit, payload} = this.row;
      this.check(JSON.parse(payload));
      if (new TextEncoder().encode(payload).length > 8388608) fail('large');
      const version = uid();
      await this.set({...this.row, attempt: {version, edit}});
      if (this.closed) return;
      const result = await this.remote.write(base, version, payload);
      if (this.closed) return;
      if (!result) return this.refresh(await this.remote.read(true));
      await this.ack(result, edit);
    }
    ack(head, edit) {
      return this.set({...this.row, base: head.version, confirmed: head.updated_at,
        dirty: this.row.edit !== edit, attempt: null});
    }
    sync() {
      if (this.busy) return this.busy;
      if (this.closed || this.blocked || this.conflict) return Promise.resolve();
      this.busy = this.run().finally(() => { this.busy = null; });
      return this.busy;
    }
    async resolve(choice) {
      const other = this.conflict;
      if (!other || this.busy || this.closed || this.blocked) fail('busy');
      const cloud = this.check(JSON.parse(other.payload));
      const local = JSON.parse(this.row.payload);
      const next = choice === 'cloud' ? cloud : choice === 'both' ? combine(cloud, local) : local;
      this.check(next);
      this.conflict = null;
      const saved = this.set({base: other.version, confirmed: other.updated_at, payload: JSON.stringify(next),
        edit: uid(), dirty: choice !== 'cloud'});
      this.apply(next);
      await saved;
    }
    async close(erase = false) {
      this.closed = true;
      try {
        await this.queue;
        if (erase && this.row) await this.disk.write(this.row.stamp, null);
      } finally {
        this.disk.close();
      }
    }
  }

  const exported = {Space, validate, combine, importGuest, cache, api};
  if (typeof module === 'object') module.exports = exported;
  else root.QuestCloud = exported;
})(globalThis);
