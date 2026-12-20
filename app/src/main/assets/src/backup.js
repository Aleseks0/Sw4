export function parseBackup(text) {
  if (
    !String(text)
      .replace(/^\uFEFF/, '')
      .trim()
  )
    throw Error(
      'Vybraný soubor se načetl bez obsahu. Stáhněte zálohu do telefonu a vyberte ji znovu. Původní data nebyla změněna.',
    );
  let data;
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    throw Error(
      'Soubor neobsahuje platnou JSON zálohu. Vyberte exportovanou zálohu Směny (.json).',
    );
  }
  if (
    !data ||
    !Array.isArray(data.shifts) ||
    !data.settings ||
    typeof data.settings !== 'object' ||
    Array.isArray(data.settings)
  )
    throw Error('Soubor není platná záloha aplikace Směny.');
  if (
    data.shifts.some(
      (s) => !s || typeof s !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date || ''),
    )
  )
    throw Error('Záloha obsahuje neplatné údaje směn. Původní data nebyla změněna.');
  return data;
}
export async function readBackupText(file) {
  if (!file) throw Error('Nebyl vybrán soubor zálohy.');
  if (file.size > 16 * 1024 * 1024) throw Error('Soubor zálohy je příliš velký (maximum 16 MB).');
  return typeof file.text === 'function'
      ? await file.text()
      : await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () =>
            reject(
              Error(
                'Soubor se nepodařilo přečíst. Stáhněte ho z Disku do telefonu a vyberte znovu.',
              ),
            );
          reader.readAsText(file);
        });
}
export async function readBackup(file) {
  return parseBackup(await readBackupText(file));
}
