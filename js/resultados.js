// resultados.js — pestaña Resultados: KPIs, gráficos, matriz y tabla.

// ─────────────────────────── Render ───────────────────────────
const charts = {};
function mkChart(id, cfg) {
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(document.getElementById(id), cfg);
}

function renderKpis() {
  const txs = txDelMes();
  const total = txs.reduce((s, t) => s + usd(t), 0);
  const porCat = agregar(t => t.categoria, txs);
  const porPer = agregar(t => t.persona, txs);
  const topCat = Object.entries(porCat).sort((a,b) => b[1]-a[1])[0];
  const topPer = Object.entries(porPer).sort((a,b) => b[1]-a[1])[0];
  const presupTotal = PRESUPUESTO?.total ?? null;
  const dif = presupTotal != null ? total - presupTotal : null;
  const ingMes = ingresoTotalMes(mesActual);
  const hayIngreso = ingMes > 0;
  const balance = ingMes - total;

  const kpis = [
    { label: 'Gasto del mes', valor: money(total), sub: `${txs.length} transacciones` },
    { label: 'Ingresos del mes', valor: money(ingMes), sub: 'aportes (mensuales + esporádicos)' },
    { label: 'Balance del mes', valor: hayIngreso ? money(balance) : '—',
      sub: hayIngreso ? (balance >= 0 ? 'positivo' : 'negativo') : 'sin ingresos registrados',
      color: hayIngreso ? (balance >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-500' },
    { label: 'Presupuesto', valor: presupTotal != null ? money(presupTotal) : '—', sub: dif != null
        ? (dif <= 0 ? `Disponible ${money(-dif)}` : `Excedido ${money(dif)}`) : 'sin presupuesto',
      color: dif != null && dif > 0 ? 'text-rose-400' : 'text-emerald-400' },
    { label: 'Top categoría', valor: topCat ? topCat[0] : '—', sub: topCat ? money(topCat[1]) : '' },
    { label: 'Top persona', valor: topPer ? topPer[0] : '—', sub: topPer ? money(topPer[1]) : '' },
  ];
  document.getElementById('kpis').innerHTML = kpis.map(k => `
    <div class="card p-4">
      <div class="text-xs text-slate-400">${k.label}</div>
      <div class="text-xl font-bold text-white mt-1 ${k.color || ''}">${k.valor}</div>
      <div class="text-xs text-slate-500 mt-1">${k.sub}</div>
    </div>`).join('');
}

function renderCharts() {
  const txs = txDelMes();
  const porCat = agregar(t => t.categoria, txs);
  const porPer = agregar(t => t.persona, txs);
  const cats = Object.entries(porCat).sort((a,b) => b[1]-a[1]);
  const pers = Object.entries(porPer).sort((a,b) => b[1]-a[1]);
  const cols = ['#38bdf8','#34d399','#f472b6','#fbbf24','#a78bfa','#fb923c','#22d3ee','#e879f9','#4ade80','#f87171','#94a3b8','#facc15','#60a5fa'];

  mkChart('chartCategorias', {
    type: 'bar',
    data: { labels: cats.map(c => c[0]), datasets: [{ data: cats.map(c => c[1]), backgroundColor: cols, borderRadius: 6 }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false } },
      scales: { x: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                y: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });

  mkChart('chartPersonas', {
    type: 'doughnut',
    data: { labels: pers.map(p => p[0]), datasets: [{ data: pers.map(p => p[1]), backgroundColor: cols, borderWidth: 0 }] },
    options: { cutout: '60%', plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', boxWidth: 10 } } } }
  });

  // Evolución mensual (todos los datos) — gasto vs presupuesto
  const porMes = agregar(t => t.mes, TX);
  const meses = Object.keys(porMes).filter(Boolean).filter(dentroDelCorte).sort();
  mkChart('chartMeses', {
    type: 'line',
    data: { labels: meses.map(m => nombreMes(m)),
      datasets: [
        { label: 'Gasto', data: meses.map(m => porMes[m]),
          borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.15)',
          fill: true, tension: 0.35, borderWidth: 2, pointRadius: 4, pointBackgroundColor: '#38bdf8' },
        { label: 'Presupuesto', data: meses.map(m => (presupuestoDe(m)?.total) || 0),
          borderColor: '#94a3b8', borderDash: [6, 4], fill: false, tension: 0.35, borderWidth: 2, pointRadius: 0 }
      ] },
    options: { plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: { y: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });
}

// Balance (ingreso − gasto) por mes, en el tiempo.
function renderBalance() {
  const porMes = agregar(t => t.mes, TX);
  const corte = corteIngresos();
  const mesesTx = Object.keys(porMes).filter(Boolean).sort();
  let excluidos = 0;
  const datos = [];
  // Solo se grafica el balance de meses que tienen ingreso Y gasto registrados.
  for (const m of mesesTx) {
    const gasto = porMes[m] || 0;
    const ingreso = ingresoTotalMes(m);
    if (gasto > 0 && ingreso > 0) datos.push({ mes: m, gasto, ingreso, balance: ingreso - gasto });
    else if (gasto > 0) excluidos++;
  }
  const cols = datos.map(d => d.balance >= 0 ? 'rgba(52,211,153,0.85)' : 'rgba(244,63,94,0.85)');
  mkChart('chartBalance', {
    type: 'bar',
    data: { labels: datos.map(d => nombreMes(d.mes)),
      datasets: [{ label: 'Balance', data: datos.map(d => d.balance), backgroundColor: cols, borderRadius: 6 }] },
    options: { plugins: { legend: { display: false },
        tooltip: { callbacks: { label: ctx => {
          const d = datos[ctx.dataIndex];
          return ['Balance ' + money(d.balance), 'Ingreso ' + money(d.ingreso), 'Gasto ' + money(d.gasto)];
        } } } },
      scales: { y: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });
  const nota = document.getElementById('balanceNota');
  if (nota) {
    const partes = [];
    if (excluidos > 0) partes.push(excluidos + ' mes(es) con gastos pero sin ingresos registrados se excluyeron del gráfico');
    if (corte) partes.push('ingresos considerados desde ' + nombreMes(corte));
    nota.textContent = partes.length ? partes.join(' · ') + '.' : '';
  }
}

function barra(actual, presup) {
  const pct = presup > 0 ? Math.min(100, actual / presup * 100) : 0;
  const excede = actual > presup;
  const color = excede ? 'bg-rose-500' : 'bg-emerald-500';
  return `
    <div class="flex justify-between text-xs mb-1">
      <span class="text-slate-300">${presup != null ? money(actual) : ''}</span>
      <span class="text-slate-500">${presup != null ? 'de ' + money(presup) : ''}</span>
    </div>
    <div class="h-2 bg-slate-800 rounded-full overflow-hidden">
      <div class="h-full ${color} rounded-full" style="width:${pct}%"></div>
    </div>`;
}

// Evolución mensual del gasto por persona (una línea por integrante)
function renderPersonasMes() {
  const meses = [...new Set(TX.map(t => t.mes).filter(Boolean))].filter(dentroDelCorte).sort();
  const personas = [...new Set(TX.map(t => t.persona).filter(Boolean))].sort();
  const colorPer = { 'Daniel': '#38bdf8', 'Matías': '#34d399', 'Karin': '#f472b6', 'Iker': '#fbbf24' };
  const paleta = ['#38bdf8', '#34d399', '#f472b6', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee'];
  const cell = {};
  for (const t of TX) {
    if (!t.mes || !t.persona) continue;
    const k = t.persona + '|' + t.mes;
    cell[k] = (cell[k] || 0) + (t.monto_usd || 0);
  }
  const datasets = personas.map((p, i) => {
    const c = colorPer[p] || paleta[i % paleta.length];
    return {
      label: p,
      data: meses.map(m => cell[p + '|' + m] || 0),
      borderColor: c,
      backgroundColor: c + '22',
      fill: false,
      tension: 0.35,
      borderWidth: 2,
      pointRadius: 3,
      pointBackgroundColor: c
    };
  });
  mkChart('chartPersonasMes', {
    type: 'line',
    data: { labels: meses.map(m => nombreMes(m)), datasets },
    options: { plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: { y: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });
}

function categoriasAlta() {
  const meses = [...new Set(TX.map(t => t.mes).filter(Boolean))].filter(dentroDelCorte).sort();
  const cats = [...new Set(TX.map(t => t.categoria).filter(Boolean))];
  const tot = {}, cell = {};
  for (const t of TX) {
    if (!t.categoria) continue;
    if (!dentroDelCorte(t.mes)) continue;
    tot[t.categoria] = (tot[t.categoria] || 0) + (t.monto_usd || 0);
    if (t.mes) { const k = t.categoria + '|' + t.mes; cell[k] = (cell[k] || 0) + (t.monto_usd || 0); }
  }
  const umbral = Object.values(tot).reduce((a, b) => a + b, 0) / Math.max(1, cats.length);
  const altas = cats.filter(c => tot[c] >= umbral).sort((a, b) => tot[b] - tot[a]);
  return { meses, altas, cell };
}

// Normaliza una descripción a un nombre de comercio corto (primeras 2 palabras).
function limpiarComercio(d) {
  let s = String(d || '').replace(/_/g, ' ');
  s = s.replace(/^DLC\*?\s*/i, '');
  s = s.replace(/\s+[A-Z]{3}$/, '');
  s = s.replace(/\b\d{4,}\b/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.split(' ').filter(Boolean).slice(0, 2).join(' ');
}

function comercioTop(categoria) {
  const cuenta = {};
  for (const t of TX) {
    if (t.categoria !== categoria) continue;
    if (!dentroDelCorte(t.mes)) continue;
    const c = limpiarComercio(t.descripcion);
    if (!c) continue;
    cuenta[c] = cuenta[c] || { total: 0, meses: new Set() };
    cuenta[c].total++;
    if (t.mes) cuenta[c].meses.add(t.mes);
  }
  let top = null;
  for (const [nombre, x] of Object.entries(cuenta)) {
    if (!top || x.total > top.total) top = { nombre, total: x.total, meses: x.meses.size };
  }
  if (top) top.avg = Math.round(top.total / Math.max(1, top.meses));
  return top;
}

const titleCase = s => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

function renderAltas() {
  const a = categoriasAlta();
  const cols = ['#f472b6', '#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#22d3ee'];
  const datasets = a.altas.map((c, i) => ({
    label: c,
    data: a.meses.map(m => a.cell[c + '|' + m] || 0),
    borderColor: cols[i % cols.length],
    backgroundColor: cols[i % cols.length] + '22',
    fill: false, tension: 0.35, borderWidth: 2, pointRadius: 3, pointBackgroundColor: cols[i % cols.length]
  }));
  mkChart('chartAltas', {
    type: 'line',
    data: { labels: a.meses.map(m => nombreMes(m)), datasets },
    options: { plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: { y: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });

  const cont = document.getElementById('comerciosAltas');
  if (!cont) return;
  cont.innerHTML = a.altas.map(c => {
    const top = comercioTop(c);
    if (!top) return '';
    return '<div class="flex items-center justify-between gap-3 text-sm border-b border-slate-800/60 pb-2">'
      + '<span class="text-slate-300 font-medium">' + c + '</span>'
      + '<span class="text-xs text-slate-400 text-right">' + titleCase(top.nombre) + ' · ' + top.total + ' tx · ~' + top.avg + '/mes</span>'
      + '</div>';
  }).join('');
}

function renderComparacion() {
  const personas = listaPersonas();
  const gastoPor = agregar(t => t.persona, txDelMes());
  const gastos = personas.map(p => gastoPor[p] || 0);
  const ingresos = personas.map(p => ingresoPersonaMes(p, mesActual));
  mkChart('chartIngresos', {
    type: 'bar',
    data: { labels: personas, datasets: [
      { label: 'Gasto', data: gastos, backgroundColor: '#f87171', borderRadius: 4 },
      { label: 'Ingreso', data: ingresos, backgroundColor: '#34d399', borderRadius: 4 }
    ]},
    options: { plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: { y: { ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } } } }
  });
  const cont = document.getElementById('comparacionPersonas');
  if (!cont) return;
  if (INGRESOS.length && ingresoTotalMes(mesActual) === 0) {
    cont.innerHTML = '<p class="text-sm text-slate-500">Sin ingresos registrados para este mes.</p>';
    return;
  }
  cont.innerHTML = personas.map(p => {
    const g = gastoPor[p] || 0;
    const ing = ingresoPersonaMes(p, mesActual);
    const neto = ing - g;
    const color = neto >= 0 ? 'text-emerald-400' : 'text-rose-400';
    return '<div class="flex items-center justify-between gap-3 text-sm border-b border-slate-800/60 pb-2">'
      + '<span class="text-slate-200 font-medium w-20 shrink-0">' + p + '</span>'
      + '<span class="text-xs text-slate-400 shrink-0">Gasto ' + money(g) + '</span>'
      + '<span class="text-xs text-slate-400 shrink-0">Ingreso ' + money(ing) + '</span>'
      + '<span class="text-sm font-semibold shrink-0 ' + color + '">' + money(neto) + '</span>'
      + '</div>';
  }).join('');
}

function renderPresupuesto() {
  const txs = txDelMes();
  const porPer = agregar(t => t.persona, txs);
  const porCat = agregar(t => t.categoria, txs);

  const perEl = document.getElementById('presupuestoPersonas');
  const pp = PRESUPUESTO?.por_persona;
  const resumenEl = document.getElementById('presuResumen');
  if (!pp) {
    perEl.innerHTML = '<p class="text-sm text-slate-500">Sin presupuesto configurado. Crea <code>config/presupuesto.json</code> o un doc <code>presupuesto/YYYY-MM</code> en Firestore.</p>';
    if (resumenEl) resumenEl.textContent = '';
  } else {
    const ICONO = 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z';
    let totalGasto = 0, totalTope = 0, excedidos = 0;
    perEl.innerHTML = Object.keys(pp).map((p, i) => {
      const gasto = porPer[p] || 0;
      const tope = pp[p] || 0;
      totalGasto += gasto; totalTope += tope;
      const pct = tope > 0 ? (gasto / tope) * 100 : (gasto > 0 ? 100 : 0);
      const excede = gasto > tope;
      if (excede) excedidos++;
      const color = excede ? '#f43f5e' : '#34d399';
      const relleno = Math.min(pct, 100);
      const hh = 24 * relleno / 100;
      const yy = 24 - hh;
      const detalle = tope > 0
        ? Math.round(pct) + '%' + (excede ? ' · excedido ' + money(gasto - tope) : ' · disponible ' + money(tope - gasto))
        : (gasto > 0 ? 'sin tope definido' : 'sin tope definido');
      return `<div class="flex items-center gap-3 py-1">
        <div class="w-10 h-10 shrink-0" title="${Math.round(pct)}% del presupuesto">
          <svg viewBox="0 0 24 24" class="w-full h-full" aria-hidden="true">
            <defs><clipPath id="clipPer${i}"><path d="${ICONO}"/></clipPath></defs>
            <path d="${ICONO}" fill="#1c2740"/>
            <g clip-path="url(#clipPer${i})"><rect x="0" y="${yy.toFixed(2)}" width="24" height="${hh.toFixed(2)}" fill="${color}"/></g>
            <path d="${ICONO}" fill="none" stroke="#3b4a6b" stroke-width="0.4"/>
          </svg>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-slate-200 truncate">${p}</span>
            <span class="text-xs ${excede ? 'text-rose-400' : 'text-emerald-400'}">${money(gasto)} / ${money(tope)}</span>
          </div>
          <div class="text-xs text-slate-500 truncate">${detalle}</div>
        </div>
      </div>`;
    }).join('');
    if (resumenEl) {
      resumenEl.textContent = money(totalGasto) + ' de ' + money(totalTope) + (excedidos ? ' · ' + excedidos + ' excedido(s)' : ' · todo en orden');
      resumenEl.className = 'text-xs ' + (excedidos ? 'text-rose-400' : 'text-emerald-400');
    }
  }

  const catEl = document.getElementById('presupuestoCategorias');
  const pc = PRESUPUESTO?.por_categoria;
  if (!pc) {
    catEl.innerHTML = '<p class="text-sm text-slate-500">Sin presupuesto por categoría.</p>';
  } else {
    catEl.innerHTML = Object.keys(pc).map(c => `
      <div>
        <div class="flex justify-between text-sm mb-1">
          <span class="text-slate-200">${c}</span>
          <span class="text-xs ${(porCat[c]||0) > pc[c] ? 'text-rose-400' : 'text-emerald-400'}">${money(porCat[c]||0)} / ${money(pc[c])}</span>
        </div>
        ${barra(porCat[c]||0, pc[c])}
      </div>`).join('');
  }
}

function opcionesCategoria(actual) {
  const lista = [...new Set([...(CATEGORIAS || []), actual].filter(Boolean))].sort();
  return lista.map(c => `<option ${c === actual ? 'selected' : ''}>${c}</option>`).join('');
}
function selectCategoria(t) {
  if (!puedeEditar()) return `<span class="text-xs text-slate-400">${t.categoria || ''}</span>`;
  const id = t._id || '';
  return `<select data-cat="${id}" onchange="cambiarCategoria('${id}', this.value)" class="bg-slate-800 border border-slate-700 rounded px-1 py-0.5 text-xs">${opcionesCategoria(t.categoria)}</select>`;
}
window.cambiarCategoria = async (id, nueva) => {
  if (!puedeEditar()) return;
  const t = TX.find(x => x._id === id);
  if (!t) return;
  const previa = t.categoria;
  t.categoria = nueva;
  const otros = (CONFIG && CONFIG.otros_nombre) || 'Otros';
  const k = normDesc(t.descripcion);
  if (nueva && nueva !== otros) { if (k) APRENDIDAS.set(k, nueva); }
  else if (k && APRENDIDAS.get(k) === previa) { APRENDIDAS.delete(k); }
  if (firebase.apps.length && id) {
    try { await firebase.firestore().collection('transacciones').doc(id).update({ categoria: nueva }); }
    catch (e) { console.warn('No se pudo actualizar en Firestore:', e.message); }
  }
  render();
};

// ── Matriz: gasto por categoría × mes ──
function matrizCategoriaMes() {
  const meses = [...new Set(TX.map(t => t.mes).filter(Boolean))].filter(dentroDelCorte).sort();
  const cats = [...new Set(TX.map(t => t.categoria).filter(Boolean))].sort();
  const cell = {};
  for (const t of TX) {
    if (!t.mes || !t.categoria) continue;
    if (!dentroDelCorte(t.mes)) continue;
    const k = t.categoria + '|' + t.mes;
    cell[k] = (cell[k] || 0) + (t.monto_usd || 0);
  }
  const filas = cats.map(c => {
    const serie = meses.map(m => cell[c + '|' + m] ?? null);
    const valores = serie.filter(v => v != null);
    const total = valores.reduce((a, b) => a + b, 0);
    return { categoria: c, serie, total, promedio: valores.length ? total / valores.length : 0 };
  }).sort((a, b) => b.total - a.total);
  const totalPorMes = meses.map(m => cats.reduce((s, c) => s + (cell[c + '|' + m] || 0), 0));
  const granTotal = totalPorMes.reduce((a, b) => a + b, 0);
  return { meses, filas, totalPorMes, granTotal };
}

function sparklineSvg(serie, color) {
  const vals = serie.filter(v => v != null);
  if (vals.length < 2) return '<span class="text-slate-600 text-xs">—</span>';
  const w = 64, h = 20, pad = 2;
  const min = Math.min(...vals), max = Math.max(...vals);
  const rng = (max - min) || 1;
  const pts = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - 2 * pad);
    const y = h - pad - ((v - min) / rng) * (h - 2 * pad);
    return x.toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="inline-block"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function tendenciaInfo(serie) {
  const vals = serie.filter(v => v != null);
  if (vals.length < 2) return { color: '#475569', dir: '—' };
  const a = vals.slice(0, 2).reduce((x, y) => x + y, 0) / 2;
  const b = vals.slice(-2).reduce((x, y) => x + y, 0) / 2;
  const sube = b > a;
  return { color: sube ? '#34d399' : '#f87171', dir: sube ? '↑' : '↓' };
}

function renderMatriz() {
  const m = matrizCategoriaMes();
  const head = document.getElementById('matrizHead');
  const body = document.getElementById('matrizBody');
  if (!head || !body) return;

  head.innerHTML = '<tr class="text-left text-slate-500 text-xs uppercase tracking-wide border-b border-slate-700">'
    + '<th class="py-2 pr-3 sticky left-0 bg-[#111a2e]">Categoría</th>'
    + '<th class="py-2 pr-3">Prioridad</th>'
    + '<th class="py-2 pr-3 text-right">Promedio</th>'
    + '<th class="py-2 pr-3">Tendencia</th>'
    + '<th class="py-2 pr-3 text-right">Total</th>'
    + m.meses.map(ms => `<th class="py-2 pr-3 text-right">${nombreMes(ms)}</th>`).join('')
    + '</tr>';

  const umbral = m.granTotal / Math.max(1, m.filas.length);
  body.innerHTML = m.filas.map(f => {
    const tn = tendenciaInfo(f.serie);
    const alta = f.total >= umbral;
    return '<tr class="border-b border-slate-800/60 hover:bg-slate-800/40">'
      + `<td class="py-1.5 pr-3 font-medium text-slate-200 whitespace-nowrap sticky left-0 bg-[#111a2e]">${f.categoria}</td>`
      + `<td class="py-1.5 pr-3 text-xs ${alta ? 'text-emerald-400 font-medium' : 'text-slate-500'}">${alta ? 'Alta' : 'Baja'}</td>`
      + `<td class="py-1.5 pr-3 text-right text-xs text-slate-400">${money(f.promedio)}</td>`
      + `<td class="py-1.5 pr-3 whitespace-nowrap">${sparklineSvg(f.serie, tn.color)} <span class="text-xs" style="color:${tn.color}">${tn.dir}</span></td>`
      + `<td class="py-1.5 pr-3 text-right font-medium text-slate-200">${money(f.total)}</td>`
      + f.serie.map(v => `<td class="py-1.5 pr-3 text-right text-xs ${v == null ? 'text-slate-700' : 'text-slate-400'}">${v == null ? '·' : money(v)}</td>`).join('')
      + '</tr>';
  }).join('')
    + '<tr class="border-t-2 border-slate-600">'
    + '<td class="py-2 pr-3 font-semibold text-slate-200 whitespace-nowrap sticky left-0 bg-[#111a2e]">Total</td>'
    + '<td colspan="3"></td>'
    + `<td class="py-2 pr-3 text-right font-bold text-white">${money(m.granTotal)}</td>`
    + m.totalPorMes.map(v => `<td class="py-2 pr-3 text-right font-semibold text-slate-200">${money(v)}</td>`).join('')
    + '</tr>';
}

function renderTabla() {
  const fp = document.getElementById('filtroPersona').value;
  const fc = document.getElementById('filtroCategoria').value;
  const ft = document.getElementById('filtroTexto').value.toLowerCase();
  const txs = txDelMes()
    .filter(t => !fp || t.persona === fp)
    .filter(t => !fc || t.categoria === fc)
    .filter(t => !ft || t.descripcion.toLowerCase().includes(ft))
    .sort((a,b) => (b.fecha||'').localeCompare(a.fecha||''));

  document.getElementById('txCount').textContent = `(${txs.length})`;
  document.getElementById('txBody').innerHTML = txs.slice(0, 300).map(t => `
    <tr class="hover:bg-slate-800/50">
      <td class="py-2 pr-3 text-slate-400 whitespace-nowrap">${t.fecha || ''}</td>
      <td class="py-2 pr-3"><span class="px-2 py-0.5 rounded-full text-xs bg-slate-800 text-slate-200">${t.persona}</span></td>
      <td class="py-2 pr-3 text-slate-300">${(t.descripcion||'').replace(/_/g,' ')}</td>
      <td class="py-1 pr-3">${selectCategoria(t)}</td>
      <td class="py-2 pr-3 text-xs text-slate-500">${t.lugar || ''}</td>
      <td class="py-2 text-right font-medium whitespace-nowrap ${(t.monto||0) < 0 ? 'text-emerald-400' : 'text-slate-200'}">${money2(t.monto_usd)}${t.moneda !== 'USD' ? '<div class="text-xs text-slate-500 font-normal">'+native(t)+'</div>' : ''}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="py-4 text-center text-slate-500">Sin transacciones</td></tr>';
}

function poblarSelectores() {
  const todos = [...new Set(TX.map(t => t.mes).filter(Boolean))].sort().reverse();
  const visibles = todos.filter(dentroDelCorte);
  const meses = visibles.length ? visibles : todos;
  const sel = document.getElementById('mesSel');
  sel.innerHTML = meses.map(m => `<option value="${m}">${nombreMes(m)}</option>`).join('');
  if (!meses.includes(mesActual)) mesActual = meses[0] || null;
  sel.value = mesActual || '';

  const personas = [...new Set(TX.map(t => t.persona))].sort();
  const cats = [...new Set(TX.map(t => t.categoria))].sort();
  document.getElementById('filtroPersona').innerHTML = '<option value="">Todas las personas</option>' + personas.map(p => `<option>${p}</option>`).join('');
  document.getElementById('filtroCategoria').innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c => `<option>${c}</option>`).join('');
}
