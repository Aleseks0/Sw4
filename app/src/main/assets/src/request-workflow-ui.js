import {
  requestWorkflowRows,
  REQUEST_STATUSES,
  setRequestStatus,
} from './request-workflow.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text || '';
    if (cls) n.className = cls;
    return n;
  };
export function setupRequestWorkflow({
  getState,
  getPeriod,
  saveStatuses,
  openRequest,
  openBatch,
  openAttachments,
}) {
  const dialog = el('dialog');
  dialog.id = 'requestWorkflowDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Moje žádosti</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Stav označujete ručně podle skutečného vyřízení. Změna stavu nemění plán směn.</p><div class="form-grid"><label>Období<select id="requestWorkflowPeriod"><option value="month">Zobrazený měsíc</option><option value="all">Všechny měsíce</option></select></label><label>Stav<select id="requestWorkflowFilter"><option value="all">Všechny stavy</option></select></label></div><button type="button" class="outline" id="workflowBatchRequests">Žádosti měsíce · PDF a podpis</button><div id="requestWorkflowRows"></div><p id="requestWorkflowStatus" role="status"></p></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  for (const [key, label] of Object.entries(REQUEST_STATUSES))
    $('requestWorkflowFilter').add(new Option(label, key));
  $('workflowBatchRequests').onclick = () => {
    dialog.close();
    openBatch();
  };
  function render() {
    const root = $('requestWorkflowRows');
    root.replaceChildren();
    const rows = requestWorkflowRows(
      getState(),
      $('requestWorkflowPeriod').value === 'all' ? null : getPeriod(),
    ).filter(
      (r) =>
        $('requestWorkflowFilter').value === 'all' || r.status === $('requestWorkflowFilter').value,
    );
    for (const row of rows) {
      const r = row.request,
        card = el('section', '', 'planned-request-card'),
        title = { vacation: 'Dovolená', compensatory: 'Náhradní volno', recovery: 'Regenerace' }[
          r.kind
        ];
      card.append(
        el('strong', title),
        el('p', `${r.from}${r.to === r.from ? '' : ' – ' + r.to} · ${r.count} směn · ${r.hours} h`),
      );
      if (row.changed)
        card.append(
          el(
            'p',
            'Původní plán byl změněn nebo smazán. Tento stav patří ke starší žádosti.',
            'tariff-hint',
          ),
        );
      const label = el('label', 'Stav žádosti'),
        select = el('select');
      select.setAttribute('aria-label', 'Stav žádosti ' + r.from);
      for (const [key, text] of Object.entries(REQUEST_STATUSES)) select.add(new Option(text, key));
      select.value = row.status;
      label.append(select);
      const details = el('details'),
        summary = el('summary', 'Poznámka a přílohy'),
        noteLabel = el('label', 'Poznámka'),
        note = el('textarea');
      note.maxLength = 500;
      note.rows = 2;
      note.value = row.note;
      noteLabel.append(note);
      details.append(summary, noteLabel);
      const save = el('button', 'Uložit stav', 'outline');
      save.type = 'button';
      save.onclick = () => {
        try {
          const next = setRequestStatus(getState(), r, select.value, note.value);
          if (saveStatuses(next)) {
            $('requestWorkflowStatus').textContent = 'Stav žádosti uložen.';
            render();
          }
        } catch (e) {
          $('requestWorkflowStatus').textContent = e.message;
        }
      };
      card.append(label, save, details);
      const attachment = el('button', 'Přílohy k žádosti', 'outline');
      attachment.type = 'button';
      attachment.onclick = () => {
        dialog.close();
        openAttachments({ kind: 'request', date: r.from, label: `${title} ${r.from}–${r.to}` });
      };
      details.append(attachment);
      if (!row.changed) {
        const pdf = el('button', 'Otevřít žádost · PDF / tisk', 'primary');
        pdf.type = 'button';
        pdf.onclick = () => {
          dialog.close();
          window.smenyRequestDraft = {
            kind: r.kind,
            from: r.from,
            to: r.to,
            count: r.count,
            hours: r.hours,
          };
          openRequest();
        };
        card.append(pdf);
      }
      root.append(card);
    }
    if (!rows.length)
      root.append(
        el('p', 'Pro tento výběr nejsou evidované žádosti. Naplánujte volno nebo změňte filtr.'),
      );
  }
  $('requestWorkflowPeriod').onchange = $('requestWorkflowFilter').onchange = render;
  return {
    open() {
      $('requestWorkflowStatus').textContent = '';
      render();
      dialog.showModal();
    },
  };
}
