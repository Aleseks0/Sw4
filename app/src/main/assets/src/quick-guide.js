const $ = (id) => document.getElementById(id);
export function setupQuickGuide({ getState, persist, isSetupActive }) {
  const pages = [
    {
      title: 'Plán a skutečnost',
      text: 'Plán ukazuje, jak má směna proběhnout. Po skončení použijte „Potvrdit odpracování“, pokud odpovídá skutečnosti. Jestli se časy nebo volno změnily, nejprve upravte skutečný průběh. Původní plán zůstane uložený.',
      points: [
        '✓ u směny znamená potvrzenou skutečnost.',
        'V kalendáři lze přepnout mezi původním plánem a evidencí.',
        'Více ukončených záznamů potvrdíte v nabídce měsíce „•••“ → „Potvrdit směny“ po kontrole seznamu.',
      ],
    },
    {
      title: 'Barvy a značky v kalendáři',
      text: 'Barvy rozlišují druh směny a volna. Barevný proužek uvnitř směny ukazuje poměr jejích částí podle hodin.',
      points: [
        'D = denní, N = noční, PVL = lékař, ŘD = dovolená. Další značky a barvy jsou v legendě pod kalendářem.',
        'Zlatá = přesčas 25 %, oranžová = přesčas 50 %.',
        'Více barev = práce a část volna nebo přesčasu; proužek neukazuje časové pořadí.',
        '! upozorňuje na kontrolu odpočinku.',
      ],
    },
    {
      title: 'Kde co najdete',
      text: 'Ve spodní navigaci jsou Přehled, Směny, Výplata a Menu. V Menu najdete volno, limity přesčasů, nastavení platu, zámek aplikace i zálohy.',
      points: [
        'Platové nastavení ukládejte od měsíce, pro který má platit.',
        'Uzavřený měsíc chrání evidenci před změnami; před opravou jej odemkněte.',
        'Tento návod můžete kdykoli znovu otevřít v Menu.',
      ],
    },
  ];
  let step = 0;
  const dialog = document.createElement('dialog');
  dialog.id = 'quickGuideDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Rychlý průvodce</h2><button type="button" class="close" id="closeQuickGuide" aria-label="Zavřít návod">×</button></header><p id="quickGuideProgress" class="tariff-hint"></p><h3 id="quickGuideTitle"></h3><p id="quickGuideText"></p><ul id="quickGuidePoints"></ul><footer><button type="button" class="outline" id="skipQuickGuide">Přeskočit</button><button type="button" class="outline" id="backQuickGuide">Zpět</button><button type="button" class="primary" id="nextQuickGuide">Další</button></footer></div>';
  document.body.append(dialog);
  const settings = document.createElement('section');
  settings.className = 'backup';
  settings.dataset.setupExclude = '';
  settings.innerHTML =
    '<h2>Nápověda</h2><p>Plán a skutečnost, potvrzování směn a vysvětlení barev.</p><button type="button" class="outline" id="reopenQuickGuide">Otevřít krátký návod</button>';
  $('settingsPanel').append(settings);
  function render() {
    const page = pages[step];
    $('quickGuideProgress').textContent = `${step + 1} / ${pages.length}`;
    $('quickGuideTitle').textContent = page.title;
    $('quickGuideText').textContent = page.text;
    $('quickGuidePoints').replaceChildren(
      ...page.points.map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }),
    );
    $('backQuickGuide').disabled = step === 0;
    $('nextQuickGuide').textContent = step === pages.length - 1 ? 'Hotovo' : 'Další';
  }
  function open() {
    step = 0;
    render();
    dialog.showModal();
  }
  function finish() {
    if (!getState().quickGuideSeen) {
      getState().quickGuideSeen = true;
      persist('', false);
    }
    dialog.close();
  }
  $('reopenQuickGuide').onclick = open;
  $('closeQuickGuide').onclick = finish;
  $('skipQuickGuide').onclick = finish;
  $('nextQuickGuide').onclick = () => {
    if (step === pages.length - 1) finish();
    else {
      step++;
      render();
    }
  };
  $('backQuickGuide').onclick = () => {
    if (step) {
      step--;
      render();
    }
  };
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });
  dialog.addEventListener('close', () => {
    if (!getState().quickGuideSeen) {
      getState().quickGuideSeen = true;
      persist('', false);
    }
  });
  function maybeOpen() {
    queueMicrotask(() => {
      if (
        !getState().quickGuideSeen &&
        getState().onboardingCompleted &&
        !isSetupActive() &&
        !document.querySelector('dialog[open]')
      )
        open();
    });
  }
  document.addEventListener('close', maybeOpen, true);
  return { maybeOpen };
}
