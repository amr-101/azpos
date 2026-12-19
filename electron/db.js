// AZPOS storage: one SQLite file (azpos.db) holding every record and every uploaded image.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

class Store {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
        updated_at INTEGER NOT NULL, PRIMARY KEY (col, id));
      CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, mime TEXT, data BLOB NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
      INSERT OR IGNORE INTO meta VALUES ('schema', '1');`);
    this.q = {
      all: this.db.prepare('SELECT col, data FROM docs'),
      put: this.db.prepare('INSERT INTO docs (col,id,data,updated_at) VALUES (?,?,?,?) ON CONFLICT(col,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at'),
      del: this.db.prepare('DELETE FROM docs WHERE col=? AND id=?'),
      clearCol: this.db.prepare('DELETE FROM docs WHERE col=?'),
      files: this.db.prepare('SELECT id, mime, data FROM files'),
      putFile: this.db.prepare('INSERT OR REPLACE INTO files (id,mime,data,created_at) VALUES (?,?,?,?)'),
      delFile: this.db.prepare('DELETE FROM files WHERE id=?'),
    };
  }
  loadAll() {
    const cols = {};
    for (const r of this.q.all.iterate()) (cols[r.col] ||= []).push(JSON.parse(r.data));
    const files = {};
    for (const f of this.q.files.iterate()) files[f.id] = `data:${f.mime};base64,${f.data.toString('base64')}`;
    return { cols, files };
  }
  // ops: [{op:'put',col,docs:[...]}, {op:'del',col,ids:[...]}, {op:'replace',col,docs:[...]}] — applied in ONE transaction
  apply(ops) {
    const now = Date.now();
    this.db.transaction(() => {
      for (const o of ops) {
        if (o.op === 'replace') this.q.clearCol.run(o.col);
        if (o.op === 'put' || o.op === 'replace') for (const d of o.docs) this.q.put.run(o.col, String(d.id), JSON.stringify(d), now);
        if (o.op === 'del') for (const id of o.ids) this.q.del.run(o.col, String(id));
      }
    })();
    return true;
  }
  putFile(id, dataURL) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(dataURL || '');
    if (!m) throw new Error('bad file');
    this.q.putFile.run(id, m[1], Buffer.from(m[2], 'base64'), Date.now());
    return true;
  }
  delFile(id) { this.q.delFile.run(id); return true; }
  async backup(dest) { await this.db.backup(dest); return dest; }
  close() { try { this.db.close(); } catch (e) {} }
}
module.exports = { Store };
