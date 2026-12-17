import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { supabase } from './supabase';
import { cairoDay, moveDay } from './time';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name}`);
  }
  return value;
}

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const key = serviceKey || anonKey;
if (!key) {
  throw new Error('Set SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY');
}

const supabaseUrl = requireEnv('SUPABASE_URL');
const { auth, request } = supabase({ url: supabaseUrl, key, resetRedirect: '' });
const pool = new Pool({ connectionString: requireEnv('DATABASE_URL') });

const roster = [
  'Ahmed Mohamed',
  'Nour Ahmed',
  'Omar Sherif',
  'Laila Hassan',
  'Salma Ali',
  'Mariam Nabil',
];

const avatarPng = Buffer.from(
  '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',
  'base64',
);

const emails = roster.map((_, index) => {
  if (index === 5) return 'manager@waqt.example.com';
  if (index === 0) return 'employee@waqt.example.com';
  return `staff${index}@waqt.example.com`;
});

async function main() {
  const password = requireEnv('SEED_PASSWORD');
  if (password.length < 8) {
    throw new Error('Use a seed password of at least 8 characters');
  }

  const users = new Map<string, string>();
  if (serviceKey) {
    for (let page = 1; ; page++) {
      const batch = await request<{ users: { email: string; id: string }[] }>(
        `/auth/v1/admin/users?per_page=100&page=${page}`,
      );
      for (const user of batch.users) {
        users.set(user.email, user.id);
      }
      if (batch.users.length < 100) {
        break;
      }
    }
  }

  const today = cairoDay(new Date());
  for (const [index, name] of roster.entries()) {
    const role = index === 5 ? 'manager' : 'employee';
    let userId: string;
    let uploadToken = serviceKey;

    if (serviceKey) {
      const existing = users.get(emails[index]);
      const body = { email: emails[index], password, email_confirm: true, user_metadata: { name }, app_metadata: { role } };
      const user = await request<{ id: string }>(`/auth/v1/admin/users${existing ? `/${existing}` : ''}`, {
        method: existing ? 'PUT' : 'POST',
        body,
      });
      userId = user.id;
    } else {
      const session = await auth.login(emails[index], password);
      uploadToken = session.accessToken;
      const verified = await auth.verify(uploadToken);
      userId = verified.id;
    }

    await pool.query('UPDATE public.profiles SET role=$1,name=$2 WHERE id=$3', [role, name, userId]);
    const avatar = `${userId}/avatar.png`;
    await fetch(`${supabaseUrl}/storage/v1/object/avatars/${avatar}`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${uploadToken}`,
        'Content-Type': 'image/png',
        'x-upsert': 'true',
      },
      body: avatarPng,
    }).then((response) => {
      if (!response.ok) {
        throw new Error(`Avatar upload failed: ${response.status}`);
      }
    });
    await pool.query('UPDATE public.profiles SET avatar_path=$1 WHERE id=$2', [avatar, userId]);

    if (role === 'manager') {
      continue;
    }

    for (let offset = -14; offset <= 13; offset++) {
      const date = moveDay(today, offset);
      const location = ['Maadi', 'Nasr City', 'Fifth Settlement'][index % 3];
      if ((offset + index) % 7 === 0 && offset !== 0) {
        continue;
      }

      const conn = await pool.connect();
      try {
        await conn.query('BEGIN');
        const shiftResult = await conn.query(
          "INSERT INTO public.shifts(id,user_id,planned_start,planned_end,location) VALUES ($1,$2,($3::date + time '09:00') AT TIME ZONE 'Africa/Cairo',($3::date + time '17:00') AT TIME ZONE 'Africa/Cairo',$4) ON CONFLICT DO NOTHING RETURNING id,planned_start,planned_end",
          [randomUUID(), userId, date, location],
        );
        if (offset < 0 && shiftResult.rowCount) {
          const clockInTime = new Date(+shiftResult.rows[0].planned_start + (offset % 3 === 0 ? 12 : 0) * 60000);
          const clockOutTime = new Date(+shiftResult.rows[0].planned_end + (offset % 4 === 0 ? 80 : 0) * 60000);
          const entryId = randomUUID();
          await conn.query(
            'INSERT INTO public.time_entries (id,user_id,shift_id,clock_in,clock_out,status) VALUES ($1,$2,$3,$4,$5,$6)',
            [entryId, userId, shiftResult.rows[0].id, clockInTime, clockOutTime, offset > -3 ? 'pending' : 'approved'],
          );
          await conn.query('INSERT INTO public.breaks(time_entry_id,start_at,end_at) VALUES ($1,$2,$3)', [
            entryId,
            new Date(+clockInTime + 3 * 3600000),
            new Date(+clockInTime + 3.5 * 3600000),
          ]);
        }
        await conn.query('COMMIT');
      } catch (error) {
        await conn.query('ROLLBACK');
        throw error;
      } finally {
        conn.release();
      }
    }
  }

  console.log('Seeded', emails[0], emails[5]);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
