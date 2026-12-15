// plan-panel.js — Pestaña "Presupuesto 2027" del dashboard: avance real vs. plan.
// Usa las variables globales de index.html (TX, puedeEditar) y PlanCore.
(function () {
  const C = PlanCore, money = C.money, esc = C.esc;
  const $ = id => document.getElementById(id);
  let PLAN = null, HASTA = null, ABIERTO = null, chart = null, filtro = '';
  const ref = () => firebase.firestore().collection('config').doc(C.DOC_ID);

  async function cargar() {
    PLAN = null;
    if (!firebase.apps.length) return;
    try {
      const d = await ref().get();
      if (d.exists && d.data().categorias) PLAN = d.data();
    } catch (e) { console.warn('Presupuesto 2027 no disponible:', e.message); }
  }

  // Último mes de 2027 con gastos cargados (0 = aún no hay).
  function ultimoMes() {
    return TX.reduce((u, t) => (t.mes && t.mes.startsWith(C.ANIO + '-')) ? Math.max(u, Number(t.mes.slice(5, 7))) : u, 0);
  }

  const barra = (real, plan) => {
    const pct = plan > 0 ? Math.min(100, Math.max(0, real / plan * 100)) : (real > 0 ? 100 : 0);
    return `<div class="h-2 bg-slate-800 rounded-full overflow-hidden"><div class="h-full rounded-full ${real > plan + 0.5 ? 'bg-rose-500' : 'bg-emerald-500'}" style="width:${pct}%"></div></div>`;
  };
  const kpi = (l, v, s, color) => `<div class="card p-4"><p class="text-xs text-slate-400">${l}</p><p class="text-2xl font-bold ${color || 'text-white'}">${v}</p><p class="text-xs text-slate-500">${s}</p></div>`;

  function listaGastos(x) {
    const vinc = PLAN.vinculos || {};
    const q = filtro.toLowerCase();
    const cand = TX.filter(t => (!vinc[t._id] || vinc[t._id] === x.p.id)
        && (!q || (t.descripcion + ' ' + t.categoria + ' ' + t.fecha).toLowerCase().includes(q)))
      .sort((a, b) => (vinc[b._id] === x.p.id) - (vinc[a._id] === x.p.id) || String(b.fecha).localeCompare(String(a.fecha)))
      .slice(0, 40);
    return cand.map(t => `<label class="flex items-center gap-2 text-xs py-1 border-b border-slate-800">
        <input type="checkbox" data-tx="${esc(t._id)}" ${vinc[t._id] === x.p.id ? 'checked' : ''}>
        <span class="text-slate-500">${esc(t.fecha)}</span><span class="flex-1 truncate">${esc(t.descripcion)}</span><span>${money(t.monto_usd)}</span></label>`).join('')
      || '<p class="text-xs text-slate-500">Sin coincidencias.</p>';
  }

  function render() {
    const el = $('planContenido');
    if (!el) return;
    if (!PLAN) {
      el.innerHTML = `<div class="card p-6 text-sm text-slate-300">Todavía no hay un presupuesto 2027 guardado.
        <a href="presupuesto.html" class="text-sky-400 underline">Crearlo ahora</a>.</div>`;
      return;
    }
    const ult = ultimoMes();
    const hasta = HASTA == null ? ult : HASTA;
    const s = C.seguimiento(PLAN, TX, hasta);
    const dif = s.realRegular - s.planRegular;
    const difProy = s.proyeccion - s.planAnual;
    const opciones = ['<option value="0">Antes de iniciar</option>', ...C.MESES.map((m, i) => `<option value="${i + 1}">${m} ${C.ANIO}</option>`)].join('');

    el.innerHTML = `
      <div class="flex flex-wrap items-center gap-3 mb-4">
        <label class="text-sm text-slate-400">Comparar hasta
          <select id="planHasta" class="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm">${opciones}</select></label>
        <a href="presupuesto.html" class="ml-auto text-xs px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sky-300">✏️ Editar presupuesto</a>
      </div>
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        ${kpi('Presupuesto anual', money(s.planAnual), 'proyectos: ' + money(s.totalProyectos))}
        ${kpi('Día a día a la fecha', hasta ? money(s.realRegular) : '—', hasta ? 'plan ' + money(s.planRegular) : 'el año no ha iniciado')}
        ${kpi('Diferencia día a día', hasta ? money(Math.abs(dif)) : '—', hasta ? (Math.round(dif) === 0 ? 'igual al plan' : dif > 0 ? 'por encima del plan' : 'por debajo del plan') : '', !hasta ? 'text-slate-500' : dif > 0 ? 'text-rose-400' : 'text-emerald-400')}
        ${kpi('Proyección de cierre', money(s.proyeccion), hasta ? money(Math.abs(difProy)) + (difProy > 0 ? ' sobre' : ' bajo') + ' el presupuesto' : 'según el plan', difProy > 0.5 ? 'text-rose-400' : 'text-emerald-400')}
      </section>
      <section class="card p-5 mb-6">
        <h2 class="text-sm font-semibold text-slate-300 mb-3">Acumulado 2027: real vs. plan</h2>
        <div class="h-72"><canvas id="chartPlan"></canvas></div>
      </section>
      <section class="card p-5 mb-6">
        <h2 class="text-sm font-semibold text-slate-300 mb-3">Proyectos y gastos poco frecuentes <span class="text-slate-500 font-normal">· pagado ${money(s.pagadoProyectos)} de ${money(s.totalProyectos)}</span></h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${s.proyectos.map(x => {
          const atrasado = x.vence - x.pagado > 0.5;
          const estado = x.pagado > x.total + 0.5 ? ['Excedido', 'text-rose-400'] : x.pagado >= x.total - 0.5 && x.total ? ['Completo', 'text-emerald-400']
            : atrasado ? ['Vencido sin registrar ' + money(x.vence - x.pagado), 'text-amber-400'] : ['En plazo', 'text-slate-400'];
          const cuando = C.FRECUENCIAS[x.p.frecuencia] ? x.p.frecuencia + ' desde ' + C.MESES[x.p.mes - 1] : C.MESES[x.p.mes - 1] + ' ' + C.ANIO;
          const r = C.reserva(x.p), mesRef = Math.max(1, hasta);
          const apartado = (Number(x.p.ahorrado) || 0) + C.suma(r.cuotas.slice(0, mesRef));
          const sig = hasta < 12 ? r.cuotas[hasta] : 0;
          return `<div class="border border-slate-800 rounded-xl p-3">
            <div class="flex justify-between gap-2 text-sm"><span class="font-medium">${esc(x.p.nombre)}</span><span class="text-xs ${estado[1]}">${estado[0]}</span></div>
            <p class="text-xs text-slate-500 mb-2">${esc(cuando)} · ${esc(x.p.categoria)} · ${money(x.pagado)} de ${money(x.total)}</p>
            ${barra(x.pagado, x.total)}
            <p class="text-xs text-sky-300 mt-2">Según plan, apartado a ${C.MESES[mesRef - 1]}: ${money(apartado)}${sig > 0.5 ? ' · cuota de ' + C.MESES[hasta] + ': ' + money(sig) : ''}</p>
            ${r.faltantes.map(f => `<p class="text-xs text-rose-400">La reserva queda corta ${money(f.monto)} en ${C.MESES[f.mes - 1]}</p>`).join('')}
            ${puedeEditar() ? `<button data-abrir="${esc(x.p.id)}" class="text-xs text-sky-400 mt-2">${ABIERTO === x.p.id ? 'Cerrar' : 'Asignar gastos (' + x.tx.length + ')'}</button>` : ''}
            ${ABIERTO === x.p.id ? `<input id="planFiltro" placeholder="Buscar descripción, categoría o fecha…" value="${esc(filtro)}" class="w-full mt-2 mb-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs">
              <div id="planLista" class="max-h-56 overflow-y-auto">${listaGastos(x)}</div>` : ''}
          </div>`;
        }).join('') || '<p class="text-sm text-slate-500">No hay proyectos en el presupuesto.</p>'}</div>
      </section>
      <section class="card p-5">
        <h2 class="text-sm font-semibold text-slate-300 mb-3">Día a día por categoría (acumulado)</h2>
        ${hasta ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">${s.categorias.filter(c => c.plan || c.real).map(c => `
          <div><div class="flex justify-between text-xs mb-1"><span>${esc(c.nombre)}</span><span class="text-slate-500">${money(c.real)} de ${money(c.plan)}</span></div>${barra(c.real, c.plan)}</div>`).join('')}</div>`
          : '<p class="text-sm text-slate-500">Se llenará cuando cargue gastos de 2027.</p>'}
      </section>`;

    $('planHasta').value = String(hasta);
    let p = 0, r = 0;
    const acPlan = s.meses.map(m => p += m.total);
    const acReal = s.meses.slice(0, ult).map(m => r += m.realRegular + m.realProyectos);
    if (chart) chart.destroy();
    chart = new Chart($('chartPlan'), {
      type: 'line',
      data: { labels: C.MESES, datasets: [
        { label: 'Real (2027)', data: acReal, borderColor: '#38bdf8', backgroundColor: '#38bdf8', borderWidth: 2 },
        { label: 'Plan', data: acPlan, borderColor: '#94a3b8', borderDash: [6, 4], borderWidth: 2, pointRadius: 0 } ] },
      options: { maintainAspectRatio: false, animation: false, plugins: { legend: { labels: { color: '#94a3b8' } } },
        scales: { x: { ticks: { color: '#94a3b8' } }, y: { beginAtZero: true, ticks: { color: '#64748b', callback: v => money(v) }, grid: { color: '#1f2a44' } } } }
    });
  }

  // Vincula o desvincula un gasto. Se guarda en el plan, así no se pierde al volver a subir un estado.
  async function vincular(txId, proyectoId, marcado) {
    PLAN.vinculos = PLAN.vinculos || {};
    try {
      await ref().update({ ['vinculos.' + txId]: marcado ? proyectoId : firebase.firestore.FieldValue.delete() });
      if (marcado) PLAN.vinculos[txId] = proyectoId; else delete PLAN.vinculos[txId];
    } catch (e) { alert('No se pudo guardar: ' + e.message); }
    render();
  }

  document.addEventListener('change', e => {
    if (e.target.id === 'planHasta') { HASTA = Number(e.target.value); render(); }
    else if (e.target.dataset && e.target.dataset.tx) vincular(e.target.dataset.tx, ABIERTO, e.target.checked);
  });
  document.addEventListener('click', e => {
    const id = e.target.dataset && e.target.dataset.abrir;
    if (!id) return;
    ABIERTO = ABIERTO === id ? null : id; filtro = ''; render();
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'planFiltro') return;
    filtro = e.target.value;
    $('planLista').innerHTML = listaGastos(C.seguimiento(PLAN, TX, 0).proyectos.find(x => x.p.id === ABIERTO));
  });

  window.PlanPanel = { cargar, render, presupuestoDe: mes => C.presupuestoDelMes(PLAN, mes) };
})();
