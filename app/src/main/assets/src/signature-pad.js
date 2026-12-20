export const SIGNATURE_INK = '#1646b5';
export function openSignaturePad({ batch = false, count = 0 } = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.id = 'signatureDialog';
    dialog.innerHTML =
      '<div class="dialog-body"><header><h2>Podpis žádosti</h2><button class="close" type="button" aria-label="Zrušit">×</button></header><p>Podepište se prstem nebo perem modrou barvou. Podpis se použije pouze u této žádosti.</p><canvas id="signatureCanvas" width="1000" height="360" aria-label="Plocha pro ruční podpis"></canvas><p id="signatureStatus" role="status"></p><footer><button type="button" class="outline" id="clearSignature">Vymazat</button><button type="button" class="primary" id="useSignature" disabled>Použít podpis</button></footer></div>';
    document.body.append(dialog);
    if (batch) {
      dialog.querySelector('h2').textContent = 'Podpis všech žádostí';
      dialog.querySelector('.dialog-body>p').textContent =
        'Tento modrý podpis se vloží do všech ' +
        count +
        ' žádostí v právě otevřené sadě. Po jejím zavření se neuchovává.';
    }
    const canvas = dialog.querySelector('canvas'),
      ctx = canvas.getContext('2d'),
      use = dialog.querySelector('#useSignature'),
      strokes = [];
    let current = null,
      activePointer = null;
    ctx.strokeStyle = SIGNATURE_INK;
    ctx.fillStyle = SIGNATURE_INK;
    ctx.lineWidth = 3.2;
    ctx.lineCap = ctx.lineJoin = 'round';
    const point = (e) => {
      const box = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1000, ((e.clientX - box.left) * 1000) / box.width)),
        y: Math.max(0, Math.min(360, ((e.clientY - box.top) * 360) / box.height)),
      };
    };
    canvas.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      activePointer = e.pointerId;
      current = [point(e)];
      strokes.push(current);
      ctx.beginPath();
      ctx.arc(current[0].x, current[0].y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      use.disabled = false;
    };
    canvas.onpointermove = (e) => {
      if (!current || e.pointerId !== activePointer) return;
      e.preventDefault();
      const next = point(e),
        last = current.at(-1);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      current.push(next);
    };
    const end = (e) => {
      if (e.pointerId === activePointer) {
        current = null;
        activePointer = null;
      }
    };
    canvas.onpointerup = end;
    canvas.onpointercancel = end;
    canvas.onlostpointercapture = end;
    dialog.querySelector('#clearSignature').onclick = () => {
      ctx.clearRect(0, 0, 1000, 360);
      strokes.length = 0;
      current = null;
      use.disabled = true;
    };
    let value = null;
    use.onclick = () => {
      const points = strokes.flat();
      if (!points.length) return;
      const x = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x)) - 6)),
        y = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y)) - 6)),
        right = Math.min(1000, Math.ceil(Math.max(...points.map((p) => p.x)) + 6)),
        bottom = Math.min(360, Math.ceil(Math.max(...points.map((p) => p.y)) + 6));
      value = document.createElement('canvas');
      value.width = right - x;
      value.height = bottom - y;
      value
        .getContext('2d')
        .drawImage(canvas, x, y, value.width, value.height, 0, 0, value.width, value.height);
      dialog.close();
    };
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener(
      'close',
      () => {
        ctx.clearRect(0, 0, 1000, 360);
        dialog.remove();
        resolve(value);
      },
      { once: true },
    );
    dialog.showModal();
  });
}
