/**
 * Adapter D1 untuk pengembangan lokal: implementasi API D1 di atas node:sqlite
 * supaya Functions di folder `functions/api` bisa berjalan di Vite dev server
 * tanpa wrangler. Dipakai hanya saat `vite dev`, bukan untuk produksi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Database, D1PreparedStatement } from './vouchers';

function normalizeArgs(args: unknown[]): SQLInputValue[] {
  return args.map((arg) => {
    if (arg === undefined || arg === null) return null;
    if (typeof arg === 'boolean') return arg ? 1 : 0;
    if (arg instanceof Date) return arg.getTime();
    if (typeof arg === 'object') return JSON.stringify(arg);
    return arg as SQLInputValue;
  });
}

function runMigrations(db: DatabaseSync, migrationsDir: string) {
  db.exec('CREATE TABLE IF NOT EXISTS _dev_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const applied = new Set(
    db.prepare('SELECT name FROM _dev_migrations').all().map((row: any) => String(row.name)),
  );
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    if (file === '0001_add_daily_hours.sql') {
      const columns = db.prepare('PRAGMA table_info(store_settings)').all() as Array<{ name: string }>;
      if (columns.some((column) => column.name === 'daily_hours_json')) {
        db.prepare('INSERT OR IGNORE INTO _dev_migrations (name, applied_at) VALUES (?, ?)').run(file, Date.now());
        continue;
      }
    }
    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.prepare('INSERT OR IGNORE INTO _dev_migrations (name, applied_at) VALUES (?, ?)').run(file, Date.now());
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw new Error(`Gagal menerapkan migrasi ${file}: ${(error as Error).message}`);
    }
  }
}

class DevStatement implements D1PreparedStatement {
  private readonly db: DatabaseSync;
  private readonly sql: string;
  private readonly args: SQLInputValue[];

  constructor(db: DatabaseSync, sql: string, args: unknown[] = []) {
    this.db = db;
    this.sql = sql;
    this.args = normalizeArgs(args);
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new DevStatement(this.db, this.sql, values);
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.args) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (column) return (row[column] ?? null) as T | null;
    return { ...row } as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const rows = this.db.prepare(this.sql).all(...this.args) as Array<Record<string, unknown>>;
    return { results: rows.map((row) => ({ ...row })) as T[] };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id?: number } }> {
    const info = this.db.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
  }

  runSync(): { success: boolean; meta: { changes: number; last_row_id?: number } } {
    const info = this.db.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
  }
}

export interface DevD1Handle {
  d1: D1Database;
  db: DatabaseSync;
  dbPath: string;
}

export function createDevD1(projectRoot: string): DevD1Handle {
  const dataDir = path.join(projectRoot, '.vite-data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'dev.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  runMigrations(db, path.join(projectRoot, 'migrations'));

  const d1: D1Database = {
    prepare(sql: string) {
      return new DevStatement(db, sql);
    },
    async batch(statements: D1PreparedStatement[]) {
      const results: Array<{ success: boolean; meta: { changes: number; last_row_id?: number } }> = [];
      db.exec('BEGIN');
      try {
        for (const statement of statements) {
          if (statement instanceof DevStatement) results.push(statement.runSync());
          else results.push(await statement.run());
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return results;
    },
  };

  return { d1, db, dbPath };
}
