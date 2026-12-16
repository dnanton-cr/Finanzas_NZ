// ahorros.js — ahorros buscados y mantenidos (piscina, transporte, etc.) y el cuadro "Aporte neto por persona".
// Se guardan en Firestore: config/ahorros { items: [...] } (las reglas de "config" ya lo permiten).

const SEMANAS_MES = 4;   // 4 semanas por mes, como en el ejemplo ($20 × 3 días × 4 semanas = $240)
let AHORROS = [];

async function cargarAhorros() {
  AHORROS = [];
  if (!firebase.apps.length) return;
  try {
    const d = await firebase.firestore().collection('config').doc('ahorros').get();
    if (d.exists && Array.isArray(d.data().items)) AHORROS = d.data().items;
  } catch (e) { console.warn('Ahorros no disponibles:', e.message); }
}
async function guardarAhorros() {
  await firebase.firestore().collection('config').doc('ahorros').set({ items: AHORROS });
}

// Ahorro mensual en USD de un renglón (monto × veces, según se repita por semana, mes o año).
function ahorroMensualUsd(a) {
  const base = (Number(a.monto_usd) || 0) * (Number(a.veces) || 1);
  return a.cada === 'semana' ? base * SEMANAS_MES : a.cada === 'anio' ? base / 12 : base;
}
function ahorroPersonaMes(persona, mes) {
  let t = 0;
  for (const a of AHORROS) if (a.persona === persona && (!a.desde || mes >= a.desde)) t += ahorroMensualUsd(a);
  return t;
}

// ── Cuadro en Resultados: ingresos + ahorro − gastos = aporte neto ──
function renderAporte() {
  const cont = document.getElementById('aporteTabla');
  if (!cont) return;
  const personas = listaPersonas();
  const gastoPor = agregar(t => t.persona, txDelMes());
  const filas = personas.map(p => {
    const ing = ingresoPersonaMes(p, mesActual), aho = ahorroPersonaMes(p, mesActual), gas = gastoPor[p] || 0;
    return { p, ing, aho, gas, neto: ing + aho - gas };
  });
  const tot = filas.reduce((s, f) => ({ ing: s.ing + f.ing, aho: s.aho + f.aho, gas: s.gas + f.gas, neto: s.neto + f.neto }), { ing: 0, aho: 0, gas: 0, neto: 0 });
  mkChart('chartAporte', {
    type: 'bar',
    data: { labels: filas.map(f => f.p), datasets: [
      { label: 'Ingresos', data: filas.map(f => f.ing), backgroundColor: '#38bdf8', stack: 'a' },
      { label: 'Ahorro', data: filas.map(f => f.aho), backgroundColor: '#34d399', stack: 'a' },
      { label: 'Gastos', data: filas.map(f => -f.gas), backgroundColor: '#f87171', stack: 'a' } ] },
    options: { indexAxis: 'y', maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94a3b8' } },
        tooltip: { callbacks: { label: c => c.dataset.label + ': ' + money(Math.abs(c.parsed.x)) } } },
      scales: { x: { stacked: true, ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                y: { stacked: true, ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });
  const col = v => v >= 0 ? 'text-emerald-400' : 'text-rose-400';
  const fila = (n, f, fuerte) => `<tr class="border-b border-slate-800 ${fuerte ? 'font-semibold' : ''}"><td class="py-1.5">${n}</td>
    <td class="text-right">${money(f.ing)}</td><td class="text-right text-emerald-400">${money(f.aho)}</td>
    <td class="text-right text-rose-400">${money(f.gas)}</td><td class="text-right ${col(f.neto)}">${money(f.neto)}</td></tr>`;
  cont.innerHTML = `<table class="w-full text-sm"><thead><tr class="text-xs text-slate-500 border-b border-slate-700 text-right">
    <th class="text-left py-1.5">Persona</th><th>Ingresos</th><th>+ Ahorro</th><th>− Gastos</th><th>= Aporte neto</th></tr></thead><tbody>`
    + filas.map(f => fila(f.p, f)).join('') + fila('Familia', tot, true) + '</tbody></table>';
}

// ── Formulario y lista (pestaña Ingresar datos) ──
function renderAhorros() {
  const sel = document.getElementById('ahPersona');
  if (sel && sel.options.length <= 1) sel.innerHTML = '<option value="">Persona…</option>' + listaPersonas().map(p => `<option>${esc(p)}</option>`).join('');
  const lista = document.getElementById('ahLista');
  if (!lista) return;
  const etiqueta = { semana: 'por semana', mes: 'por mes', anio: 'por año' };
  lista.innerHTML = AHORROS.map(a => {
    const m = ahorroMensualUsd(a);
    return `<div class="flex items-center justify-between gap-3 text-sm border-b border-slate-800/60 py-1.5">
      <span class="w-20 shrink-0 font-medium">${esc(a.persona)}</span>
      <span class="flex-1 truncate">${esc(a.nombre)} <span class="text-xs text-slate-500">${esc(a.detalle || '')}</span></span>
      <span class="text-emerald-400 shrink-0">${money(m)}/mes · ${money(m * 12)}/año</span>
      ${puedeEditar() ? `<button class="text-xs text-rose-400" onclick="borrarAhorro('${esc(a.id)}')" title="Borrar">✕</button>` : ''}</div>`;
  }).join('') || '<p class="text-sm text-slate-500">Todavía no hay ahorros registrados.</p>';
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

function leerAhorroForm() {
  const g = id => document.getElementById(id).value;
  const monto = parseFloat(g('ahMonto')), moneda = g('ahMoneda'), veces = parseFloat(g('ahVeces')) || 1, cada = g('ahCada');
  const monto_usd = convertirAUsd(monto, moneda);
  return { persona: g('ahPersona'), nombre: g('ahNombre').trim(), monto, moneda, monto_usd, veces, cada, desde: g('ahDesde') || '',
    detalle: `${moneda === 'CRC' ? '¢' : '$'}${monto.toLocaleString('en-US')} × ${veces} ${etiquetaVeces(cada)}` };
}
function etiquetaVeces(cada) { return cada === 'semana' ? 'veces/semana' : cada === 'anio' ? 'veces/año' : 'veces/mes'; }
function preverAhorro() {
  const a = leerAhorroForm(), el = document.getElementById('ahPrevio');
  if (!(a.monto > 0)) { el.textContent = ''; return; }
  const m = ahorroMensualUsd(a);
  el.textContent = `≈ ${money(m)} al mes · ${money(m * 12)} al año` + (a.cada === 'semana' ? ` (${SEMANAS_MES} semanas por mes)` : '');
}
document.getElementById('ahForm').addEventListener('input', preverAhorro);
document.getElementById('ahForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = document.getElementById('ahMsg'), a = leerAhorroForm();
  if (!a.persona || !a.nombre || !(a.monto > 0)) { msg.textContent = 'Complete persona, descripción y monto.'; msg.className = 'text-xs mt-2 text-rose-400'; return; }
  a.id = 'a' + Date.now().toString(36);
  try {
    AHORROS.push(a); await guardarAhorros();
    e.target.reset(); preverAhorro(); render();
    msg.textContent = 'Ahorro agregado.'; msg.className = 'text-xs mt-2 text-emerald-400';
  } catch (err) { AHORROS.pop(); msg.textContent = 'Error al guardar: ' + err.message; msg.className = 'text-xs mt-2 text-rose-400'; }
});
window.borrarAhorro = async id => {
  const previo = AHORROS;
  if (!confirm('¿Borrar este ahorro?')) return;
  try { AHORROS = AHORROS.filter(a => a.id !== id); await guardarAhorros(); render(); }
  catch (e) { AHORROS = previo; alert('No se pudo borrar: ' + e.message); }
};
