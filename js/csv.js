// csv.js — subida masiva por CSV.

// ── Subida masiva (CSV) ──
let CSV_TIPO = null;       // 'gastos' | 'ingresos'
let CSV_FILAS = [];        // [{ datos, errores }]

function normalizarCabecera(hh) {
  const m = String(hh).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const mapa = { 'fecha': 'fecha', 'persona': 'persona', 'descripcion': 'descripcion', 'concepto': 'descripcion',
    'categoria': 'categoria', 'moneda': 'moneda', 'monto': 'monto', 'importe': 'monto', 'amount': 'monto',
    'proyecto': 'proyecto', 'tipo': 'tipo', 'tasa': 'tasa' };
  return mapa[m] || m;
}
function normalizarPersonaCsv(p) {
  const s = String(p || '').trim();
  const match = listaPersonas().find(x => x.toLowerCase() === s.toLowerCase());
  return match || s;
}
// Acepta AAAA-MM-DD, DD/MM/AAAA o MM/DD/AAAA y devuelve AAAA-MM-DD (o null si es inválida).
// Si es ambigua (día y mes ≤ 12), se interpreta como DD/MM (formato de Costa Rica).
function parsearFecha(s) {
  const t = String(s || '').trim();
  if (!t) return null;
  const iso = t.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
  const dmy = t.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})$/);
  let y, mo, d;
  if (iso) { y = +iso[1]; mo = +iso[2]; d = +iso[3]; }
  else if (dmy) {
    const a = +dmy[1], b = +dmy[2]; y = +dmy[3];
    if (y < 100) y += 2000;
    if (a > 12 && b <= 12) { d = a; mo = b; }        // 15/02 -> día/mes
    else if (b > 12 && a <= 12) { mo = a; d = b; }   // 02/15 -> mes/día
    else { d = a; mo = b; }                          // ambiguo -> día/mes (CR)
  } else return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return String(y).padStart(4, '0') + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
function parsearCsv(texto) {
  const comas = (texto.match(/,/g) || []).length;
  const ptos = (texto.match(/;/g) || []).length;
  const delim = ptos > comas ? ';' : ',';
  const filas = [];
  let fila = [], campo = '', entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else entreComillas = false; }
      else campo += c;
    } else {
      if (c === '"') entreComillas = true;
      else if (c === delim) { fila.push(campo.trim()); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        fila.push(campo.trim());
        if (fila.some(x => x !== '')) filas.push(fila);
        fila = []; campo = '';
      }
      else campo += c;
    }
  }
  fila.push(campo.trim());
  if (fila.some(x => x !== '')) filas.push(fila);
  return filas;
}
function mapearCsv(filas) {
  if (!filas.length) return { columnas: [], filas: [] };
  return { columnas: filas[0].map(normalizarCabecera), filas: filas.slice(1) };
}
function filaAGasto(cols, fila) {
  const rec = {};
  fila.forEach((v, i) => { if (cols[i]) rec[cols[i]] = v; });
  const errores = [];
  const sobrantes = fila.slice(cols.length).filter(x => String(x).trim() !== '');
  if (sobrantes.length) errores.push('columnas de más (¿coma o separador en el monto?)');
  const persona = normalizarPersonaCsv(rec.persona);
  const descripcion = (rec.descripcion || '').trim();
  const categoria = (rec.categoria || '').trim() || 'Otros';
  const monto = parseFloat(String(rec.monto || '').replace(/[^0-9.\-]/g, ''));
  const moneda = (rec.moneda || 'USD').toUpperCase();
  const tasa = parseFloat(rec.tasa) || 0;
  const fechaRaw = (rec.fecha || '').trim();
  const fecha = parsearFecha(fechaRaw);
  if (!persona) errores.push('sin persona');
  if (!descripcion) errores.push('sin descripción');
  if (!(monto > 0)) errores.push('monto inválido');
  if (!fecha) errores.push('fecha inválida (AAAA-MM-DD o DD/MM/AAAA)');
  if (!['CRC', 'USD', 'EUR'].includes(moneda)) errores.push('moneda inválida');
  const monto_usd = monto > 0 ? convertirAUsd(monto, moneda, tasa) : 0;
  return { errores, datos: { fecha: fecha || fechaRaw, mes: fecha ? fecha.slice(0, 7) : null, persona, descripcion, categoria, moneda, monto, monto_usd, manual: true, lugar: null, tarjeta: null, referencia: null } };
}
function filaAIngreso(cols, fila) {
  const rec = {};
  fila.forEach((v, i) => { if (cols[i]) rec[cols[i]] = v; });
  const errores = [];
  const sobrantes = fila.slice(cols.length).filter(x => String(x).trim() !== '');
  if (sobrantes.length) errores.push('columnas de más (¿coma o separador en el monto?)');
  const persona = normalizarPersonaCsv(rec.persona);
  const proyecto = (rec.proyecto || '').trim();
  const monto = parseFloat(String(rec.monto || '').replace(/[^0-9.\-]/g, ''));
  const moneda = (rec.moneda || 'USD').toUpperCase();
  const tasa = parseFloat(rec.tasa) || 0;
  let tipo = String(rec.tipo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  tipo = (tipo === 'recurrente' || tipo === 'mensual') ? 'recurrente' : 'esporadico';
  const fechaRaw = (rec.fecha || '').trim();
  const fecha = parsearFecha(fechaRaw);
  if (!persona) errores.push('sin persona');
  if (!proyecto) errores.push('sin proyecto');
  if (!(monto > 0)) errores.push('monto inválido');
  if (!['CRC', 'USD', 'EUR'].includes(moneda)) errores.push('moneda inválida');
  const datos = { persona, proyecto, moneda, monto, monto_usd: monto > 0 ? convertirAUsd(monto, moneda, tasa) : 0, tipo };
  if (tipo === 'esporadico') {
    if (!fecha) errores.push('esporádico requiere fecha válida (AAAA-MM-DD o DD/MM/AAAA)');
    else { datos.fecha = fecha; datos.mes = fecha.slice(0, 7); }
  }
  return { errores, datos };
}
function mostrarCsvPreview() {
  const cont = document.getElementById('csvPreview');
  const head = document.getElementById('csvHead');
  const body = document.getElementById('csvBody');
  const guardar = document.getElementById('csvGuardar');
  const ok = CSV_FILAS.filter(f => !f.errores.length).length;
  const mal = CSV_FILAS.length - ok;
  const cols = CSV_TIPO === 'gastos'
    ? ['Fecha', 'Persona', 'Descripción', 'Categoría', 'Moneda', 'USD']
    : ['Persona', 'Proyecto', 'USD', 'Moneda', 'Tipo', 'Fecha'];
  head.innerHTML = '<tr class="text-left text-slate-500 uppercase border-b border-slate-700">'
    + cols.map(c => '<th class="py-2 pr-2">' + c + '</th>').join('')
    + '<th class="py-2">Estado</th></tr>';
  body.innerHTML = CSV_FILAS.map((f) => {
    const d = f.datos;
    const celdas = CSV_TIPO === 'gastos'
      ? [d.fecha, d.persona, d.descripcion, d.categoria, d.moneda, money2(d.monto_usd)]
      : [d.persona, d.proyecto, money2(d.monto_usd), d.moneda, d.tipo, d.fecha || '—'];
    const estado = f.errores.length
      ? '<span class="text-rose-400">' + f.errores.join('; ') + '</span>'
      : '<span class="text-emerald-400">ok</span>';
    return '<tr class="' + (f.errores.length ? 'opacity-60' : '') + '">'
      + celdas.map(c => '<td class="py-1 pr-2 text-slate-300">' + c + '</td>').join('')
      + '<td class="py-1 text-xs">' + estado + '</td></tr>';
  }).join('');
  cont.classList.remove('hidden');
  guardar.disabled = ok === 0;
  guardar.textContent = 'Guardar ' + ok + ' filas';
  document.getElementById('csvStatus').innerHTML = '<b>' + ok + '</b> filas válidas · <b class="text-rose-400">' + mal + '</b> con errores' + (mal ? ' (las filas con error no se guardarán)' : '');
}
window.descargarPlantilla = (tipo) => {
  const contenido = tipo === 'gastos'
    ? 'fecha,persona,descripcion,categoria,moneda,monto\n15/11/2026,Daniel,Mantenimiento casa,Otros,USD,300\n23/11/2026,Iker,Colegio Humboldt,Educacion,CRC,530425'
    : 'persona,proyecto,monto,moneda,tipo,fecha\nDaniel,Citi CSC,5000,USD,mensual,\nKarin,Administracion propiedades Trigal,2000,USD,esporadico,30/10/2026';
  const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'plantilla_' + tipo + '.csv';
  a.click();
  URL.revokeObjectURL(a.href);
};
document.getElementById('csvGastosBtn').addEventListener('click', () => { CSV_TIPO = 'gastos'; document.getElementById('csvFile').click(); });
document.getElementById('csvIngresosBtn').addEventListener('click', () => { CSV_TIPO = 'ingresos'; document.getElementById('csvFile').click(); });
document.getElementById('csvFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  document.getElementById('csvStatus').textContent = 'Procesando ' + f.name + '…';
  try {
    const texto = (await f.text()).replace(/^\uFEFF/, '');
    const filas = parsearCsv(texto);
    const parsed = mapearCsv(filas);
    if (!parsed.columnas.length || !parsed.filas.length) { document.getElementById('csvStatus').textContent = 'CSV vacío o sin filas de datos.'; return; }
    CSV_FILAS = parsed.filas.map(fila => CSV_TIPO === 'gastos' ? filaAGasto(parsed.columnas, fila) : filaAIngreso(parsed.columnas, fila));
    mostrarCsvPreview();
  } catch (err) {
    document.getElementById('csvStatus').textContent = 'Error al leer el CSV: ' + err.message;
  }
  e.target.value = '';
});
document.getElementById('csvGuardar').addEventListener('click', async () => {
  const res = document.getElementById('csvResultado');
  const buenas = CSV_FILAS.filter(f => !f.errores.length);
  if (!buenas.length) { res.textContent = 'Nada para guardar.'; return; }
  if (!firebase.apps.length) { res.textContent = 'Firebase no disponible.'; return; }
  res.textContent = 'Guardando…';
  try {
    const db = firebase.firestore();
    const coleccion = CSV_TIPO === 'gastos' ? 'transacciones' : 'ingresos';
    let batch = db.batch(); let ops = 0;
    for (const f of buenas) {
      batch.set(db.collection(coleccion).doc(), f.datos);
      ops++;
      if (ops % 450 === 0) { await batch.commit(); batch = db.batch(); }
    }
    if (ops % 450 !== 0) await batch.commit();
    res.textContent = '✔ ' + ops + ' filas guardadas en ' + coleccion + '.';
    res.className = 'text-sm text-emerald-400';
    CSV_FILAS = [];
    document.getElementById('csvPreview').classList.add('hidden');
    await recargarTx();
  } catch (err) {
    res.textContent = 'Error al guardar: ' + err.message;
    res.className = 'text-sm text-rose-400';
  }
});
