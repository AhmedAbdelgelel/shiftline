export type Role = 'employee' | 'manager' | 'admin';

export type Identity = {
  id: string;
  role: Role;
  token: string;
};

export type Profile = {
  id: string;
  name: string;
  role: Role;
  weekly_target_hours: number;
  avatar_path: string | null;
};

export type Shift = {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled: boolean;
};

export type Entry = {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: 'pending' | 'approved' | 'corrected';
  corrected_by: string | null;
  correction_note: string | null;
};

export type Break = {
  id: string;
  time_entry_id: string;
  start_at: string;
  end_at: string | null;
};

export type Rule = {
  id: number;
  min_work_minutes: number;
  required_break_minutes: number;
};

export type Tables = {
  profiles: Profile;
  shifts: Shift;
  time_entries: Entry;
  breaks: Break;
  break_rules: Rule;
};

export type Table = keyof Tables;

export interface Tx {
  read<K extends Table>(table: K, by?: Partial<Tables[K]>): Promise<Tables[K][]>;
  write<K extends Table>(table: K, row: Tables[K]): Promise<void>;
}

export interface Database {
  with<T>(user: Identity, mutate: boolean, work: (tx: Tx) => Promise<T>): Promise<T>;
}

export type Session = {
  accessToken: string;
  expiresAt: number;
  refreshToken?: string;
};

export interface Auth {
  register(name: string, email: string, password: string): Promise<{ requiresConfirmation: boolean }>;
  login(email: string, password: string): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  forgot(email: string): Promise<void>;
  verify(token: string): Promise<Identity>;
}

export interface Storage {
  avatar(path: string, user: Identity): Promise<string>;
  export(csv: string, user: Identity): Promise<void>;
}

export class Failure extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export function ensure<T>(value: T, code: number, message: string): asserts value {
  if (!value) {
    throw new Failure(code, message);
  }
}
