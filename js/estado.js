// estado.js — variables compartidas y funciones de formato.

// ─────────────────────────── Estado ───────────────────────────
let TX = [];          // transacciones crudas
let PRESUPUESTO = null; // presupuesto del mes seleccionado
let PRESUPUESTOS = {};  // presupuestos por mes { "YYYY-MM": {...} }
let mesActual = null;
let fuente = 'local';
let APRENDIDAS = new Map();   // descripcion normalizada -> categoria (aprendida de meses previos)
let CATEGORIAS = [];          // lista completa de categorias (config + datos)
let ESTADOS = {};             // nombre de archivo ya subido -> {fecha, n_tx}
let NOMBRE_ACTUAL = null;     // archivo en revisión
let INGRESOS = [];            // aportes {_id, persona, proyecto, monto_usd, tipo, fecha?, mes?}
let INGRESO_DESDE = null;     // 'YYYY-MM' — meses anteriores se excluyen del balance (datos migrados)

let PROYECTOS = [];           // lista de proyectos

const money = n => '$' + (n ?? 0).toLocaleString('en-US', {minimumFractionDigits:0, maximumFractionDigits:0});
const money2 = n => '$' + (n ?? 0).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
const usd = t => (t.monto_usd ?? 0);
const native = t => (t.moneda === 'CRC' ? '¢' : t.moneda === 'EUR' ? '€' : '$') + (t.monto ?? 0).toLocaleString('es-CR', {maximumFractionDigits:2});

// Convierte "YYYY-MM" en "Nov 2026" (nombre de mes legible en español).
const NOMBRES_MES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
function nombreMes(m) {
  const [y, mm] = String(m || '').split('-');
  const n = parseInt(mm, 10);
  return (n >= 1 && n <= 12) ? (NOMBRES_MES[n - 1] + ' ' + y) : String(m || '').replace('-', ' · ');
}

// Normaliza una descripción para emparejar el mismo comercio entre meses:
// minúsculas, números largos → '#', espacios colapsados.
function normDesc(s) {
  return String(s || '').toLowerCase().replace(/[0-9]{3,}/g, '#').replace(/\s+/g, ' ').trim();
}
