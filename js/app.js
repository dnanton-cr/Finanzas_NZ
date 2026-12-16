// app.js — navegación, render general y arranque. Se carga de último.

// Cambia entre las pestañas: resultados, proveedor, ingresar datos y guía.
function mostrarPanel(panel) {
  const paneles = { resultados: 'panelResultados', plan: 'panelPlan', proveedor: 'panelProveedor', ingresar: 'panelIngresar', guia: 'panelGuia' };
  for (const k in paneles) {
    const el = document.getElementById(paneles[k]);
    if (el) el.classList.toggle('hidden', k !== panel);
  }
  document.getElementById('tabResultados').classList.toggle('tab-active', panel === 'resultados');
  document.getElementById('tabPlan').classList.toggle('tab-active', panel === 'plan');
  document.getElementById('tabProveedor').classList.toggle('tab-active', panel === 'proveedor');
  document.getElementById('tabIngresar').classList.toggle('tab-active', panel === 'ingresar');
  document.getElementById('tabGuia').classList.toggle('tab-active', panel === 'guia');
  if (panel === 'resultados') render(); // recrear gráficos ya con el panel visible (evita charts en 0x0)
  if (panel === 'plan') PlanPanel.render();
  if (panel === 'guia') cargarGuia();
  if (panel === 'proveedor') renderProveedor(); // ídem para el gráfico del proveedor
}
window.mostrarPanel = mostrarPanel;

function renderResultados() {
  renderKpis();
  renderComparacion();
  renderAporte();
  renderCharts();
  renderBalance();
  renderPersonasMes();
  renderAltas();
  renderPresupuesto();
  renderMatriz();
  renderTabla();
}

// La guía está en guia.html y se descarga la primera vez que se abre.
let guiaCargada = false;
async function cargarGuia() {
  if (guiaCargada) return;
  guiaCargada = true;
  const el = document.getElementById('panelGuia');
  try {
    const r = await fetch('./guia.html');
    if (!r.ok) throw new Error(r.status);
    el.innerHTML = await r.text();
  } catch (e) {
    guiaCargada = false;
    el.innerHTML = '<p class="card p-6 text-sm text-rose-400">No se pudo cargar la guía. Revise la conexión y vuelva a abrir la pestaña.</p>';
  }
}

function render() {
  poblarSelectores();
  provPoblar();
  renderIngresos();
  renderGastoManual();
  renderAhorros();
  // Los gráficos de Resultados solo se dibujan si la pestaña está visible.
  if (!document.getElementById('panelResultados').classList.contains('hidden')) renderResultados();
  if (!document.getElementById('panelPlan').classList.contains('hidden')) PlanPanel.render();
  document.getElementById('fuenteBtn').textContent = fuente === 'firestore' ? '● Firestore' : '● datos locales';
  document.getElementById('projId').textContent = FIREBASE_CONFIG.projectId;
  document.getElementById('tasaLabel').textContent = USD_CRC;
  document.getElementById('tasaEurLabel').textContent = EUR_USD;
  const cb = document.getElementById('corteBadge');
  const corte = corteIngresos();
  if (cb) {
    if (corte) { cb.textContent = 'Análisis desde ' + nombreMes(corte); cb.classList.remove('hidden'); }
    else cb.classList.add('hidden');
  }
}

document.getElementById('mesSel').addEventListener('change', e => { mesActual = e.target.value; PRESUPUESTO = presupuestoDe(mesActual); render(); });
document.getElementById('filtroPersona').addEventListener('change', renderTabla);
document.getElementById('filtroCategoria').addEventListener('change', renderTabla);
document.getElementById('filtroTexto').addEventListener('input', renderTabla);

// ─────────────────────── Arranque (con o sin seguridad) ───────────────────────
// ─────── Arranque: autenticación con Google ───────
// ─────── Arranque: inicialización de Firebase y autenticación ───────
// 1. Inicializar Firebase SIEMPRE al principio (esto soluciona el error)
if (USAR_FIREBASE && FIREBASE_CONFIG.apiKey) {
  if (!firebase.apps.length) {
    firebase.initializeApp(FIREBASE_CONFIG);
  }
}

// 2. Configurar la autenticación y el botón de Google
if (SEGURIDAD_ACTIVA && USAR_FIREBASE && FIREBASE_CONFIG.apiKey) {
  const auth = firebase.auth();
  const provider = new firebase.auth.GoogleAuthProvider();

  // Vincular el botón de Google
  const googleBtn = document.getElementById('googleLoginBtn');
  if (googleBtn) {
    googleBtn.addEventListener('click', async () => {
      const msg = document.getElementById('loginMsg');
      if (msg) { msg.textContent = 'Iniciando sesión…'; msg.className = 'text-xs mt-3 min-h-4 text-slate-400'; }
      try {
        await auth.signInWithPopup(provider);
      } catch (err) {
        if (msg) {
          msg.textContent = 'Error al iniciar sesión: ' + (err.code || err.message);
          msg.className = 'text-xs mt-3 min-h-4 text-rose-400';
        }
        console.error("Error de login:", err);
      }
    });
  } else {
    console.warn("No se encontró el botón googleLoginBtn en el HTML");
  }

  // Manejar el estado de la sesión
  auth.onAuthStateChanged(async (user) => {
    const ov = document.getElementById('loginOverlay');
    if (user) {
      USUARIO = { uid: user.uid, email: user.email };
      ROL = await leerRol(user.email);
      if (!ROL) {
        const msg = document.getElementById('loginMsg');
        if (msg) {
          msg.textContent = 'La cuenta ' + user.email + ' no tiene acceso.';
          msg.className = 'text-xs mt-3 min-h-4 text-rose-400';
        }
        await auth.signOut();
        return;
      }
      if (ov) { ov.classList.add('hidden'); ov.classList.remove('flex'); }
      aplicarPermisos();
      if (!INICIADO) {
        INICIADO = true;
        await cargarDatos();
      } else if (TX.length) {
        render();
      }
    } else {
      USUARIO = null;
      ROL = 'lector';
      if (ov) { ov.classList.remove('hidden'); ov.classList.add('flex'); }
      const badge = document.getElementById('userBadge');
      if (badge) { badge.classList.add('hidden'); badge.classList.remove('flex'); }
    }
  });
} else {
  cargarDatos();
}
