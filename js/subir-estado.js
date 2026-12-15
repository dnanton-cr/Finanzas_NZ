// subir-estado.js — carga de estados de cuenta BAC en PDF.

// ─────────────────────── Subir estado de cuenta ───────────────────────

let REVIEW = [];     // transacciones en revisión
let PARSED = null;

function abrirSubir() { document.getElementById('subirModal').classList.remove('hidden'); }
function cerrarSubir() { document.getElementById('subirModal').classList.add('hidden'); }
document.getElementById('subirBtn').addEventListener('click', abrirSubir);

const dropEl = document.getElementById('subirDrop');
const fileEl = document.getElementById('subirFile');
dropEl.addEventListener('click', () => fileEl.click());
dropEl.addEventListener('dragover', e => { e.preventDefault(); dropEl.classList.add('border-emerald-500'); });
dropEl.addEventListener('dragleave', () => dropEl.classList.remove('border-emerald-500'));
dropEl.addEventListener('drop', e => { e.preventDefault(); dropEl.classList.remove('border-emerald-500'); if (e.dataTransfer.files.length) procesarArchivo(e.dataTransfer.files[0]); });
fileEl.addEventListener('change', e => { if (e.target.files.length) procesarArchivo(e.target.files[0]); });

// pdf.js pesa bastante: se descarga solo la primera vez que se sube un estado.
const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let pdfJsListo = null;
function cargarPdfJs() {
  if (!pdfJsListo) pdfJsListo = new Promise((ok, error) => {
    const s = document.createElement('script');
    s.src = PDFJS_URL + 'pdf.min.js';
    s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL + 'pdf.worker.min.js'; ok(); };
    s.onerror = () => { pdfJsListo = null; s.remove(); error(new Error('No se pudo descargar el lector de PDF. Revise la conexión.')); };
    document.head.appendChild(s);
  });
  return pdfJsListo;
}

async function extraerTextoPdf(buf) {
  await cargarPdfJs();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  let out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items.map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5] })).sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const lines = [];
    let cur = [items[0]?.str || ''], prevY = items[0]?.y;
    for (let i = 1; i < items.length; i++) {
      const it = items[i];
      if (Math.abs(it.y - prevY) > 3) { lines.push(cur.join(' ')); cur = [it.str]; } else { cur.push(it.str); }
      prevY = it.y;
    }
    if (cur.length) lines.push(cur.join(' '));
    out = out.concat(lines);
  }
  return out.join('\n');
}

async function procesarArchivo(file) {
  const status = document.getElementById('subirStatus');
  const cfg = await cargarConfig();
  NOMBRE_ACTUAL = file.name;
  status.textContent = 'Procesando ' + file.name + '…';
  document.getElementById('subirReview').classList.add('hidden');
  try {
    const buf = await file.arrayBuffer();
    const text = await extraerTextoPdf(buf);
    const res = FinanzasParser.parseBacFromPdfjs(text, cfg);
    for (const t of res.transacciones) {
      const k = normDesc(t.descripcion);
      if (k && APRENDIDAS.has(k)) t.categoria = APRENDIDAS.get(k);
    }
    PARSED = res;
    REVIEW = res.transacciones.map((t, i) => ({ ...t, _idx: i, _include: true }));
    status.textContent = '';
    mostrarReview();
  } catch (e) {
    status.textContent = 'Error al procesar: ' + e.message;
  }
}

function mostrarReview() {
  const review = document.getElementById('subirReview');
  const resumen = document.getElementById('subirResumen');
  const body = document.getElementById('subirBody');
  const cfg = CONFIG;
  review.classList.remove('hidden');

  let crc = 0, usd = 0, eur = 0;
  for (const t of REVIEW) {
    if (t.moneda === 'CRC') crc += t.monto || 0;
    else if (t.moneda === 'USD') usd += t.monto || 0;
    else eur += t.monto || 0;
  }
  const personas = {};
  for (const t of REVIEW) personas[t.persona] = (personas[t.persona] || 0) + 1;

  const yaSubido = NOMBRE_ACTUAL && ESTADOS[NOMBRE_ACTUAL];
  const aviso = yaSubido
    ? '<div class="mb-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">⚠️ Este archivo ya fue subido' + (yaSubido.fecha ? ' el ' + yaSubido.fecha : '') + '. Al guardar se actualizan las transacciones existentes (no se duplican).</div>'
    : '';
  resumen.innerHTML = aviso +
    '<b>' + REVIEW.length + '</b> transacciones detectadas' +
    (PARSED && PARSED.noReconocidas ? ' · <span class="text-amber-400">' + PARSED.noReconocidas + ' líneas no reconocidas</span>' : '') +
    ' · CRC nativo ¢' + crc.toLocaleString('es-CR') +
    ' · USD nativo $' + usd.toLocaleString('en-US') +
    (eur ? ' · EUR €' + eur.toLocaleString('es-CR') : '') +
    '<div class="mt-1 text-xs text-slate-500">Por persona: ' + Object.entries(personas).map(([k, v]) => k + ' (' + v + ')').join(', ') + '</div>';

  const personasList = Object.keys(cfg.personas || {});
  const cats = (cfg.categorias || []).map(c => c.nombre);

  body.innerHTML = REVIEW.map((t, i) => `
    <tr class="${t._include ? '' : 'opacity-40'}">
      <td class="py-1 pr-2"><input type="checkbox" ${t._include ? 'checked' : ''} onchange="toggleIncluir(${i}, this.checked)"></td>
      <td class="py-1 pr-2 text-slate-400 whitespace-nowrap">${t.fecha || ''}</td>
      <td class="py-1 pr-2 text-slate-300">${(t.descripcion || '').replace(/_/g, ' ')}</td>
      <td class="py-1 pr-2">
        <select onchange="REVIEW[${i}].persona=this.value" class="bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-xs">
          ${personasList.map(p => `<option ${p === t.persona ? 'selected' : ''}>${p}</option>`).join('')}
          ${!personasList.includes(t.persona) ? `<option selected>${t.persona}</option>` : ''}
        </select>
      </td>
      <td class="py-1 pr-2">
        <select onchange="REVIEW[${i}].categoria=this.value" class="bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-xs">
          ${cats.map(c => `<option ${c === t.categoria ? 'selected' : ''}>${c}</option>`).join('')}
          ${!cats.includes(t.categoria) ? `<option selected>${t.categoria}</option>` : ''}
        </select>
      </td>
      <td class="py-1 pr-2 text-xs text-slate-500">${t.lugar || ''}</td>
      <td class="py-1 text-right whitespace-nowrap ${(t.monto || 0) < 0 ? 'text-emerald-400' : 'text-slate-200'}">${money2(t.monto_usd)}</td>
    </tr>`).join('');
}

window.toggleIncluir = (i, val) => { REVIEW[i]._include = val; };

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

document.getElementById('subirGuardar').addEventListener('click', async () => {
  const resEl = document.getElementById('subirResultado');
  const incluidas = REVIEW.filter(t => t._include);
  if (!incluidas.length) { resEl.textContent = 'No hay transacciones seleccionadas.'; return; }
  if (!firebase.apps.length) { resEl.textContent = 'Firebase no disponible.'; return; }
  resEl.textContent = 'Guardando…';
  try {
    const db = firebase.firestore();
    let batch = db.batch();
    let ops = 0;
    for (const t of incluidas) {
      const key = [t.tarjeta, t.referencia, t.fecha, t.descripcion, t.moneda, t.monto, t._idx].join('|');
      const id = await sha256hex(key);
      const { _include, _idx, ...data } = t;
      batch.set(db.collection('transacciones').doc(id), data);
      ops++;
      if (ops % 450 === 0) { await batch.commit(); batch = db.batch(); }
    }
    if (ops % 450 !== 0) await batch.commit();
    resEl.textContent = '✔ ' + ops + ' transacciones guardadas.';
    resEl.className = 'text-sm text-emerald-400';
    if (NOMBRE_ACTUAL) {
      try {
        const regId = await sha256hex(NOMBRE_ACTUAL);
        const hoy = new Date().toISOString().slice(0, 10);
        await db.collection('estados').doc(regId).set({
          nombre: NOMBRE_ACTUAL, fecha: hoy, n_tx: ops,
          meses: [...new Set(incluidas.map(t => t.mes).filter(Boolean))]
        });
        ESTADOS[NOMBRE_ACTUAL] = { fecha: hoy, n_tx: ops };
      } catch (e) { console.warn('No se pudo registrar el archivo:', e.message); }
    }
    await recargarTx();
  } catch (e) {
    resEl.textContent = 'Error al guardar: ' + e.message;
    resEl.className = 'text-sm text-rose-400';
  }
});
