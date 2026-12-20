import { PAYSLIP_FIELDS } from './productivity.js?v=1.0.110';
import { parsePayslipPhotoText } from './payslip-photo.js?v=1.0.110';
let libraryPromise;
function loadOCR() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!libraryPromise)
    libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/src/vendor/ocr/tesseract.min.js';
      script.onload = () =>
        window.Tesseract ? resolve(window.Tesseract) : reject(Error('OCR nelze spustit.'));
      script.onerror = () => {
        libraryPromise = null;
        reject(Error('Chybí místní soubory rozpoznávání. Aktualizujte aplikaci.'));
      };
      document.head.append(script);
    });
  return libraryPromise;
}
export async function recognizePayslipCanvas(
  canvas,
  { onProgress = () => {}, registerWorker = () => {} } = {},
) {
  const Tesseract = await loadOCR(),
    base = new URL('/src/vendor/ocr/', location.href).href;
  const worker = await Tesseract.createWorker('ces', 1, {
    workerPath: base + 'worker.min.js',
    corePath: base + 'tesseract-core-lstm.wasm.js',
    langPath: base,
    gzip: false,
    cacheMethod: 'none',
    workerBlobURL: false,
    logger: (message) => onProgress(message),
  });
  registerWorker(worker);
  try {
    await worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '6' });
    const { data } = await worker.recognize(canvas);
    return { text: data.text, confidence: data.confidence };
  } finally {
    await worker.terminate();
  }
}
export function setupPayslipPhoto({ getState, getPeriod, onConfirm }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'payslipPhotoDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Páska z fotografie</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Vyberte ostrou fotografii nebo obrázek pásky. Rozpoznávání probíhá přímo v zařízení bez odeslání fotografie. Výsledek je pouze návrh; před uložením zkontrolujte částky.</p><label>Měsíc pásky<input type="month" id="photoPayslipPeriod" required></label><label>Fotografie pásky<input type="file" id="photoPayslipFile" accept="image/jpeg,image/png,image/webp,image/bmp"></label><canvas id="photoPayslipPreview" hidden aria-label="Náhled fotografie"></canvas><div class="actions"><button type="button" class="primary" id="recognizePayslip" disabled>Rozpoznat částky</button><button type="button" class="outline" id="cancelPayslipOCR" hidden>Zastavit rozpoznávání</button></div><p id="photoPayslipStatus" role="status"></p><details id="photoPayslipText"><summary>Vložit nebo opravit text pásky</summary><textarea id="photoPayslipRaw" rows="9" maxlength="100000"></textarea><button type="button" class="outline" id="parsePayslipText">Načíst návrhy z textu</button></details><form id="photoPayslipReview" hidden><p>Opravte hodnoty podle fotografie. Zaškrtněte jen položky, které chcete použít. Ostatní uložené částky zůstanou zachované.</p><label class="check"><input type="checkbox" id="useMP"> MP Praha pro tento měsíc · noc 20 %, české svátky automaticky, zaokrouhlit vyplacený tarif nahoru</label><label class="check"><input type="checkbox" id="useAverages"> Převzít vybrané průměry pro výpočet tohoto měsíce</label><div id="photoPayslipFields"></div><label class="check"><input id="confirmPhotoPayslipReview" type="checkbox" required> Zkontroloval/a jsem vybrané částky podle pásky.</label><button class="primary">Použít vybrané částky</button></form></div>';
  document.body.append(dialog);
  const $ = (id) => document.getElementById(id),
    canvas = $('photoPayslipPreview');
  let activeWorker = null,
    job = 0,
    loaded = false,
    busy = false;
  function setBusy(value) {
    busy = value;
    $('photoPayslipFile').disabled = value;
    $('recognizePayslip').disabled = value || !loaded;
    $('cancelPayslipOCR').hidden = !value;
  }
  function stop() {
    job++;
    if (activeWorker) {
      activeWorker.terminate();
      activeWorker = null;
    }
    setBusy(false);
  }
  function clearReview() {
    $('photoPayslipText').open = false;
    $('photoPayslipReview').hidden = true;
    $('photoPayslipRaw').value = '';
    $('photoPayslipFields').replaceChildren();
    $('confirmPhotoPayslipReview').checked = false;
  }
  function close() {
    stop();
    loaded = false;
    canvas.width = 0;
    canvas.height = 0;
    canvas.hidden = true;
    $('photoPayslipFile').value = '';
    clearReview();
  }
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('close', close);
  $('cancelPayslipOCR').onclick = () => {
    stop();
    $('photoPayslipStatus').textContent = 'Rozpoznávání zastaveno. Můžete je spustit znovu.';
  };
  $('photoPayslipFile').onchange = async () => {
    stop();
    clearReview();
    loaded = false;
    canvas.hidden = true;
    $('recognizePayslip').disabled = true;
    const file = $('photoPayslipFile').files[0];
    if (!file) return;
    const token = job;
    try {
      if (file.size > 15 * 1024 * 1024) throw Error('Vyberte obrázek do 15 MB.');
      if (!/^image\/(jpeg|png|webp|bmp)$/.test(file.type))
        throw Error('Vyberte fotografii JPG, PNG, WebP nebo BMP.');
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (token !== job) {
        bitmap.close();
        return;
      }
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 50000000) {
        bitmap.close();
        throw Error('Obrázek je příliš velký nebo neplatný.');
      }
      const scale = Math.min(2, 2600 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      canvas.hidden = false;
      loaded = true;
      $('recognizePayslip').disabled = false;
      $('photoPayslipStatus').textContent = 'Fotografie načtena. Spusťte rozpoznávání.';
    } catch (error) {
      $('photoPayslipStatus').textContent = error.message;
    }
  };
  function review() {
    const parsed = parsePayslipPhotoText($('photoPayslipRaw').value);
    $('photoPayslipFields').replaceChildren();
    $('confirmPhotoPayslipReview').checked = false;
    if (parsed.period) $('photoPayslipPeriod').value=parsed.period;
    $('useMP').checked = getState().salaryHistory?.[$('photoPayslipPeriod').value]?.mpPrague ?? Boolean(parsed.mp);
    $('useAverages').checked = Boolean(parsed.values.averageHourly || parsed.values.sicknessAverage);
    for (const [key, label, unit='Kč'] of PAYSLIP_FIELDS) {
      if (key === 'indispositionPay' && parsed.values[key] == null) continue;
      const row = document.createElement('div');
      row.className = 'photo-payslip-row';
      const select = document.createElement('label');
      select.className = 'check';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'use-' + key;
      checkbox.checked = Boolean(parsed.mp && parsed.values[key]!=null);
      select.append(checkbox, document.createTextNode(label+' ('+unit+')'));
      const input = document.createElement('input');
      input.type = 'number';
      input.min = 0;
      input.max = 10000000;
      input.step = '.01';
      input.name = key;
      input.setAttribute('aria-label', label + ' ('+unit+')');
      input.value = parsed.values[key] ?? '';
      input.oninput = () => {
        $('confirmPhotoPayslipReview').checked = false;
      };
      row.append(select, input);
      if (parsed.sources[key]) {
        const hint = document.createElement('small');
        hint.textContent = 'Text: ' + parsed.sources[key];
        row.append(hint);
      }
      $('photoPayslipFields').append(row);
    }
    $('photoPayslipReview').hidden = false;
    const count = Object.keys(parsed.values).length;
    $('photoPayslipStatus').textContent =
      (parsed.mp ? 'MP Praha · '+(parsed.period || 'ověřte měsíc')+' · '+parsed.warnings.join(' ')+' ' : '')+
      `Návrhy: ${count} položek. Zaškrtněte pouze ověřené částky.${parsed.ambiguous.length ? ' Opakované rozdílné položky nebyly automaticky vyplněny.' : ''}`;
  }
  $('parsePayslipText').onclick = review;
  $('recognizePayslip').onclick = async () => {
    if (busy || !loaded) return;
    clearReview();
    setBusy(true);
    const token = ++job;
    $('photoPayslipStatus').textContent = 'Připravuji místní rozpoznávání…';
    try {
      const result = await recognizePayslipCanvas(canvas, {
        registerWorker: (worker) => {
          if (token !== job) worker.terminate();
          else activeWorker = worker;
        },
        onProgress: (message) => {
          if (token === job) {
            const labels = {
              'loading tesseract core': 'Načítám rozpoznávání',
              'initializing tesseract': 'Spouštím rozpoznávání',
              'loading language traineddata': 'Načítám češtinu',
              'initializing api': 'Připravuji češtinu',
              'recognizing text': 'Rozpoznávám text',
            };
            $('photoPayslipStatus').textContent =
              (labels[message.status] || 'Zpracovávám fotografii') +
              ' ' +
              Math.round((message.progress || 0) * 100) +
              ' %';
          }
        },
      });
      if (token !== job) return;
      $('photoPayslipRaw').value = result.text;
      $('photoPayslipText').hidden = false;
      review();
      if (result.confidence < 60)
        $('photoPayslipStatus').textContent +=
          ' Nízká jistota rozpoznání: zkontrolujte každou číslici nebo použijte ostřejší fotografii.';
    } catch (error) {
      if (token === job)
        $('photoPayslipStatus').textContent =
          'Fotografii se nepodařilo rozpoznat. Zkuste ostřejší obrázek nebo zadejte částky ručně v porovnání pásky.';
    } finally {
      if (token === job) {
        activeWorker = null;
        setBusy(false);
      }
    }
  };
  $('photoPayslipReview').onsubmit = (event) => {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    try {
      const period = $('photoPayslipPeriod').value;
      if (!/^\d{4}-\d{2}$/.test(period)) throw Error('Vyberte měsíc pásky.');
      if (!Array.from(document.querySelectorAll('#salaryYear option')).some(o=>o.value===period.slice(0,4))) throw Error('Ověřte rok pásky nebo nejprve vyberte rok ve Výplatě.');
      if (getState().closedMonths?.[period])
        throw Error('Měsíc je uzavřený. Nejprve jej odemkněte.');
      const values = {};
      for (const [key] of PAYSLIP_FIELDS)
        if (event.target.elements['use-' + key]?.checked) {
          const input = event.target.elements[key],
            value = Number(input.value);
          if (input.value === '' || !Number.isFinite(value) || value < 0 || value > 10000000)
            throw Error('Vyplňte platnou částku u každé zaškrtnuté položky.');
          values[key] = value;
        }
      if (!Object.keys(values).length) throw Error('Zaškrtněte alespoň jednu ověřenou položku.');
      if (onConfirm(period, values, $('useAverages').checked, $('useMP').checked) !== false) {
        dialog.close();
      }
    } catch (error) {
      $('photoPayslipStatus').textContent = error.message;
    }
  };
  function open(period = getPeriod()) {
    close();
    $('photoPayslipPeriod').value = period;
    $('photoPayslipStatus').textContent =
      'Fotografie se neukládá do evidence ani do zálohy. Vybrané částky se zapíší až po vašem potvrzení.';
    dialog.showModal();
  }
  return { open };
}
