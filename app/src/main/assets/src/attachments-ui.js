import {
  addAttachment,
  removeAttachment,
  attachmentBlob,
  attachmentMime,
  normalizeAttachments,
  attachmentTargetProblem,
  attachmentUsage,
  ATTACHMENT_LIMITS,
} from './attachments.js?v=1.0.110';
import { localIso, SHIFT_TYPES } from './data.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
const kb = (n) => Math.ceil(n / 1024) + ' kB';
async function base64Blob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(Error('Soubor nelze přečíst.'));
    reader.readAsDataURL(blob);
  });
}
export async function prepareAttachmentFile(file) {
  if (!file || file.size <= 0) throw Error('Vyberte neprázdný PDF dokument nebo obrázek.');
  // Read the signature before decoding large images. Do not accept HTML/SVG.
  if (file.size > 15 * 1024 * 1024) throw Error('Vstupní fotografie smí mít nejvýše 15 MB.');
  const mime = attachmentMime(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!mime) throw Error('Podporovány jsou PDF, JPG, PNG a WebP.');
  let blob = file,
    name = file.name || 'priloha';
  if (mime.startsWith('image/')) {
    const url = URL.createObjectURL(file),
      image = new Image();
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(Error('Obrázek nelze načíst.'));
        image.src = url;
      });
      if (!image.width || !image.height || image.width * image.height > 45000000)
        throw Error('Rozměry obrázku jsou příliš velké.');
      const canvas = document.createElement('canvas');
      let scale = Math.min(1, 1600 / Math.max(image.width, image.height));
      for (let attempt = 0; attempt < 4; attempt++) {
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        blob = await new Promise((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(Error('Obrázek nelze zmenšit.'))),
            'image/jpeg',
            0.82 - attempt * 0.08,
          ),
        );
        if (blob.size <= 180 * 1024) break;
        scale *= 0.75;
      }
      name = name.replace(/\.[^.]+$/, '') + '.jpg';
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (blob.size > ATTACHMENT_LIMITS.file)
    throw Error('Soubor je větší než 256 kB. U PDF vyberte menší soubor.');
  return {
    name,
    mime: blob.type === 'image/jpeg' ? 'image/jpeg' : mime,
    base64: await base64Blob(blob),
  };
}
export function setupAttachments({
  getState,
  getPeriod,
  getDay = () => '',
  saveAttachments,
  exportFile,
}) {
  const dialog = el('dialog');
  dialog.id = 'attachmentsDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Přílohy a potvrzení</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>PDF a fotografie jsou součástí dat a JSON zálohy aplikace. Fotografie se zmenší. Limit je 256 kB na soubor a 512 kB celkem.</p><form id="attachmentForm"><div class="form-grid"><label>Připojit k<select name="kind"><option value="shift">Směně</option><option value="request">Žádosti pro den</option></select></label><label id="attachmentShiftLabel">Směna<select name="shiftId"></select></label><label id="attachmentDateLabel" hidden>Den žádosti<input type="date" name="date"></label><label id="attachmentRequestLabel" hidden>Název žádosti<input name="label" maxlength="120" placeholder="Např. schválená dovolená"></label><label class="wide">Dokument nebo fotografie<input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"></label></div><button type="submit" class="primary">Připojit přílohu</button></form><p id="attachmentStatus" role="status"></p><p id="attachmentUsage" class="tariff-hint"></p><div id="attachmentList"></div><div id="attachmentPreview"></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  let objectURL = null,
    focusTarget = null;
  function clearPreview() {
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = null;
    $('attachmentPreview').replaceChildren();
  }
  dialog.addEventListener('close', clearPreview);
  const form = $('attachmentForm');
  const target = () =>
    form.elements.kind.value === 'shift'
      ? { kind: 'shift', shiftId: form.elements.shiftId.value }
      : {
          kind: 'request',
          date: form.elements.date.value,
          label: form.elements.label.value.trim(),
        };
  function toggle() {
    const request = form.elements.kind.value === 'request';
    $('attachmentShiftLabel').hidden = request;
    $('attachmentDateLabel').hidden = $('attachmentRequestLabel').hidden = !request;
    form.elements.shiftId.required = !request;
    form.elements.date.required = form.elements.label.required = request;
    clearPreview();
  }
  form.elements.kind.onchange = toggle;
  function status(message) {
    $('attachmentStatus').textContent = message;
  }
  function button(root, text, fn) {
    const b = el('button', text, 'outline');
    b.type = 'button';
    b.style.margin = '5px 5px 5px 0';
    b.onclick = fn;
    root.append(b);
    return b;
  }
  async function deliver(item, mode) {
    try {
      if (mode !== 'save' && window.SmenyAssistant?.deliverAttachment) {
        window.SmenyAssistant.deliverAttachment(
          item.base64,
          item.name,
          item.mime,
          mode === 'share',
        );
        return;
      }
      const blob = attachmentBlob(item);
      if (mode === 'share') {
        const file = new File([blob], item.name, { type: item.mime });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: item.name });
          return;
        }
      }
      if (mode === 'view' && item.mime.startsWith('image/')) {
        clearPreview();
        objectURL = URL.createObjectURL(blob);
        const image = el('img');
        image.src = objectURL;
        image.alt = item.name;
        image.style.cssText = 'max-width:100%;height:auto;border-radius:12px';
        $('attachmentPreview').append(image);
        return;
      }
      if (mode === 'view' && item.mime === 'application/pdf') {
        clearPreview();
        objectURL = URL.createObjectURL(blob);
        const link = el('a', 'Otevřít PDF v nové kartě');
        link.href = objectURL;
        link.target = '_blank';
        link.rel = 'noopener';
        $('attachmentPreview').append(link);
        return;
      }
      exportFile?.(item.base64, item.name, item.mime);
      status('Soubor připraven k uložení.');
    } catch (error) {
      status(error.name === 'AbortError' ? 'Sdílení zrušeno.' : error.message);
    }
  }
  function describe(item) {
    const t = item.target;
    if (t.kind === 'request') return t.date + ' · žádost: ' + t.label;
    const shift = getState().shifts.find((s) => s.id === t.shiftId);
    return shift
      ? `${shift.date} · ${SHIFT_TYPES[shift.type] || 'směna'}`
      : 'Původní směna již není v evidenci';
  }
  function render() {
    clearPreview();
    const list = $('attachmentList');
    list.replaceChildren();
    const state = getState(),
      usage = attachmentUsage(state);
    $('attachmentUsage').textContent =
      `Uloženo ${usage.count} příloh · ${kb(usage.bytes)} / ${kb(ATTACHMENT_LIMITS.total)}. Pro zachování čitelnosti zkontrolujte zmenšené fotografie.`;
    const all = normalizeAttachments(state.documentAttachments),
      items = focusTarget
        ? all.filter(
            (item) =>
              item.target.kind === focusTarget.kind &&
              (focusTarget.kind === 'shift'
                ? item.target.shiftId === focusTarget.shiftId
                : item.target.date === focusTarget.date),
          )
        : all;
    if (!items.length)
      list.append(
        el(
          'p',
          focusTarget
            ? 'K tomuto záznamu zatím není příloha.'
            : 'Zatím nejsou uložené žádné přílohy.',
        ),
      );
    for (const item of items) {
      const row = el('section', '', 'planner-card');
      row.append(el('strong', item.name), el('p', describe(item) + ' · ' + kb(item.size)));
      button(row, 'Zobrazit', () => deliver(item, 'view'));
      button(row, 'Uložit kopii', () => deliver(item, 'save'));
      button(row, 'Sdílet…', () => deliver(item, 'share'));
      const remove = button(row, 'Odstranit', () => {
        remove.hidden = true;
        const prompt = el('p', 'Opravdu odstranit tuto přílohu?');
        const confirm = button(row, 'Ano, odstranit', () => {
            try {
              const next = removeAttachment(getState(), item.id);
              if (saveAttachments(next, 'Odstranění přílohy') !== false) {
                status('Příloha odstraněna.');
                render();
              }
            } catch (error) {
              status(error.message);
            }
          }),
          cancel = button(row, 'Ponechat', () => {
            prompt.remove();
            confirm.remove();
            cancel.remove();
            remove.hidden = false;
          });
        row.append(prompt);
      });
      const orphan =
        item.target.kind === 'shift' && !state.shifts.some((s) => s.id === item.target.shiftId);
      const problem = orphan ? '' : attachmentTargetProblem(state, item.target);
      remove.disabled = Boolean(problem);
      remove.title = problem;
      list.append(row);
    }
    if (focusTarget)
      button(list, 'Zobrazit všechny přílohy', () => {
        focusTarget = null;
        render();
      });
  }
  function open(context) {
    focusTarget = context || null;
    form.reset();
    const state = getState();
    form.elements.shiftId.replaceChildren();
    for (const s of [...state.shifts].sort((a, b) => b.date.localeCompare(a.date)))
      form.elements.shiftId.add(
        new Option(`${s.date} · ${SHIFT_TYPES[s.type] || 'směna'} · ${s.start || ''}`, s.id),
      );
    form.elements.date.value = context?.date || getDay() || getPeriod() + '-01';
    if (context?.kind === 'request') {
      form.elements.kind.value = 'request';
      form.elements.label.value = context.label || 'Žádost';
    } else if (context?.shiftId) form.elements.shiftId.value = context.shiftId;
    status('');
    toggle();
    render();
    dialog.showModal();
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type=submit]');
    submit.disabled = true;
    const chosen = target();
    try {
      const problem = attachmentTargetProblem(getState(), chosen);
      if (problem) throw Error(problem);
      status('Připravuji přílohu…');
      const document = await prepareAttachmentFile(form.elements.file.files[0]);
      const id =
        globalThis.crypto?.randomUUID?.() ||
        'document-' + Date.now() + '-' + Math.random().toString(16).slice(2);
      const next = addAttachment(getState(), document, chosen, id);
      if (saveAttachments(next, 'Připojení přílohy') !== false) {
        form.elements.file.value = '';
        status('Příloha uložena včetně obsahu do dat aplikace.');
        render();
      }
    } catch (error) {
      status(error.message);
    } finally {
      submit.disabled = false;
    }
  };
  const menu = $('calendarActionItems');
  if (menu) button(menu, 'Přílohy a potvrzení', () => open()).id = 'openCalendarAttachments';
  const mainMenu = $('menuPanel');
  if (mainMenu) button(mainMenu, 'Přílohy a potvrzení', () => open());
  const summary = $('shiftSummaryDialog');
  if (summary) {
    const b = button(
      summary.querySelector('.editor-advanced') || summary.querySelector('.dialog-body'),
      'Přílohy k této směně',
      () => {
        const shiftId = summary.dataset.shiftId;
        summary.close();
        open({ kind: 'shift', shiftId });
      },
    );
    b.id = 'shiftAttachments';
  }
  const day = $('dayDialog');
  if (day)
    button(day.querySelector('.dialog-body'), 'Přílohy a žádosti pro tento den', () => {
      const date = getDay() || localIso();
      day.close();
      open({ kind: 'request', date, label: 'Žádost' });
    });
  return { open, render };
}
