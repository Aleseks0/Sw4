import { openSignaturePad } from './signature-pad.js?v=1.0.110';
import { plannedRequestGroups } from './request-groups.js?v=1.0.110';
import { drawDocumentRequest, requestSigningDate } from './document-requests.js?v=1.0.110';
import { canvasPDF } from './schedule-export.js?v=1.0.110';
import { normalizeUserProfile, unitLabel } from './user-profile.js?v=1.0.110';

const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const requestKey = (request) =>
  JSON.stringify([
    request.kind,
    request.from,
    request.to,
    request.count,
    request.hours,
    request.ids,
  ]);
export function setupPlannedRequests({ getState, getPeriod, openRequests }) {
  const dialog = el('dialog');
  dialog.id = 'plannedRequestsDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Žádosti z plánu</h2><button class="close" type="button" aria-label="Zavřít">×</button></header><div class="planned-request-list"></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const launch = el('button', 'Žádosti z naplánovaného volna', 'outline');
  launch.type = 'button';
  launch.id = 'openPlannedRequests';
  document.getElementById('calendarActionItems').append(launch);
  let session = 0;
  dialog.addEventListener('close', () => {
    session++;
    dialog.querySelector('.planned-request-list').replaceChildren();
  });
  window.smenyOfferPlannedRequests = () => launch.click();
  launch.onclick = () => {
    const token = ++session,
      period = getPeriod(),
      entries = plannedRequestGroups(getState().shifts, period),
      signatures = new Map(),
      profile = normalizeUserProfile(getState().userProfile, getState());
    const fingerprint = () =>
        JSON.stringify([
          plannedRequestGroups(getState().shifts, period),
          normalizeUserProfile(getState().userProfile, getState()),
        ]),
      original = fingerprint();
    const out = dialog.querySelector('.planned-request-list');
    out.replaceChildren();
    const active = () => token === session && dialog.open;
    const check = () => {
      if (!active()) throw Error('Příprava žádostí byla zavřena.');
      if (fingerprint() !== original)
        throw Error('Plán nebo profil se změnil. Otevřete žádosti znovu.');
    };
    const status = el('p', '', 'planned-request-status');
    status.id = 'plannedRequestsStatus';
    status.setAttribute('role', 'status');
    const dateLabel = el('label', 'Datum podpisu pro všechny žádosti'),
      signingDate = el('input');
    signingDate.id = 'plannedRequestsSigningDate';
    signingDate.type = 'date';
    signingDate.required = true;
    signingDate.value = new Date().toLocaleDateString('sv-SE');
    dateLabel.append(signingDate);
    const tools = el('div', '', 'planned-request-actions'),
      rows = el('div', '', 'planned-request-rows'),
      preview = el('div', '', 'planned-request-preview'),
      exports = el('div', '', 'planned-request-actions');
    exports.id = 'plannedRequestExports';
    exports.hidden = true;
    function button(parent, text, fn, cls = 'outline', id) {
      const b = el('button', text, cls);
      b.type = 'button';
      if (id) b.id = id;
      b.onclick = fn;
      parent.append(b);
      return b;
    }
    const labels = { vacation: 'Dovolená', compensatory: 'Náhradní volno', recovery: 'Regenerace' },
      signButtons = new Map();
    let revision = 0,
      prepared = null,
      busy = false;
    function invalidate() {
      revision++;
      prepared = null;
      exports.hidden = true;
      preview.replaceChildren();
      prepare.disabled = false;
      for (const [key, b] of signButtons)
        b.textContent = signatures.has(key) ? 'Podepsáno · upravit podpis' : 'Podepsat tuto žádost';
      clearAll.disabled = !signatures.size;
      status.textContent = `Podepsáno ${signatures.size} z ${entries.length} žádostí. Připravte PDF s vybraným datem a aktuálními podpisy.`;
    }
    async function sign(all, request) {
      try {
        check();
        const image = await openSignaturePad({ batch: all, count: entries.length });
        if (!image || !active()) return;
        check();
        if (all) for (const entry of entries) signatures.set(requestKey(entry), image);
        else signatures.set(requestKey(request), image);
        invalidate();
      } catch (error) {
        if (active()) status.textContent = error.message;
      }
    }
    button(tools, 'Podepsat všechny žádosti', () => sign(true), 'primary', 'signAllRequests');
    const clearAll = button(
      tools,
      'Odstranit všechny podpisy',
      () => {
        signatures.clear();
        invalidate();
      },
      'outline',
      'clearAllRequestSignatures',
    );
    clearAll.disabled = true;
    for (const request of entries) {
      const key = requestKey(request),
        card = el('section', '', 'planned-request-card');
      button(
        card,
        `${request.from}${request.to !== request.from ? '–' + request.to : ''} · ${labels[request.kind]} · ${request.count} směn · ${request.hours} h`,
        () => {
          try {
            check();
            window.smenyRequestDraft = {
              kind: request.kind,
              from: request.from,
              to: request.to,
              count: request.count,
              hours: request.hours,
              signatureCanvas: signatures.get(key),
              signingDate: signingDate.value,
            };
            dialog.close();
            openRequests();
          } catch (error) {
            status.textContent = error.message;
          }
        },
        'outline planned-request-open',
      );
      signButtons.set(
        key,
        button(
          card,
          'Podepsat tuto žádost',
          () => sign(false, request),
          'outline planned-request-sign',
        ),
      );
      rows.append(card);
    }
    const prepare = button(
      out,
      'Připravit PDF · 4 žádosti na A4',
      async () => {
        if (busy) return;
        busy = true;
        prepare.disabled = true;
        const preparingRevision = revision;
        exports.hidden = true;
        prepared = null;
        preview.replaceChildren();
        try {
          check();
          requestSigningDate(signingDate.value);
          if (!signingDate.value) throw Error('Vyberte datum podpisu.');
          if (!profile.name) throw Error('Nejprve vyplňte jméno v profilu.');
          status.textContent = 'Připravuji PDF s aktuálními podpisy…';
          const sheet = document.createElement('canvas');
          sheet.width = 2960;
          sheet.height = 2100 * Math.ceil(entries.length / 4);
          sheet.dataset.pdfPagePixels = '2100';
          const ctx = sheet.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, sheet.width, sheet.height);
          for (const [i, request] of entries.entries()) {
            const form = await drawDocumentRequest({
              kind: request.kind,
              name: profile.name,
              personalNumber: profile.personalNumber,
              unit: unitLabel(profile),
              from: request.from,
              to: request.to,
              shiftCount: request.count,
              requestedHours: request.hours,
              signatureCanvas: signatures.get(requestKey(request)),
              signingDate: signingDate.value,
            });
            check();
            if (preparingRevision !== revision)
              throw Error('Podpisy se změnily. Připravte PDF znovu.');
            ctx.drawImage(form, (i % 2) * 1480, Math.floor(i / 2) * 1050, 1480, 1050);
          }
          const bytes = canvasPDF(sheet, { pdfWidth: 841.89, pdfHeight: 595.276, margin: 0 });
          let binary = '';
          for (let i = 0; i < bytes.length; i += 8192)
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          prepared = { encoded: btoa(binary), bytes, revision: preparingRevision };
          for (let y = 0; y < sheet.height; y += 2100) {
            const page = document.createElement('canvas');
            page.width = 2960;
            page.height = 2100;
            page.getContext('2d').drawImage(sheet, 0, y, 2960, 2100, 0, 0, 2960, 2100);
            const image = el('img');
            image.src = page.toDataURL('image/png');
            image.alt = 'Náhled listu A4 s aktuálními podpisy';
            preview.append(image);
          }
          exports.hidden = false;
          status.textContent = `PDF připraveno · podepsáno ${signatures.size} z ${entries.length} žádostí. Zkontrolujte podpisy v náhledu.`;
        } catch (error) {
          if (active()) status.textContent = error.message;
        } finally {
          busy = false;
          if (active()) prepare.disabled = false;
        }
      },
      'primary',
      'preparePlannedRequests',
    );
    for (const [mode, title] of [
      ['save', 'Uložit PDF'],
      ['share', 'Odeslat / sdílet PDF'],
      ['print', 'Vytisknout'],
    ])
      button(exports, title, () => {
        try {
          check();
          if (!prepared || prepared.revision !== revision)
            throw Error('Připravte PDF s vybraným datem a aktuálními podpisy.');
          const { encoded, bytes } = prepared;
          if (mode === 'print' && window.SmenyAssistant?.printRequestPDF)
            window.SmenyAssistant.printRequestPDF(encoded);
          else if (mode === 'share' && window.SmenyAssistant?.shareRequestPDF) {
            window.SmenyAssistant.setRequestRecipient?.(profile.requestEmail);
            window.SmenyAssistant.shareRequestPDF(encoded);
          } else if (window.SmenyBackup?.exportFileBase64)
            window.SmenyBackup.exportFileBase64(
              encoded,
              'zadosti-' + period + '.pdf',
              'application/pdf',
            );
          else {
            const link = el('a');
            link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            link.download = 'zadosti-' + period + '.pdf';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 10000);
          }
        } catch (error) {
          status.textContent = error.message;
        }
      });
    signingDate.addEventListener('input', invalidate);
    if (entries.length) {
      out.prepend(dateLabel, tools, rows, status);
      out.append(preview, exports);
      status.textContent =
        'Podepište jednou všechny žádosti nebo každou zvlášť. Podpisy platí jen pro tuto otevřenou sadu.';
    } else {
      out.replaceChildren(
        el('p', 'V tomto měsíci není naplánovaná dovolená, náhradní volno ani regenerace.'),
      );
    }
    dialog.showModal();
  };
}
