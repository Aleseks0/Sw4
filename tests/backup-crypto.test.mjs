import assert from 'node:assert/strict';
import {
  encryptBackup,
  decryptBackup,
  isEncryptedBackup,
  BackupPasswordError,
} from '../app/src/main/assets/src/backup-crypto.js';

const plain = JSON.stringify({
  format: 'cz.smeny.backup',
  shifts: [{ date: '2026-01-05', type: 'day', note: 'Žluťoučký kůň ✓' }],
  settings: {},
});
// Few iterations keep the test fast; the format accepts anything above the minimum.
const fast = 100000;
const pw = 'správné heslo 123';
const sealed = await encryptBackup(plain, pw, fast);
assert.ok(isEncryptedBackup(sealed));
assert.ok(!isEncryptedBackup(plain));
assert.ok(!sealed.includes('Žluť') && !sealed.includes('2026-01-05'));
assert.equal(await decryptBackup(sealed, pw), plain);
// A different Unicode form of the same password is accepted.
assert.equal(await decryptBackup(sealed, pw.normalize('NFD')), plain);
await assert.rejects(decryptBackup(sealed, 'špatné heslo 123'), BackupPasswordError);
// Each export uses a fresh salt and nonce.
const again = await encryptBackup(plain, pw, fast);
assert.notEqual(JSON.parse(again).salt, JSON.parse(sealed).salt);
assert.notEqual(JSON.parse(again).data, JSON.parse(sealed).data);
// Tampering with ciphertext or authenticated header is detected.
const edit = (field, change) =>
  JSON.stringify({ ...JSON.parse(sealed), [field]: change(JSON.parse(sealed)[field]) });
const mutate = (b) => (b[0] === 'A' ? 'B' : 'A') + b.slice(1);
await assert.rejects(decryptBackup(edit('data', mutate), pw), BackupPasswordError);
await assert.rejects(decryptBackup(edit('iterations', (n) => n + 1), pw), BackupPasswordError);
// Hostile parameters are refused before any key derivation.
await assert.rejects(decryptBackup(edit('iterations', () => 2 ** 31), 'x'), /nelze načíst/);
await assert.rejects(decryptBackup(edit('salt', () => '!!'), 'x'), /poškozená/);
await assert.rejects(encryptBackup(plain, 'krátké', fast), /alespoň 8/);
await assert.rejects(decryptBackup(plain, 'x'), /není šifrovaná/);
console.log('backup-crypto OK');
