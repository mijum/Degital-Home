import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Password hashing for accounts kept in local files. With Supabase, Supabase Auth stores the passwords.
 *
 * The cost is part of each record (`kdf`), so it can be raised later: older records keep working and
 * are replaced at the next login. N=2^15, r=8, p=3 is one of the settings OWASP recommends.
 */
const KEY_LENGTH = 64;
const CURRENT_KDF = 'scrypt:32768:8:3';
/** What records without `kdf` were made with: Node's defaults. */
const FIRST_KDF = 'scrypt:16384:8:1';

export interface PasswordRecord {
  salt: string;
  hash: string;
  kdf?: string;
}

/** `salt` is hashed as it is stored for the admin, and as the bytes it stands for for customers. */
export type SaltEncoding = 'text' | 'hex';

function deriveKey(password: string, salt: string, kdf: string, encoding: SaltEncoding) {
  const [name, N, r, p] = kdf.split(':');
  if (name !== 'scrypt') return Promise.reject(new Error('Unknown password hash.'));
  const options: ScryptOptions = {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  };
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      encoding === 'hex' ? Buffer.from(salt, 'hex') : salt,
      KEY_LENGTH,
      options,
      (error, key) => (error ? reject(error) : resolve(key))
    );
  });
}

export async function hashPassword(
  password: string,
  encoding: SaltEncoding
): Promise<Required<PasswordRecord>> {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, CURRENT_KDF, encoding);
  return { salt, hash: key.toString('hex'), kdf: CURRENT_KDF };
}

/**
 * Checks a password. `upgrade` is a new record to store when the old one is weaker than today's.
 * It is made at the same time as the check and also for wrong passwords, so the response time does not
 * show which accounts still have an old record.
 */
export async function checkPassword(
  password: string,
  record: PasswordRecord,
  encoding: SaltEncoding
): Promise<{ ok: boolean; upgrade?: Required<PasswordRecord> }> {
  const kdf = record.kdf ?? FIRST_KDF;
  const [key, upgrade] = await Promise.all([
    deriveKey(password, record.salt, kdf, encoding),
    kdf === CURRENT_KDF ? undefined : hashPassword(password, encoding),
  ]);
  const expected = Buffer.from(record.hash, 'hex');
  const ok = key.length === expected.length && timingSafeEqual(key, expected);
  return ok && upgrade ? { ok, upgrade } : { ok };
}
