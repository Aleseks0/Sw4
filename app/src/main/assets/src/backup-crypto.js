// Password-protected backups: PBKDF2-SHA-256 derives an AES-256-GCM key. The
// envelope is plain JSON so that the file can be recognised without a password.
// The header (format, version, iterations) is authenticated as additional data.
export const ENCRYPTED_BACKUP_FORMAT = 'cz.smeny.backup.encrypted';
export const MIN_PASSWORD_LENGTH = 8;
const VERSION = 1;
const ITERATIONS = 600000;
const MIN_ITERATIONS = 100000;
const MAX_ITERATIONS = 5000000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const encoder = new TextEncoder();

export class BackupPasswordError extends Error {
  constructor() {
    super('Heslo nesouhlasí nebo je soubor poškozen. Původní data nebyla změněna.');
    this.name = 'BackupPasswordError';
  }
}

const toBase64 = (bytes) => {
  let result = '';
  for (let i = 0; i < bytes.length; i += 16384)
    result += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(result);
};
const fromBase64 = (text) => {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw Error('bad base64');
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
};
const header = (iterations) => encoder.encode(`${ENCRYPTED_BACKUP_FORMAT}|${VERSION}|${iterations}`);

async function deriveKey(password, salt, iterations, usage) {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(password).normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

function parseEnvelope(text) {
  try {
    const data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    return data && data.format === ENCRYPTED_BACKUP_FORMAT ? data : null;
  } catch {
    return null;
  }
}
export const isEncryptedBackup = (text) => parseEnvelope(text) !== null;

export async function encryptBackup(text, password, iterations = ITERATIONS) {
  if (!globalThis.crypto?.subtle) throw Error('Toto zařízení nepodporuje šifrování.');
  if (String(password).length < MIN_PASSWORD_LENGTH)
    throw Error(`Heslo musí mít alespoň ${MIN_PASSWORD_LENGTH} znaků.`);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES)),
    iv = crypto.getRandomValues(new Uint8Array(IV_BYTES)),
    key = await deriveKey(password, salt, iterations, 'encrypt'),
    cipher = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: header(iterations) },
        key,
        encoder.encode(text),
      ),
    );
  return JSON.stringify({
    format: ENCRYPTED_BACKUP_FORMAT,
    version: VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-256-GCM',
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(cipher),
    exportedAt: new Date().toISOString(),
  });
}

export async function decryptBackup(text, password) {
  const envelope = parseEnvelope(text);
  if (!envelope) throw Error('Soubor není šifrovaná záloha Směny.');
  if (!globalThis.crypto?.subtle) throw Error('Toto zařízení nepodporuje šifrování.');
  let salt, iv, data;
  try {
    salt = fromBase64(envelope.salt);
    iv = fromBase64(envelope.iv);
    data = fromBase64(envelope.data);
  } catch {
    throw Error('Šifrovaná záloha je poškozená. Původní data nebyla změněna.');
  }
  const iterations = envelope.iterations;
  if (
    envelope.version !== VERSION ||
    envelope.kdf !== 'PBKDF2-SHA256' ||
    envelope.cipher !== 'AES-256-GCM' ||
    !Number.isInteger(iterations) ||
    iterations < MIN_ITERATIONS ||
    iterations > MAX_ITERATIONS ||
    salt.length !== SALT_BYTES ||
    iv.length !== IV_BYTES ||
    data.length < 16
  )
    throw Error('Tuto šifrovanou zálohu nelze načíst. Zkuste novější verzi aplikace.');
  try {
    const key = await deriveKey(password, salt, iterations, 'decrypt');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: header(iterations) },
      key,
      data,
    );
    return new TextDecoder('utf-8', { fatal: true }).decode(plain);
  } catch {
    throw new BackupPasswordError();
  }
}
