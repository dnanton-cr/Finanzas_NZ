// presupuesto-pagina.js — lógica de presupuesto.html (los cálculos están en plan-core.js).

const C = PlanCore, $ = id => document.getElementById(id), money = C.money, esc = C.esc;
let TX = [], INGRESOS = [], PLAN = null, ADMIN = false, CATS = [], HIST = {}, chart = null, sucio = false;

function ingresoEsperado() {
  const ene = C.mesKey(0);
  return Math.round(C.suma(INGRESOS.filter(i => i.tipo === 'recurrente' && (!i.desde || i.desde <= ene)).map(i => i.monto_usd)));
}
function calcularBase(sobrescribir) {
  const r = C.baseHistorica(TX, PLAN.metodo);
  HIST = r.categorias;
  $('baseInfo').textContent = r.meses.length
    ? 'Base: ' + r.meses.length + ' meses con datos (' + r.meses[0] + ' a ' + r.meses[r.meses.length - 1] + ').'
    : 'No hay meses completos con datos para esta base.';
  PLAN.participacion = C.participacion(TX, r.meses);
  if (sobrescribir) {
    const f = 1 + (Number(PLAN.ajuste_pct) || 0) / 100;
    PLAN.categorias = {};
    for (const [c, v] of Object.entries(HIST)) PLAN.categorias[c] = Math.round(v * f);
  }
}
function categorias() {
  return [...new Set([...CATS, ...Object.keys(PLAN.categorias), ...Object.keys(HIST), ...PLAN.proyectos.map(p => p.categoria), 'Viajes', 'Hogar', 'Transporte', 'Servicios', 'Otros'])].filter(Boolean).sort();
}
const dis = () => ADMIN ? '' : 'disabled';

function pintarCats() {
  $('cats').innerHTML = categorias().map(c => `<tr class="border-b border-slate-800">
    <td class="py-1">${esc(c)}</td><td class="text-right text-slate-500">${money(HIST[c] || 0)}</td>
    <td class="text-right"><input type="number" min="0" step="10" class="in w-28 text-right" data-cat="${esc(c)}" value="${PLAN.categorias[c] || 0}" ${dis()}></td>
    <td class="text-right" data-anual="${esc(c)}">${money((PLAN.categorias[c] || 0) * 12)}</td></tr>`).join('');
}
function pintarProys() {
  const opts = (lista, sel) => lista.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  $('proys').innerHTML = PLAN.proyectos.map((p, i) => `<tr class="border-b border-slate-800" data-i="${i}">
    <td class="py-1 pr-2"><input class="in w-full" data-f="nombre" value="${esc(p.nombre)}" ${dis()}></td>
    <td class="pr-2"><select class="in" data-f="categoria" ${dis()}>${opts(categorias().map(c => [c, c]), p.categoria)}</select></td>
    <td class="pr-2"><select class="in" data-f="frecuencia" ${dis()}>${opts(Object.keys(C.FRECUENCIAS).map(f => [f, f === 'unica' ? 'Una vez' : f]), p.frecuencia)}</select></td>
    <td class="pr-2"><select class="in" data-f="mes" ${dis()}>${opts(C.MESES.map((m, k) => [k + 1, m]), p.mes)}</select></td>
    <td class="pr-2"><input type="number" min="0" step="50" class="in w-28" data-f="monto" value="${p.monto || 0}" ${dis()}></td>
    <td class="text-right" data-tot>${money(C.totalProyecto(p))}</td>
    <td class="text-right"><button class="text-rose-400 px-2" data-borrar="${i}" title="Quitar" ${dis()}>✕</button></td></tr>`).join('')
    || '<tr><td colspan="7" class="py-3 text-slate-500">Todavía no hay proyectos. Agregue uno o importe su lista.</td></tr>';
}
function pintarResumen() {
  const meses = C.planMensual(PLAN), ing = Number(PLAN.ingreso_mensual) || 0;
  const reg = C.suma(meses.map(m => m.regular)), proy = C.suma(meses.map(m => m.proyectos));
  const bal = ing * 12 - reg - proy;
  const kpi = (l, v, s, color) => `<div class="card p-4"><p class="text-xs text-slate-400">${l}</p><p class="text-2xl font-bold ${color || 'text-white'}">${v}</p><p class="text-xs text-slate-500">${s}</p></div>`;
  $('kpis').innerHTML = kpi('Presupuesto anual', money(reg + proy), money((reg + proy) / 12) + ' promedio/mes')
    + kpi('Día a día', money(reg), money(reg / 12) + ' por mes')
    + kpi('Proyectos', money(proy), PLAN.proyectos.length + ' en lista')
    + kpi('Balance esperado', ing ? money(bal) : '—', ing ? 'ingresos ' + money(ing * 12) : 'indique el ingreso', !ing ? 'text-slate-500' : bal >= 0 ? 'text-emerald-400' : 'text-rose-400');
  let acum = 0;
  $('flujo').innerHTML = meses.map((m, i) => {
    const b = ing - m.total; acum += b;
    const col = v => v < 0 ? 'text-rose-400' : 'text-emerald-400';
    return `<tr class="border-b border-slate-800"><td class="py-1">${C.MESES[i]}</td><td class="text-right">${money(m.regular)}</td>
      <td class="text-right">${m.proyectos ? money(m.proyectos) : '—'}</td><td class="text-right font-semibold">${money(m.total)}</td>
      <td class="text-right ${col(b)}">${ing ? money(b) : '—'}</td><td class="text-right ${col(acum)}">${ing ? money(acum) : '—'}</td></tr>`;
  }).join('');
  pintarReservas();
  if (chart) chart.destroy();
  chart = new Chart($('chart'), {
    data: { labels: C.MESES, datasets: [
      { type: 'bar', label: 'Día a día', data: meses.map(m => m.regular), backgroundColor: '#38bdf8', stack: 'g' },
      { type: 'bar', label: 'Proyectos', data: meses.map(m => m.proyectos), backgroundColor: '#f59e0b', stack: 'g' },
      { type: 'line', label: 'Ingreso', data: meses.map(() => ing), borderColor: '#34d399', borderDash: [6, 4], pointRadius: 0 } ] },
    options: { maintainAspectRatio: false, animation: false, plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: { x: { stacked: true, ticks: { color: '#94a3b8' } }, y: { stacked: true, beginAtZero: true, ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } } } }
  });
}
function pintarReservas() {
  const ing = Number(PLAN.ingreso_mensual) || 0, plan = C.planMensual(PLAN), total = C.apartadoMensual(PLAN.proyectos);
  const col = v => v < -0.5 ? 'text-rose-400' : 'text-emerald-400';
  $('reservasHead').innerHTML = `<tr class="text-slate-500 border-b border-slate-700"><th class="text-left py-2">Proyecto</th><th>Apartar desde</th><th>Ya ahorrado</th>${C.MESES.map(m => `<th class="text-right">${m}</th>`).join('')}</tr>`;
  const filas = PLAN.proyectos.map((p, i) => {
    const r = C.reserva(p), pagos = C.pagosDe(p), primero = Math.max(0, pagos.findIndex(v => v > 0));
    const estado = r.faltantes.length
      ? `<span class="text-rose-400">Faltan ${r.faltantes.map(f => money(f.monto) + ' en ' + C.MESES[f.mes - 1]).join(', ')}</span>`
      : '<span class="text-emerald-400">✓ Cubierto</span>';
    const celdas = C.MESES.map((_, m) => `<td>${r.activo[m]
      ? `<input type="number" min="0" step="10" class="in cuota text-xs ${r.manual[m] ? 'manual' : ''} ${pagos[m] ? 'paga' : ''}" data-p="${i}" data-m="${m + 1}" value="${Math.round(r.cuotas[m])}" aria-label="${esc(p.nombre)} ${C.MESES[m]}" ${dis()}>`
      : '<span class="text-slate-600">—</span>'}</td>`).join('');
    const desde = C.MESES.slice(0, primero + 1).map((n, k) => `<option value="${k + 1}" ${k + 1 === (Number(p.desde) || 1) ? 'selected' : ''}>${n}</option>`).join('');
    const hayManual = Object.keys(p.cuotas || {}).length;
    return `<tr class="border-b border-slate-800"><td><div class="max-w-[11rem] truncate text-sm" title="${esc(p.nombre)}">${esc(p.nombre)}</div>${estado}
        ${hayManual && ADMIN ? `<button class="block text-sky-400" data-parejo="${i}">Repartir parejo</button>` : ''}</td>
      <td><select class="in text-xs" data-p="${i}" data-f="desde" ${dis()}>${desde}</select></td>
      <td><input type="number" min="0" step="50" class="in cuota text-xs" data-p="${i}" data-f="ahorrado" value="${p.ahorrado || 0}" ${dis()}></td>${celdas}</tr>`;
  }).join('');
  const resumen = (nombre, valores, clase) => `<tr class="border-b border-slate-800"><td class="font-semibold">${nombre}</td><td></td><td></td>${valores.map(v => `<td class="${clase ? clase(v) : ''}">${v == null ? '—' : money(v)}</td>`).join('')}</tr>`;
  const disponible = plan.map(m => ing ? ing - m.regular : null);
  const libre = plan.map((m, i) => ing ? disponible[i] - total[i] : null);
  let ac = 0;
  const acumulado = libre.map(v => v == null ? null : (ac += v));
  $('reservas').innerHTML = filas
    ? filas + resumen('Total a apartar', total, () => 'text-sky-300 font-semibold') + resumen('Ingreso', plan.map(() => ing || null))
      + resumen('Gasto día a día', plan.map(m => m.regular)) + resumen('Libre tras apartar', libre, v => col(v) + ' font-semibold') + resumen('Libre acumulado', acumulado, col)
    : '<tr><td class="py-3 text-slate-500">Agregue un proyecto para calcular su reserva.</td></tr>';
  const malos = libre.map((v, i) => v != null && v < -0.5 ? C.MESES[i] + ' (' + money(-v) + ')' : null).filter(Boolean);
  const [texto, color] = !filas ? ['', ''] : !ing ? ['Indique el ingreso mensual esperado (sección 4) para comparar.', 'text-slate-400']
    : malos.length ? ['El ingreso no alcanza en: ' + malos.join(', ') + '. Baje esas cuotas, empiece antes o ajuste el proyecto.', 'text-rose-400']
    : ['Las reservas caben en el ingreso esperado todos los meses.', 'text-emerald-400'];
  $('alerta').textContent = texto; $('alerta').className = 'text-sm mb-3 ' + color;
}
$('reservas').addEventListener('change', e => {
  const d = e.target.dataset; if (d.p === undefined) return;
  const p = PLAN.proyectos[d.p], v = Math.max(0, Number(e.target.value) || 0);
  if (d.m) {
    p.cuotas = p.cuotas || {};
    if (e.target.value === '') delete p.cuotas[d.m]; else p.cuotas[d.m] = v;
  } else p[d.f] = v;
  cambio(); pintarReservas();
});
$('reservas').addEventListener('click', e => {
  const i = e.target.dataset.parejo; if (i === undefined) return;
  PLAN.proyectos[i].cuotas = {}; cambio(); pintarReservas();
});
function pintar() { pintarCats(); pintarProys(); pintarResumen(); }
function cambio() { sucio = true; $('msg').textContent = 'Hay cambios sin guardar.'; $('msg').className = 'text-sm text-amber-400'; }

$('cats').addEventListener('change', e => {
  const c = e.target.dataset.cat; if (c === undefined) return;
  PLAN.categorias[c] = Math.max(0, Number(e.target.value) || 0);
  cambio(); pintarCats(); pintarResumen();
});
$('proys').addEventListener('change', e => {
  const f = e.target.dataset.f, tr = e.target.closest('tr'); if (!f) return;
  const p = PLAN.proyectos[tr.dataset.i];
  p[f] = f === 'monto' ? Math.max(0, Number(e.target.value) || 0) : f === 'mes' ? Number(e.target.value) : e.target.value;
  const pagos = C.pagosDe(p), primero = pagos.findIndex(v => v > 0);
  if (primero >= 0 && (Number(p.desde) || 1) > primero + 1) p.desde = primero + 1;
  tr.querySelector('[data-tot]').textContent = money(C.totalProyecto(p));
  cambio(); pintarResumen();
});
$('proys').addEventListener('click', e => {
  const i = e.target.dataset.borrar; if (i === undefined) return;
  if (!confirm('¿Quitar "' + PLAN.proyectos[i].nombre + '"?')) return;
  PLAN.proyectos.splice(i, 1); cambio(); pintar();
});
const nuevoId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
$('agregar').addEventListener('click', () => {
  PLAN.proyectos.push({ id: nuevoId(), nombre: 'Nuevo gasto', categoria: 'Otros', frecuencia: 'unica', mes: 1, monto: 0 });
  cambio(); pintar();
});
$('importar').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const lista = JSON.parse(await file.text()).proyectos;
    if (!Array.isArray(lista)) throw new Error('falta la lista "proyectos"');
    for (const x of lista) {
      const p = { id: String(x.id || nuevoId()), nombre: String(x.nombre || 'Sin nombre'), categoria: String(x.categoria || 'Otros'),
        frecuencia: x.frecuencia in C.FRECUENCIAS ? x.frecuencia : 'unica', mes: Math.min(12, Math.max(1, Number(x.mes) || 1)), monto: Math.max(0, Number(x.monto) || 0),
        desde: Math.min(12, Math.max(1, Number(x.desde) || 1)), ahorrado: Math.max(0, Number(x.ahorrado) || 0),
        cuotas: Object.fromEntries(Object.entries(x.cuotas || {}).filter(([m, v]) => m >= 1 && m <= 12 && v >= 0).map(([m, v]) => [m, Number(v)])) };
      const k = PLAN.proyectos.findIndex(q => q.id === p.id);
      if (k >= 0) PLAN.proyectos[k] = p; else PLAN.proyectos.push(p);
    }
    cambio(); pintar();
  } catch (err) { alert('No se pudo importar: ' + err.message); }
  e.target.value = '';
});
$('metodo').addEventListener('change', e => { PLAN.metodo = e.target.value; calcularBase(false); cambio(); pintar(); });
$('ajuste').addEventListener('change', e => { PLAN.ajuste_pct = Number(e.target.value) || 0; cambio(); });
$('recalcular').addEventListener('click', () => {
  if (!confirm('Esto reemplaza los montos por categoría con el historial más el ajuste. ¿Continuar?')) return;
  calcularBase(true); cambio(); pintar();
});
$('ingreso').addEventListener('change', e => { PLAN.ingreso_mensual = Math.max(0, Number(e.target.value) || 0); cambio(); pintarResumen(); });
$('exportar').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(PLAN, null, 2)], { type: 'application/json' }));
  a.download = 'presupuesto-2027.json'; a.click(); URL.revokeObjectURL(a.href);
});
$('guardar').addEventListener('click', async () => {
  // "vinculos" no se incluye: se administra desde el dashboard y no debe sobrescribirse.
  const campos = ['anio', 'metodo', 'ajuste_pct', 'categorias', 'participacion', 'proyectos', 'ingreso_mensual', 'actualizado'];
  PLAN.anio = C.ANIO; PLAN.actualizado = new Date().toISOString();
  const data = Object.fromEntries(campos.map(k => [k, PLAN[k]]));
  try {
    await firebase.firestore().collection('config').doc(C.DOC_ID).set(data, { mergeFields: campos });
    sucio = false; $('msg').textContent = 'Guardado. Ya aparece en el dashboard.'; $('msg').className = 'text-sm text-emerald-400';
  } catch (err) { $('msg').textContent = 'Error al guardar: ' + err.message; $('msg').className = 'text-sm text-rose-400'; }
});
window.addEventListener('beforeunload', e => { if (sucio) e.preventDefault(); });

async function cargar() {
  const db = firebase.firestore();
  const [tx, ing, doc, cfg] = await Promise.all([
    db.collection('transacciones').get(), db.collection('ingresos').get(),
    db.collection('config').doc(C.DOC_ID).get(),
    fetch('./config/categorias.json').then(r => r.json()).catch(() => ({ categorias: [] })) ]);
  TX = tx.docs.map(d => Object.assign({}, d.data(), { _id: d.id }));
  INGRESOS = ing.docs.map(d => d.data());
  CATS = (cfg.categorias || []).map(c => c.nombre);
  const nuevo = !doc.exists || !doc.data().categorias;
  PLAN = Object.assign({ metodo: 'ult12', ajuste_pct: 0, categorias: {}, proyectos: [], ingreso_mensual: ingresoEsperado() }, doc.exists ? doc.data() : {});
  $('metodo').value = PLAN.metodo; $('ajuste').value = PLAN.ajuste_pct; $('ingreso').value = PLAN.ingreso_mensual;
  calcularBase(nuevo);
  for (const id of ['metodo', 'ajuste', 'ingreso', 'recalcular', 'agregar', 'importar', 'guardar']) $(id).disabled = !ADMIN;
  $('contenido').classList.remove('hidden');
  if (!ADMIN) $('estado').textContent = 'Modo consulta: solo un administrador puede modificar el presupuesto.';
  else if (nuevo) $('estado').textContent = 'Borrador calculado con su historial. Revíselo y presione "Guardar presupuesto".';
  else $('estado').classList.add('hidden');
  pintar();
}

firebase.initializeApp(FIREBASE_CONFIG);
firebase.auth().onAuthStateChanged(async user => {
  const est = $('estado');
  if (!user) { est.innerHTML = 'Inicie sesión en el <a class="text-sky-400 underline" href="./">dashboard</a> y vuelva a esta página.'; return; }
  try {
    const perfil = await firebase.firestore().collection('usuarios').doc(user.email.toLowerCase()).get();
    if (!perfil.exists) { est.textContent = 'La cuenta ' + user.email + ' no tiene acceso.'; return; }
    ADMIN = perfil.data().rol === 'admin';
    await cargar();
  } catch (e) { est.textContent = 'No se pudieron cargar los datos: ' + e.message; }
});
