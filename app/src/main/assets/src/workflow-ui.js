import {
  compensatoryLedger,
  addCompensatoryLink,
  removeCompensatoryLink,
  makeTemplate,
  searchShifts,
  lockedEntry,
  leaveCapacity,
  validDate,
} from './workflow.js?v=1.0.110';
import { SHIFT_TYPES, localIso } from './data.js?v=1.0.110';
import { shiftHours, shiftEnd } from './model.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
export const WORKFLOW_OPTIONS = [
  ['credit', 'Náhradní volno a termíny'],
  ['search', 'Hledat v historii'],
  ['templates', 'Oblíbené směny'],
];
export function setupWorkflow({
  getState,
  persist,
  openShift,
  getPeriod,
  getBackup,
  onBackupSaved,
}) {
  let currentSection = '',
    currentRoot = null,
    backupSynced = '',
    timer;
  const deviceOptions = [
    ['security', 'Zámek aplikace'],
    ['autobackup', 'Automatické zálohy'],
    ['commute', 'Dojíždění'],
  ];
  const deviceDialog = document.createElement('dialog');
  deviceDialog.id = 'workflowSettingsDialog';
  deviceDialog.innerHTML =
    '<div class="dialog-body"><header><h2 id="workflowSettingsTitle"></h2><button type="button" class="close" aria-label="Zavřít">×</button></header><div id="workflowSettingsContent"></div></div>';
  document.body.append(deviceDialog);
  deviceDialog.querySelector('.close').onclick = () => deviceDialog.close();
  deviceDialog.addEventListener('close', () => {
    clearInterval(timer);
    currentSection = '';
    currentRoot = null;
  });
  const deviceSettings = el('section', '', 'backup device-settings');
  deviceSettings.dataset.setupExclude = '';
  deviceSettings.append(el('h2', 'Zabezpečení, zálohy a dojíždění'));
  const deviceActions = el('div', '', 'actions');
  for (const [section, label] of deviceOptions) {
    const button = el('button', label, 'outline');
    button.type = 'button';
    button.id = 'settings-' + section;
    button.onclick = () => {
      clearInterval(timer);
      $('workflowSettingsTitle').textContent = label;
      const root = $('workflowSettingsContent');
      root.replaceChildren();
      show(section, root);
      deviceDialog.showModal();
    };
    deviceActions.append(button);
  }
  deviceSettings.append(deviceActions);
  $('settingsPanel').append(deviceSettings);
  const hint = el('p', '', 'tariff-hint');
  hint.id = 'creditQuickSummary';
  $('overviewPanel').append(hint);
  const templateBox = el('details', '');
  templateBox.innerHTML =
    '<summary>Spravovat oblíbené směny</summary><label>Použít šablonu<select id="shiftTemplateSelect"><option value="">Vyberte šablonu</option></select></label><label>Název nové šablony<input id="shiftTemplateName" maxlength="80" placeholder="Např. ranní služba"></label><button type="button" class="outline" id="saveShiftTemplate">Uložit mezi oblíbené</button><p id="shiftTemplateStatus" role="status"></p>';
  $('shiftEvidenceHint').after(templateBox);
  const favorites = el('div', '', 'favorite-shifts');
  favorites.id = 'favoriteShifts';
  favorites.setAttribute('aria-label', 'Oblíbené směny');
  templateBox.before(favorites);
  function status(root, message) {
    let n = root.querySelector('.workflow-status');
    if (!n) {
      n = el('p', '', 'workflow-status');
      n.setAttribute('role', 'status');
      root.append(n);
    }
    n.textContent = message;
  }
  function run(root, fn) {
    try {
      fn();
    } catch (e) {
      status(root, e.message);
    }
  }
  function applyTemplate(t) {
    if (!Object.keys(SHIFT_TYPES).includes(t.type)) {
      throw Error('Tento starší typ volna již nelze použít pro novou směnu.');
    }
    const f = $('shiftForm');
    for (const key of ['type', 'length', 'start', 'manualEnd', 'note']) {
      const input = f.elements.namedItem(key);
      if (key === 'length' && ![...input.options].some((o) => Number(o.value) === t.length))
        input.add(new Option(t.length + ' h', String(t.length)));
      input.value = t[key] ?? '';
    }
    f.elements.start.dispatchEvent(new Event('input', { bubbles: true }));
    $('shiftTemplateStatus').textContent =
      'Použity časy, typ a poznámka. Datum a ostatní údaje zůstaly podle formuláře.';
  }
  $('shiftTemplateSelect').onchange = () => {
    const t = getState().shiftTemplates.find((t) => t.id === $('shiftTemplateSelect').value);
    if (t) applyTemplate(t);
  };
  $('saveShiftTemplate').onclick = () =>
    run(templateBox, () => {
      const state = getState();
      if (state.shiftTemplates.length >= 100) throw Error('Lze uložit nejvýše 100 šablon.');
      const t = makeTemplate(
        Object.fromEntries(
          ['type', 'length', 'start', 'manualEnd', 'note'].map((key) => [
            key,
            $('shiftForm').elements.namedItem(key).value,
          ]),
        ),
        $('shiftTemplateName').value,
      );
      state.shiftTemplates.push(t);
      persist('Uložení šablony');
      $('shiftTemplateName').value = '';
      $('shiftTemplateStatus').textContent = 'Šablona uložena.';
    });
  function show(section, root) {
    currentSection = section;
    currentRoot = root;
    const state = getState();
    if (section === 'search') {
      root.innerHTML =
        '<h3>Hledat v historii</h3><form id="searchForm" class="settings-grid"><label>Text, poznámka nebo datum<input name="query" type="search" maxlength="200" placeholder="Např. lékař nebo přesčas"></label><label>Od<input name="from" type="date"></label><label>Do<input name="to" type="date"></label><label>Typ<select name="type"><option value="all">Všechny</option><option value="overtime">Jen přesčasy</option></select></label><label>Evidence<select name="mode"><option value="all">Vše</option><option value="actual">Potvrzená skutečnost</option><option value="plan">Nepotvrzený plán</option></select></label><button class="primary">Vyhledat</button></form><div id="searchResults"></div>';
      const f = $('searchForm');
      for (const [k, v] of Object.entries(SHIFT_TYPES)) f.elements.type.add(new Option(v, k));
      let limit = 100;
      function search() {
        const opts = Object.fromEntries(new FormData(f)),
          out = $('searchResults');
        out.replaceChildren();
        if (opts.from && opts.to && opts.to < opts.from) {
          out.textContent = 'Datum Do nesmí předcházet datu Od.';
          return;
        }
        const found = searchShifts(getState().shifts, opts);
        out.append(el('p', `Nalezeno ${found.length} záznamů.`));
        for (const s of found.slice(0, limit)) {
          const b = el(
            'button',
            `${s.date} · ${SHIFT_TYPES[s.type]} · ${s.start || '—'}–${shiftEnd(s)} · ${shiftHours(s)} h${s.actualRecorded ? ' · skutečnost' : ' · plán'}${lockedEntry(state, s) ? ' · uzavřeno' : ''}\n${s.note || ''}`,
            'outline workflow-result',
          );
          b.type = 'button';
          b.onclick = () => {
            $('assistantDialog').close();
            openShift(s, s.date);
          };
          out.append(b);
        }
        if (found.length > limit) {
          const more = el('button', 'Dalších 100', 'outline');
          more.onclick = () => {
            limit += 100;
            search();
          };
          out.append(more);
        }
      }
      f.onsubmit = (e) => {
        e.preventDefault();
        limit = 100;
        search();
      };
      f.elements.query.oninput = () => {
        limit = 100;
        search();
      };
      search();
    }
    if (section === 'templates') {
      root.append(
        el('h3', 'Oblíbené směny'),
        el(
          'p',
          'Oblíbenou směnu uložíte při přidávání v části Spravovat oblíbené směny. Klepnutím ji předvyplníte; před uložením můžete upravit datum a další údaje.',
        ),
      );
      if (!state.shiftTemplates.length) root.append(el('p', 'Zatím nejsou uložené žádné šablony.'));
      for (const t of state.shiftTemplates.filter((t) =>
        Object.keys(SHIFT_TYPES).includes(t.type),
      )) {
        const row = el('div', '', 'workflow-row');
        row.append(
          el('strong', t.name),
          el(
            'p',
            `${SHIFT_TYPES[t.type]} · ${t.start || 'výchozí čas'}${t.manualEnd ? '–' + t.manualEnd : ''} · ${t.length} h · ${t.note}`,
          ),
        );
        const use = el('button', 'Použít na novou směnu', 'primary');
        use.onclick = () => {
          $('assistantDialog').close();
          const today = localIso();
          openShift(null, today.startsWith(getPeriod()) ? today : getPeriod() + '-01');
          applyTemplate(t);
        };
        const remove = el('button', 'Smazat šablonu', 'outline');
        remove.onclick = () => {
          state.shiftTemplates = state.shiftTemplates.filter((s) => s.id !== t.id);
          persist('Smazání šablony');
          refresh();
        };
        row.append(use, remove);
        root.append(row);
      }
    }
    if (section === 'credit') {
      const ledger = compensatoryLedger(state);
      root.append(
        el('h3', `Náhradní volno: zbývá ${ledger.balance} h`),
        el(
          'p',
          'Propojte přesčas označený jako náhradní volno s celým nebo částečným čerpáním. Přiřazení samo nemění směny ani výplatu. Potvrzení poskytnutí se použije při kontrole průměru přesčasů.',
        ),
      );
      root.innerHTML +=
        '<form id="creditForm" class="settings-grid"><label>Přesčas<select name="sourceId" required><option value="">Vyberte přesčas</option></select></label><label>Čerpání volna<select name="leaveId" required><option value="">Vyberte volno</option></select></label><label>Hodin<input name="hours" type="number" min="0.01" step="0.01" required></label><label class="check"><input name="provided" type="checkbox"> Potvrzuji skutečné poskytnutí volna</label><button class="primary">Propojit</button></form><p class="workflow-status" role="status"></p>';
      const f = $('creditForm');
      for (const s of ledger.sources)
        if (!s.locked && s.unassigned > 0)
          f.elements.sourceId.add(
            new Option(`${s.shift.date} · zbývá přiřadit ${s.unassigned} h`, s.shift.id),
          );
      for (const leave of ledger.leaves)
        if (!lockedEntry(state, leave))
          f.elements.leaveId.add(new Option(`${leave.date} · ${leaveCapacity(leave)} h`, leave.id));
      f.onsubmit = (e) => {
        e.preventDefault();
        run(root, () => {
          addCompensatoryLink(state, {
            ...Object.fromEntries(new FormData(f)),
            provided: f.elements.provided.checked,
          });
          persist('Propojení náhradního volna');
          refresh();
        });
      };
      for (const source of ledger.sources) {
        const row = el('div', '', 'workflow-row');
        row.append(
          el(
            'strong',
            `${source.shift.date}: nárok ${source.entitled} h, poskytnuto ${source.provided} h, zbývá ${source.remaining} h`,
          ),
          el(
            'p',
            `Přiřazeno ${source.assigned} h · termín ${source.due}${source.overdue ? ' — po termínu' : source.dueSoon ? ' — termín do 14 dnů' : ''}`,
          ),
        );
        const label = el('label', 'Dohodnutý termín poskytnutí'),
          date = el('input', '');
        date.type = 'date';
        date.value = source.due;
        date.disabled = source.locked;
        label.append(date);
        const save = el('button', 'Uložit termín', 'outline');
        save.disabled = source.locked;
        save.onclick = () =>
          run(root, () => {
            if (lockedEntry(state, source.shift)) throw Error('Měsíc je uzavřený.');
            if (!validDate(date.value) || date.value < source.shift.date)
              throw Error('Zadejte termín po vzniku přesčasu.');
            state.compensatoryDueDates[source.shift.id] = date.value;
            persist('Termín náhradního volna');
            refresh();
          });
        row.append(label, save);
        if (
          source.shift.overtimeLeaveProvided &&
          !ledger.links.some((l) => l.sourceId === source.shift.id)
        ) {
          row.append(el('p', 'Starší potvrzení bez přiřazení konkrétního volna.'));
          const clear = el('button', 'Zrušit starší potvrzení a umožnit propojení', 'outline');
          clear.disabled = source.locked;
          clear.onclick = () => {
            if (lockedEntry(state, source.shift)) return;
            source.shift.overtimeLeaveProvided = false;
            persist('Zrušení staršího potvrzení');
            refresh();
          };
          row.append(clear);
        }
        root.append(row);
      }
      for (const l of ledger.links) {
        const source = state.shifts.find((s) => s.id === l.sourceId),
          leave = state.shifts.find((s) => s.id === l.leaveId),
          row = el('div', '', 'workflow-row');
        row.append(
          el(
            'p',
            `${source?.date || 'Chybějící přesčas'} → ${leave?.date || 'Chybějící volno'}: ${l.hours} h · ${l.provided ? 'poskytnuto' : 'plán čerpání'}`,
          ),
        );
        for (const issue of l.issues) row.append(el('p', '⚠ ' + issue));
        const remove = el('button', 'Zrušit propojení', 'outline');
        remove.disabled = lockedEntry(state, source) || lockedEntry(state, leave);
        remove.onclick = () =>
          run(root, () => {
            removeCompensatoryLink(state, l.id);
            persist('Zrušení propojení volna');
            refresh();
          });
        row.append(remove);
        if (!l.provided && !l.issues.length) {
          const provide = el('button', 'Potvrdit poskytnutí', 'primary');
          provide.disabled = remove.disabled || leave?.date > localIso();
          provide.onclick = () =>
            run(root, () => {
              if (
                lockedEntry(state, source) ||
                lockedEntry(state, leave) ||
                leave.date > localIso()
              )
                throw Error('Toto volno nyní nelze potvrdit.');
              state.compensatoryLinks.find((x) => x.id === l.id).provided = true;
              persist('Poskytnutí propojeného volna');
              refresh();
            });
          row.append(provide);
        }
        root.append(row);
      }
      root.append(
        el(
          'p',
          'Výchozí připomínka je tři měsíce od přesčasu. Termín upravte podle dohody se zaměstnavatelem. Plánované čerpání neznamená skutečné poskytnutí.',
          'tariff-hint',
        ),
      );
    }
    if (section === 'commute') {
      root.innerHTML =
        '<h3>Dojíždění před směnou</h3><form id="commuteForm"><label>Čas na cestu a přípravu (minut)<input name="minutes" type="number" min="0" max="600" required></label><label class="check"><input name="reminder" type="checkbox"> Připomenout také čas odchodu</label><button class="primary">Uložit</button></form><p class="workflow-status" role="status"></p><p class="tariff-hint">Ve widgetu a v Přehledu se zobrazí „Vyrazit v…“. Jde o pevný čas bez dopravních informací. Připomínka odchodu vyžaduje zapnutá upozornění a povolení oznámení v Androidu.</p>';
      const f = $('commuteForm');
      f.elements.minutes.value = state.assistantOptions?.commuteMinutes ?? 0;
      f.elements.reminder.checked = Boolean(state.assistantOptions?.commuteReminder);
      f.onsubmit = (e) => {
        e.preventDefault();
        state.assistantOptions = {
          ...state.assistantOptions,
          commuteMinutes: Number(f.elements.minutes.value),
          commuteReminder: f.elements.reminder.checked,
        };
        persist('Dojíždění');
        status(root, 'Uloženo.');
      };
    }
    if (section === 'security') {
      root.innerHTML =
        '<h3>Zámek aplikace</h3><p>Odemknutí otiskem nebo PINem, heslem či gestem telefonu. Po opuštění aplikace se obsah znovu uzamkne.</p><p id="securityStatus" role="status"></p><div class="actions"><button type="button" id="enableAppLock" class="primary">Zapnout zámek</button><button type="button" id="disableAppLock" class="outline">Vypnout zámek</button></div><p class="tariff-hint">Dostupné v Androidu se zabezpečeným zámkem telefonu. Toto nastavení se nepřenáší zálohou. Zámek chrání otevření aplikace; exportované zálohy a widget mohou údaje zobrazit mimo ni.</p>';
      const bridge = window.SmenyAssistant;
      function update() {
        if (!bridge?.securityStatus) {
          $('securityStatus').textContent = 'Zámek je dostupný v aplikaci pro Android.';
          $('enableAppLock').disabled = $('disableAppLock').disabled = true;
          return;
        }
        try {
          const s = JSON.parse(bridge.securityStatus());
          $('securityStatus').textContent = s.enabled
            ? 'Zámek aplikace zapnut.'
            : s.secure
              ? 'Zámek aplikace vypnut.'
              : 'Nejprve nastavte PIN, heslo nebo gesto telefonu.';
          $('enableAppLock').disabled = s.enabled || !s.secure;
          $('disableAppLock').disabled = !s.enabled;
        } catch {}
      }
      $('enableAppLock').onclick = () => bridge.setAppLock(true);
      $('disableAppLock').onclick = () => bridge.setAppLock(false);
      update();
      timer = setInterval(() => {
        if (currentSection === 'security' && ($('assistantDialog').open || deviceDialog.open))
          update();
      }, 1000);
    }
    if (section === 'autobackup') {
      root.innerHTML =
        '<h3>Automatické zálohy</h3><p>Záloha přibližně jednou denně do vybrané složky. Uchovává poslední kopie vytvořené touto instalací; ostatní soubory nemaže.</p><button type="button" id="chooseBackupFolder" class="outline">Vybrat složku</button><form id="autoBackupForm"><label class="check"><input name="enabled" type="checkbox"> Zapnout automatické zálohy</label><label>Počet ponechaných kopií<select name="keep"><option value="3">3</option><option value="5">5</option><option value="10">10</option></select></label><button class="primary">Uložit</button></form><button type="button" id="runAutoBackup" class="outline">Zálohovat nyní do složky</button><p id="autoBackupStatus" role="status"></p><div id="autoBackupHistory"></div><p class="tariff-hint">Složku vyberte v Androidu. Systém může běh odložit kvůli úsporám baterie. Záloha používá poslední uložená data aplikace. Po vynuceném zastavení ji znovu otevřete. Složku a oprávnění je po nové instalaci potřeba zvolit znovu.</p>';
      const b = window.SmenyAssistant,
        f = $('autoBackupForm');
      if (!b?.backupStatus) {
        $('autoBackupStatus').textContent =
          'Automatické zálohy jsou dostupné v aplikaci pro Android.';
        root.querySelectorAll('button,input,select').forEach((x) => (x.disabled = true));
        return;
      }
      function update(initial = false) {
        try {
          const s = JSON.parse(b.backupStatus());
          if (s.lastSuccess) onBackupSaved?.(s.lastSuccess);
          if (initial) {
            f.elements.enabled.checked = s.enabled;
            f.elements.keep.value = String(s.keep);
          }
          $('autoBackupStatus').textContent =
            (s.folder ? 'Složka: ' + s.folder : 'Složka dosud není vybraná.') +
            ' ' +
            (s.lastResult || 'Zatím nebyla vytvořena automatická záloha.');
          const list = $('autoBackupHistory');
          list.replaceChildren();
          for (const item of (s.history || []).slice().reverse())
            list.append(el('p', new Date(item.at).toLocaleString('cs-CZ') + ' · ' + item.message));
        } catch {}
      }
      $('chooseBackupFolder').onclick = () => b.chooseBackupFolder();
      f.onsubmit = (e) => {
        e.preventDefault();
        b.syncBackup(getBackup());
        b.setAutoBackup(f.elements.enabled.checked, Number(f.elements.keep.value));
        update(true);
      };
      $('runAutoBackup').onclick = () => {
        b.syncBackup(getBackup());
        b.runAutoBackup();
      };
      update(true);
      timer = setInterval(() => {
        if (currentSection === 'autobackup' && ($('assistantDialog').open || deviceDialog.open))
          update();
      }, 1000);
    }
  }
  function refresh() {
    clearInterval(timer);
    if (currentRoot) {
      currentRoot.replaceChildren();
      show(currentSection, currentRoot);
    }
  }
  function render() {
    const state = getState();
    try {
      if (window.SmenyAssistant?.backupStatus) {
        const status = JSON.parse(window.SmenyAssistant.backupStatus());
        if (status.lastSuccess) onBackupSaved?.(status.lastSuccess);
      }
    } catch {}
    favorites.replaceChildren();
    for (const t of state.shiftTemplates.filter((t) => Object.keys(SHIFT_TYPES).includes(t.type))) {
      const b = el('button', '★ ' + t.name, 'outline');
      b.type = 'button';
      b.title = `${SHIFT_TYPES[t.type]} · ${t.start} · ${t.length} h`;
      b.onclick = () => run(templateBox, () => applyTemplate(t));
      favorites.append(b);
    }
    favorites.hidden = !favorites.childElementCount;
    const selected = $('shiftTemplateSelect').value;
    $('shiftTemplateSelect').replaceChildren(
      new Option('Vyberte šablonu', ''),
      ...state.shiftTemplates
        .filter((t) => Object.keys(SHIFT_TYPES).includes(t.type))
        .map((t) => new Option(t.name, t.id)),
    );
    $('shiftTemplateSelect').value = selected;
    const ledger = compensatoryLedger(state),
      overdue = ledger.sources.filter((s) => s.overdue).length,
      soon = ledger.sources.filter((s) => s.dueSoon).length,
      issues = ledger.links.filter((l) => l.issues.length).length;
    hint.textContent = `Náhradní volno: zbývá ${ledger.balance} h${overdue ? ' · po termínu ' + overdue : ''}${soon ? ' · termín do 14 dnů ' + soon : ''}${issues ? ' · neplatná propojení ' + issues : ''}.`;
    if (window.SmenyAssistant?.syncBackup) {
      const content = getBackup();
      if (content !== backupSynced) {
        window.SmenyAssistant.syncBackup(content);
        backupSynced = content;
      }
    }
  }
  return {
    stop() {
      clearInterval(timer);
      currentSection = '';
      currentRoot = null;
    },
    show(section, root) {
      clearInterval(timer);
      show(section, root);
    },
    render,
  };
}
