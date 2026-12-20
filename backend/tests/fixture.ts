import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app';
import { Auth, Database, Failure, FilterOf, Identity, Role, Tables, Table, Tx, ensure } from '../src/model';
import { defaultRule } from '../src/attendance';
import { cairoDay, moveDay } from '../src/time';
import { cairoInstant } from '../../shared/client';

type Data = { [K in Table]: Tables[K][] };

export const employee = '10000000-0000-4000-8000-000000000001';
export const other = '10000000-0000-4000-8000-000000000002';
export const manager = '10000000-0000-4000-8000-000000000003';
export const adminUser = '10000000-0000-4000-8000-000000000005';
export const demoPassword = 'Test-Pass-123!';
export const sampleShift = '10000000-0000-4000-8000-000000000004';

export function fixture(reference?: string, seed?: (data: Data) => void) {
  let at = reference ?? new Date().toISOString();
  const tokens = new Map<string, Identity>();
  const refreshes = new Map<string, { id: string; role: Role }>();
  const exports: string[] = [];
  const emails = new Map<string, { id: string; role: Role; password: string }>();

  const users = [
    [employee, 'Ahmed Mohamed', 'employee@waqt.example.com', 'employee'],
    [other, 'Nour Ahmed', 'other@waqt.example.com', 'employee'],
    [manager, 'Mariam Nabil', 'manager@waqt.example.com', 'manager'],
    [adminUser, 'Karim Admin', 'admin@waqt.example.com', 'admin'],
  ] as const;
  users.forEach(([id, , email, role]) => emails.set(email, { id, role, password: demoPassword }));

  const date = cairoDay(at);
  const dayBefore = moveDay(date, -1);
  let data: Data = {
    profiles: users.map(([id, name, , role]) => ({
      id,
      name,
      role,
      weekly_target_hours: 40,
      avatar_path: null,
    })),
    shifts: [
      {
        id: sampleShift,
        user_id: employee,
        planned_start: cairoInstant(date, '09:00'),
        planned_end: cairoInstant(date, '17:00'),
        location: 'Maadi',
        cancelled: false,
      },
    ],
    time_entries: [
      {
        id: randomUUID(),
        user_id: other,
        shift_id: null,
        clock_in: dayBefore + 'T09:00:00Z',
        clock_out: dayBefore + 'T17:00:00Z',
        status: 'pending',
        corrected_by: null,
        correction_note: null,
      },
    ],
    time_entry_audits: [],
    breaks: [],
    break_rules: [defaultRule],
  };
  seed?.(data);

  const auth: Auth = {
    async register(name, email, password) {
      ensure(!emails.has(email), 409, 'Account already exists');
      const id = randomUUID();
      emails.set(email, { id, role: 'employee', password });
      data.profiles.push({ id, name, role: 'employee', weekly_target_hours: 40, avatar_path: null });
      return { requiresConfirmation: true };
    },
    async login(email, password) {
      const v = emails.get(email);
      ensure(v && v.password === password, 401, 'Invalid credentials');
      const token = randomUUID();
      const refreshToken = randomUUID();
      tokens.set(token, { id: v.id, role: v.role, token });
      refreshes.set(refreshToken, { id: v.id, role: v.role });
      return { accessToken: token, refreshToken, expiresAt: Math.floor(Date.now() / 1000) + 3600 };
    },
    async refresh(refreshToken) {
      const r = refreshes.get(refreshToken);
      ensure(r, 401, 'Your session is invalid or has expired. Please sign in again.');
      refreshes.delete(refreshToken);
      const token = randomUUID();
      const nextRefresh = randomUUID();
      tokens.set(token, { id: r.id, role: r.role, token });
      refreshes.set(nextRefresh, r);
      return { accessToken: token, refreshToken: nextRefresh, expiresAt: Math.floor(Date.now() / 1000) + 3600 };
    },
    async logout(accessToken) {
      tokens.delete(accessToken);
    },
    async forgot() {},
    async verify(token) {
      const u = tokens.get(token);
      if (!u) throw new Failure(401, 'Invalid session');
      return u;
    },
  };

  let queue: Promise<unknown> = Promise.resolve();
  const locks: string[] = [];
  const db: Database = {
    async with(user, mutate, work, lockKey) {
      async function transaction() {
        const snap = structuredClone(data);
        if (mutate && lockKey !== null) {
          locks.push(lockKey ?? user.id);
        }
        const visible = (table: Table, row: Tables[Table]) => {
          if (user.role !== 'employee' || table === 'break_rules') return true;
          if (table === 'profiles') return row.id === user.id;
          if ('user_id' in row) return row.user_id === user.id;
          if (table === 'breaks' && 'time_entry_id' in row) {
            return snap.time_entries.some((e) => e.user_id === user.id && e.id === row.time_entry_id);
          }
          if (table === 'time_entry_audits' && 'time_entry_id' in row) {
            return snap.time_entries.some((e) => e.user_id === user.id && e.id === row.time_entry_id);
          }
          return false;
        };
        const matches = <K extends Table>(row: Tables[K], by: FilterOf<Tables[K]>) =>
          Object.entries(by).every(([k, v]) => {
            const actual = row[k as keyof Tables[K]];
            return Array.isArray(v) ? v.includes(actual as never) : actual === v;
          });
        const tx: Tx = {
          async read<K extends Table>(table: K, by: FilterOf<Tables[K]> = {}) {
            return (snap[table] as Tables[K][]).filter((r) => visible(table, r) && matches(r, by));
          },
          async write<K extends Table>(table: K, row: Tables[K]) {
            ensure(mutate && visible(table, row), 403, 'Forbidden write');
            const rows = snap[table] as Tables[K][];
            const i = rows.findIndex((r) => r.id === row.id);
            if (i < 0) rows.push(row);
            else rows[i] = row;
          },
          async lock(key: string) {
            if (mutate) locks.push(key);
          },
        };
        const result = await work(tx);
        if (mutate) data = snap;
        return result;
      }
      if (!mutate) {
        await queue;
        return transaction();
      }
      const result = queue.then(transaction);
      queue = result.catch(() => {});
      return result;
    },
  };

  const app = buildApp({
    auth,
    db,
    now: () => at,
    origin: 'http://localhost:5173',
    storage: {
      async avatar(p) {
        return 'https://storage.example.test/' + p;
      },
      async export(csv) {
        exports.push(csv);
      },
    },
  });

  return {
    app,
    auth,
    locks,
    data: () => data,
    advance(minutes: number) {
      at = new Date(Date.parse(at) + minutes * 60000).toISOString();
    },
    expireAccessTokens() {
      tokens.clear();
    },
    exports,
  };
}
