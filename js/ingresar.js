// ingresar.js — pestaña Ingresar datos: ingresos y gastos manuales.

function convertirAUsd(monto, moneda, tasa) {
  if (moneda === 'CRC') return monto / (tasa || USD_CRC);
  if (moneda === 'EUR') return monto * (tasa || EUR_USD);
  return monto;
}

function actualizarTasaGasto() {
  const moneda = document.getElementById('gmMoneda').value;
  const wrap = document.getElementById('gmTasaWrap');
  const tasa = document.getElementById('gmTasa');
  if (moneda === 'USD') { wrap.classList.add('hidden'); tasa.value = ''; }
  else {
    wrap.classList.remove('hidden');
    if (!tasa.value) tasa.value = moneda === 'CRC' ? USD_CRC : EUR_USD;
  }
  preverGasto();
}

function preverGasto() {
  const el = document.getElementById('gmPreview');
  if (!el) return;
  const monto = parseFloat(document.getElementById('gmMonto').value);
  const moneda = document.getElementById('gmMoneda').value;
  const tasa = parseFloat(document.getElementById('gmTasa').value);
  if (!(monto > 0)) { el.textContent = ''; return; }
  el.textContent = '= ' + money2(convertirAUsd(monto, moneda, tasa)) + ' USD';
}

function actualizarTasaIngreso() {
  const moneda = document.getElementById('ingMoneda').value;
  const wrap = document.getElementById('ingTasaWrap');
  const tasa = document.getElementById('ingTasa');
  if (moneda === 'USD') { wrap.classList.add('hidden'); tasa.value = ''; }
  else {
    wrap.classList.remove('hidden');
    if (!tasa.value) tasa.value = moneda === 'CRC' ? USD_CRC : EUR_USD;
  }
  preverIngreso();
}
function preverIngreso() {
  const el = document.getElementById('ingPreview');
  if (!el) return;
  const monto = parseFloat(document.getElementById('ingMonto').value);
  const moneda = document.getElementById('ingMoneda').value;
  const tasa = parseFloat(document.getElementById('ingTasa').value);
  if (!(monto > 0)) { el.textContent = ''; return; }
  el.textContent = '= ' + money2(convertirAUsd(monto, moneda, tasa)) + ' USD';
}

function renderGastoManual() {
  const selP = document.getElementById('gmPersona');
  if (selP) selP.innerHTML = listaPersonas().map(p => `<option>${p}</option>`).join('');
  const selC = document.getElementById('gmCategoria');
  if (selC) {
    const defCat = CATEGORIAS.includes('Otros') ? 'Otros' : (CATEGORIAS[0] || '');
    selC.innerHTML = CATEGORIAS.map(c => `<option ${c === defCat ? 'selected' : ''}>${c}</option>`).join('');
  }
  const cont = document.getElementById('gmLista');
  if (!cont) return;
  const manuales = TX.filter(t => t.manual === true)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).slice(0, 20);
  if (!manuales.length) {
    cont.innerHTML = '<p class="text-sm text-slate-500">Sin gastos manuales. Agregá el primero arriba.</p>';
    return;
  }
  cont.innerHTML = manuales.map(t =>
    '<div class="flex items-center justify-between gap-3 text-sm py-1.5 border-b border-slate-800/50">'
    + '<span class="text-slate-400 text-xs shrink-0">' + (t.fecha || '') + '</span>'
    + '<span class="text-slate-200 font-medium w-20 shrink-0">' + t.persona + '</span>'
    + '<span class="text-slate-300 flex-1 truncate">' + (t.descripcion || '').replace(/_/g, ' ') + '</span>'
    + '<span class="text-xs text-slate-500 shrink-0">' + t.categoria + '</span>'
    + '<span class="text-slate-200 font-medium shrink-0">' + money2(t.monto_usd) + '</span>'
    + '<button onclick="borrarGastoManual(\'' + t._id + '\')" class="text-xs text-rose-400 hover:text-rose-300 shrink-0" title="Borrar">✕</button>'
    + '</div>').join('');
}

function renderIngresos() {
  const desdeEl = document.getElementById('ingDesde');
  if (desdeEl && document.activeElement !== desdeEl) desdeEl.value = corteIngresos() || '';
  const sel = document.getElementById('ingPersona');
  if (sel) sel.innerHTML = listaPersonas().map(p => `<option>${p}</option>`).join('');
  const dl = document.getElementById('proyectosList');
  if (dl) dl.innerHTML = PROYECTOS.map(p => `<option value="${p}"></option>`).join('');
  const cont = document.getElementById('ingresosLista');
  if (!cont) return;
  if (!INGRESOS.length) {
    cont.innerHTML = '<p class="text-sm text-slate-500">Sin ingresos registrados. Agregá el primero arriba.</p>';
    return;
  }
  cont.innerHTML = INGRESOS.map(i => {
    const rec = i.tipo === 'recurrente';
    return '<div class="flex items-center justify-between gap-3 text-sm py-1.5 border-b border-slate-800/50">'
      + '<span class="text-slate-200 font-medium w-20 shrink-0">' + i.persona + '</span>'
      + '<span class="text-slate-300 flex-1 truncate">' + (i.proyecto || '—') + '</span>'
      + '<span class="text-xs shrink-0 ' + (rec ? 'text-sky-400' : 'text-amber-400') + '">' + (rec ? 'Mensual' : (i.fecha || 'Esporádico')) + '</span>'
      + '<span class="text-slate-200 font-medium shrink-0">' + money(i.monto_usd) + (i.moneda && i.moneda !== 'USD' && i.monto != null ? '<span class="text-xs text-slate-500"> (' + (i.moneda === 'CRC' ? '¢' : '€') + Number(i.monto).toLocaleString('es-CR') + ')</span>' : '') + '</span>'
      + '<button onclick="borrarIngreso(\'' + i._id + '\')" class="text-xs text-rose-400 hover:text-rose-300 shrink-0" title="Borrar">✕</button>'
      + '</div>';
  }).join('');
}

// ── Ingresos: formulario y acciones ──
document.getElementById('ingTipo').addEventListener('change', e => {
  document.getElementById('ingFechaWrap').classList.toggle('hidden', e.target.value !== 'esporadico');
});
document.getElementById('ingMoneda').addEventListener('change', actualizarTasaIngreso);
document.getElementById('ingMonto').addEventListener('input', preverIngreso);
document.getElementById('ingTasa').addEventListener('input', preverIngreso);
document.getElementById('ingDesdeGuardar').addEventListener('click', async () => {
  const msg = document.getElementById('ingDesdeMsg');
  const val = document.getElementById('ingDesde').value || null;
  if (!firebase.apps.length) { msg.textContent = 'Firebase no disponible.'; msg.className = 'text-xs text-rose-400'; return; }
  try {
    await firebase.firestore().collection('config').doc('ingresos').set({ desde: val }, { merge: true });
    INGRESO_DESDE = val;
    msg.textContent = 'Guardado.'; msg.className = 'text-xs text-emerald-400';
    render();
  } catch (e) { msg.textContent = 'Error: ' + e.message; msg.className = 'text-xs text-rose-400'; }
});
document.getElementById('ingresoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('ingresoMsg');
  const base = 'text-xs mt-2 min-h-4';
  msg.textContent = ''; msg.className = base;
  const persona = document.getElementById('ingPersona').value;
  const proyecto = document.getElementById('ingProyecto').value.trim();
  const monto = parseFloat(document.getElementById('ingMonto').value);
  const moneda = document.getElementById('ingMoneda').value;
  const tasa = parseFloat(document.getElementById('ingTasa').value);
  const tipo = document.getElementById('ingTipo').value;
  const fecha = document.getElementById('ingFecha').value;
  if (!persona) { msg.textContent = 'Elegí la persona.'; return; }
  if (!proyecto) { msg.textContent = 'Escribí el proyecto.'; return; }
  if (!(monto > 0)) { msg.textContent = 'Escribí un monto mayor a 0.'; return; }
  if (tipo === 'esporadico' && !fecha) { msg.textContent = 'Para un aporte esporádico elegí la fecha.'; return; }
  if (!firebase.apps.length) { msg.textContent = 'Firebase no disponible.'; return; }
  const monto_usd = convertirAUsd(monto, moneda, tasa);
  const doc = { persona, proyecto, moneda, monto, monto_usd, tipo };
  if (tipo === 'esporadico') { doc.fecha = fecha; doc.mes = fecha.slice(0, 7); }
  try {
    await firebase.firestore().collection('ingresos').add(doc);
    document.getElementById('ingProyecto').value = '';
    document.getElementById('ingMonto').value = '';
    await cargarIngresos();
    render();
    msg.textContent = 'Ingreso agregado.'; msg.className = base + ' text-emerald-400';
  } catch (err) {
    msg.textContent = 'Error al guardar: ' + err.message; msg.className = base + ' text-rose-400';
  }
});
window.borrarIngreso = async (id) => {
  if (!firebase.apps.length || !id) return;
  if (!confirm('¿Borrar este ingreso?')) return;
  try {
    await firebase.firestore().collection('ingresos').doc(id).delete();
    await cargarIngresos();
    render();
  } catch (e) { console.warn('No se pudo borrar el ingreso:', e.message); }
};

// ── Gasto manual: acciones ──
document.getElementById('gmFecha').value = new Date().toISOString().slice(0, 10);
document.getElementById('gmMoneda').addEventListener('change', actualizarTasaGasto);
document.getElementById('gmMonto').addEventListener('input', preverGasto);
document.getElementById('gmTasa').addEventListener('input', preverGasto);
document.getElementById('gastoManualForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('gmMsg');
  const base = 'text-xs mt-2 min-h-4';
  msg.textContent = ''; msg.className = base;
  const persona = document.getElementById('gmPersona').value;
  const descripcion = document.getElementById('gmDesc').value.trim();
  const categoria = document.getElementById('gmCategoria').value;
  const monto = parseFloat(document.getElementById('gmMonto').value);
  const moneda = document.getElementById('gmMoneda').value;
  const tasa = parseFloat(document.getElementById('gmTasa').value);
  const fecha = document.getElementById('gmFecha').value;
  if (!persona) { msg.textContent = 'Elegí la persona.'; return; }
  if (!descripcion) { msg.textContent = 'Escribí una descripción.'; return; }
  if (!(monto > 0)) { msg.textContent = 'Escribí un monto mayor a 0.'; return; }
  if (!fecha) { msg.textContent = 'Elegí la fecha.'; return; }
  if (!firebase.apps.length) { msg.textContent = 'Firebase no disponible.'; return; }
  const monto_usd = convertirAUsd(monto, moneda, tasa);
  try {
    await firebase.firestore().collection('transacciones').add({
      fecha, mes: fecha.slice(0, 7), persona, descripcion, categoria,
      moneda, monto, monto_usd, manual: true, lugar: null, tarjeta: null, referencia: null
    });
    document.getElementById('gmDesc').value = '';
    document.getElementById('gmMonto').value = '';
    await recargarTx();
    msg.textContent = 'Gasto agregado.'; msg.className = base + ' text-emerald-400';
  } catch (err) {
    msg.textContent = 'Error al guardar: ' + err.message; msg.className = base + ' text-rose-400';
  }
});
window.borrarGastoManual = async (id) => {
  if (!firebase.apps.length || !id) return;
  if (!confirm('¿Borrar este gasto manual?')) return;
  try {
    await firebase.firestore().collection('transacciones').doc(id).delete();
    await recargarTx();
  } catch (e) { console.warn('No se pudo borrar el gasto:', e.message); }
};
