// auth.js — sesión, roles y permisos.

let USUARIO = null;          // usuario autenticado { uid, email }
let ROL = 'lector';           // 'admin' (edita) | 'lector' (solo consulta)
let INICIADO = false;

function puedeEditar() { return !SEGURIDAD_ACTIVA || ROL === 'admin'; }

function mostrarLogin() {
  const ov = document.getElementById('loginOverlay');
  if (!ov) return;
  ov.classList.remove('hidden'); ov.classList.add('flex');
}

async function ocultarLogin() {
  const ov = document.getElementById('loginOverlay');
  if (!ov) return;
  ov.classList.add('hidden'); ov.classList.remove('flex');
}

// Lee el rol desde usuarios/{correo en minúsculas}. Sin perfil = sin acceso (null).
async function leerRol(email) {
  try {
    const d = await firebase.firestore().collection('usuarios').doc(String(email || '').toLowerCase()).get();
    return d.exists ? (d.data().rol || 'lector') : null;
  } catch (e) {
    console.warn('No se pudo leer el rol:', e.message);
    return null;
  }
}

function aplicarPermisos() {
  const esAdmin = ROL === 'admin';
  const tabIng = document.getElementById('tabIngresar');
  if (tabIng) tabIng.classList.toggle('hidden', !esAdmin);
  const badge = document.getElementById('userBadge');
  if (badge) {
    badge.classList.remove('hidden'); badge.classList.add('flex');
    const email = (USUARIO && USUARIO.email) ? USUARIO.email : '';
    badge.innerHTML = '<span class="text-xs text-slate-400">' + email + ' · ' + (esAdmin ? 'admin' : 'lector') + '</span>'
      + '<button id="logoutBtn" class="text-xs px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">Salir</button>';
    const b = document.getElementById('logoutBtn');
    if (b) b.addEventListener('click', () => firebase.auth().signOut().then(() => location.reload()));
  }
  if (!esAdmin) {
    const pIng = document.getElementById('panelIngresar');
    if (pIng && !pIng.classList.contains('hidden')) mostrarPanel('resultados');
  }
  if (TX.length) renderTabla();
}
