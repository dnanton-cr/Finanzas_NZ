// datos.js — lectura de Firestore, ingresos, presupuesto y agregaciones.

let CONFIG = null;   // categorias.json (personas, categorias, tasas)

async function cargarConfig() {
  if (CONFIG) return CONFIG;
  try { CONFIG = await (await fetch('./config/categorias.json')).json(); }
  catch (e) { CONFIG = { personas: {}, categorias: [], tasa_usd_crc: USD_CRC, tasa_eur_usd: EUR_USD }; }
  return CONFIG;
}

// Aprende la categoría de cada descripción a partir de las transacciones ya existentes
// (prioridad: la asignación más reciente, ignorando 'Otros').
function construirAprendidas() {
  APRENDIDAS = new Map();
  const otros = (CONFIG && CONFIG.otros_nombre) || 'Otros';
  const ordenadas = [...TX].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  for (const t of ordenadas) {
    const c = t.categoria;
    if (!c || c === otros) continue;
    const k = normDesc(t.descripcion);
    if (k && k.length >= 4 && !APRENDIDAS.has(k)) APRENDIDAS.set(k, c);
  }
}
function construirCatalogos() {
  const cfgCats = (CONFIG && CONFIG.categorias) ? CONFIG.categorias.map(c => c.nombre) : [];
  const txCats = [...new Set(TX.map(t => t.categoria).filter(Boolean))];
  CATEGORIAS = [...new Set([...cfgCats, ...txCats])].sort();
  construirAprendidas();
}

// Corrige en Firestore los nombres de persona no canónicos (DANIEL LUIS → Daniel, etc.).
async function corregirPersonas() {
  if (!puedeEditar()) return;
  if (!firebase.apps.length || !CONFIG || !CONFIG.personas) return;
  const aCorregir = TX.filter(t =>
    t.persona && t._id && FinanzasParser.normalizarPersona(t.persona, CONFIG) !== t.persona);
  if (!aCorregir.length) return;
  const db = firebase.firestore();
  try {
    let batch = db.batch(); let ops = 0;
    for (const t of aCorregir) {
      const correcto = FinanzasParser.normalizarPersona(t.persona, CONFIG);
      t.persona = correcto;
      batch.update(db.collection('transacciones').doc(t._id), { persona: correcto });
      ops++;
      if (ops % 450 === 0) { await batch.commit(); batch = db.batch(); }
    }
    if (ops % 450 !== 0) await batch.commit();
    if (ops) console.log('Corregidos ' + ops + ' nombres de persona no canónicos.');
  } catch (e) { console.warn('No se pudieron corregir nombres:', e.message); }
}

// Carga el registro de estados de cuenta ya subidos (para detectar reenvíos).
async function cargarEstados() {
  ESTADOS = {};
  if (!firebase.apps.length) return;
  try {
    const snap = await firebase.firestore().collection('estados').get();
    snap.docs.forEach(d => {
      const x = d.data();
      if (x && x.nombre) ESTADOS[x.nombre] = x;
    });
  } catch (e) { console.warn('No se pudo leer el registro de estados subidos:', e.message); }
}

// Carga los ingresos (aportes) y arma la lista de proyectos.
async function cargarIngresos() {
  INGRESOS = [];
  if (firebase.apps.length) {
    try {
      const snap = await firebase.firestore().collection('ingresos').get();
      INGRESOS = snap.docs.map(d => Object.assign({}, d.data(), { _id: d.id }));
    } catch (e) { console.warn('No se pudieron leer los ingresos:', e.message); }
  }
  PROYECTOS = [...new Set(INGRESOS.map(i => i.proyecto).filter(Boolean))].sort();
}

// Corte de ingresos: los meses anteriores se consideran "sin datos de ingreso"
// (típico cuando se migran gastos de años anteriores). Se fija en config/ingresos.
async function cargarConfigIngresos() {
  INGRESO_DESDE = null;
  if (firebase.apps.length) {
    try {
      const d = await firebase.firestore().collection('config').doc('ingresos').get();
      if (d.exists && d.data().desde) INGRESO_DESDE = d.data().desde;
    } catch (e) { console.warn('config/ingresos no disponible:', e.message); }
  }
}
// Primer mes con datos de ingreso realmente registrados.
function primerMesIngresoDerivado() {
  let min = null;
  for (const i of INGRESOS) {
    const m = i.tipo === 'esporadico' ? (i.mes || String(i.fecha || '').slice(0, 7)) : i.desde;
    if (m && (!min || m < min)) min = m;
  }
  return min;
}
function corteIngresos() { return INGRESO_DESDE || primerMesIngresoDerivado(); }
// ¿El mes entra en la ventana de análisis? (meses anteriores al corte se ocultan)
function dentroDelCorte(m) { const c = corteIngresos(); return !c || !m || m >= c; }

function listaPersonas() {
  const cfg = (CONFIG && CONFIG.personas) ? Object.values(CONFIG.personas) : [];
  const s = new Set([...cfg, ...TX.map(t => t.persona), ...INGRESOS.map(i => i.persona)].filter(Boolean));
  return [...s].sort();
}

// Aporte mensual de una persona: recurrentes (siempre) + esporádicos del mes.
function ingresoPersonaMes(persona, mes) {
  const corte = corteIngresos();
  if (corte && mes && mes < corte) return 0;
  let total = 0;
  for (const i of INGRESOS) {
    if (i.persona !== persona) continue;
    if (i.tipo === 'recurrente') {
      const desde = i.desde || corte;
      if (!desde || mes >= desde) total += i.monto_usd || 0;
    } else if (i.mes === mes) total += i.monto_usd || 0;
  }
  return total;
}
function ingresoTotalMes(mes) {
  const corte = corteIngresos();
  if (corte && mes && mes < corte) return 0;
  let total = 0;
  for (const i of INGRESOS) {
    if (i.tipo === 'recurrente') {
      const desde = i.desde || corte;
      if (!desde || mes >= desde) total += i.monto_usd || 0;
    } else if (i.mes === mes) total += i.monto_usd || 0;
  }
  return total;
}

// ─────────────────────────── Carga de datos ───────────────────────────
// Lee las transacciones; si falla, conserva lo que hubiera.
async function cargarTransacciones() {
  if (!USAR_FIREBASE || !FIREBASE_CONFIG.apiKey) return;
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    const snap = await firebase.firestore().collection('transacciones').get();
    if (!snap.empty) {
      TX = snap.docs.map(d => Object.assign({}, d.data(), { _id: d.id }));
      fuente = 'firestore';
    }
  } catch (e) {
    console.warn('Firestore no disponible, usando datos locales:', e.message);
  }
}

// Todas las consultas salen a la vez, para que la página tarde lo que tarda la más lenta.
async function cargarDatos() {
  if (USAR_FIREBASE && FIREBASE_CONFIG.apiKey && !firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
  await Promise.all([cargarTransacciones(), cargarConfig(), cargarEstados(), cargarIngresos(),
    cargarConfigIngresos(), cargarAhorros(), PlanPanel.cargar(), cargarPresupuesto()]);
  const meses = [...new Set(TX.map(t => t.mes).filter(Boolean))].sort().reverse();
  if (meses.length) mesActual = meses[0];
  construirCatalogos();
  await corregirPersonas();
  PRESUPUESTO = presupuestoDe(mesActual);
  render();
}

async function cargarPresupuesto() {
  if (firebase.apps.length) {
    try {
      const db = firebase.firestore();
      const snap = await db.collection('presupuesto').get();
      if (!snap.empty) {
        PRESUPUESTOS = {};
        snap.docs.forEach(d => { PRESUPUESTOS[d.id] = d.data(); });
        return;
      }
    } catch (e) { console.warn('Presupuesto Firestore no disponible:', e.message); }
  }
  try {
    const r = await fetch('./config/presupuesto.json');
    if (r.ok) {
      const b = await r.json();
      PRESUPUESTOS = { [b.mes]: b };
    }
  } catch (e) { /* sin presupuesto */ }
}

// Un mes sin presupuesto propio usa el presupuesto más reciente como plantilla,
// de modo que todos los meses muestran su presupuesto aunque solo exista un doc.
function presupuestoTemplate() {
  const meses = Object.keys(PRESUPUESTOS).sort();
  return meses.length ? PRESUPUESTOS[meses[meses.length - 1]] : null;
}
// Los meses de 2027 usan el plan anual guardado (config/plan2027), si existe.
function presupuestoDe(mes) { return PlanPanel.presupuestoDe(mes) || PRESUPUESTOS[mes] || presupuestoTemplate(); }

// ─────────────────────────── Agregación ───────────────────────────
function txDelMes() { return TX.filter(t => t.mes === mesActual); }

function agregar(fn, list) {
  const acc = {};
  for (const t of list) {
    const k = fn(t);
    acc[k] = (acc[k] || 0) + usd(t);
  }
  return acc;
}

async function recargarTx() {
  if (!firebase.apps.length) return;
  await cargarDatos();
}
