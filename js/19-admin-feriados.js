// ── ADMINISTRACIÓN → FERIADOS ─────────────────────────
// Cargar feriados nuevos, moverlos de fecha y decidir si cada día SE REGISTRA
// como feriado (cuenta = true → horas a "Hs feriado") o solo figura en la
// lista (cuenta = false → puentes, Día del Comercio, etc.).
// Backend: /api/feriados (SQLite en croma-backend). GET público; escribir
// requiere admin/jefe/horarios (el mismo gate de la pestaña Administración).
// Ojo: esFeriado() se evalúa al calcular, así que mover o desmarcar un feriado
// recalcula también los períodos pasados.
const apiFeriados = (path, opciones) => _apiFetch('/api/feriados', path, opciones);

let _feriadosAnio = new Date().getFullYear();
let _feriadoEditando = null;   // fecha original (ISO) del que se está editando, o null = alta

function _feriadoDiaSemana(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][new Date(y, m - 1, d).getDay()];
}
function _feriadoFechaCorta(iso) {
  const [y, m, d] = iso.split('-');
  return d + '/' + m + '/' + y;
}
function _feriadoEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

async function renderFeriadosAdminTab() {
  const container = document.getElementById('adminTabFeriados');
  if (!container) return;
  container.innerHTML = '<div style="padding:1.5rem"><p style="color:var(--text-muted);font-size:13px">Cargando...</p></div>';
  const ok = await cargarFeriadosServidor();
  if (!ok && !FERIADOS_LISTA.length) {
    container.innerHTML = '<div style="padding:1.5rem"><p style="color:var(--danger);font-size:13px">No se pudo cargar la lista de feriados. Revisá la conexión e intentá de nuevo.</p></div>';
    return;
  }
  _pintarFeriadosAdmin();
}

function _pintarFeriadosAdmin() {
  const container = document.getElementById('adminTabFeriados');
  if (!container) return;
  const anios = [...new Set(FERIADOS_LISTA.map(f => Number(f.fecha.slice(0, 4))).concat([new Date().getFullYear(), _feriadosAnio]))].sort();
  const delAnio = FERIADOS_LISTA.filter(f => f.fecha.startsWith(_feriadosAnio + '-')).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const nCuentan = delAnio.filter(f => f.cuenta).length;
  const hoy = new Date();
  const hoyISO = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');

  const ed = _feriadoEditando ? FERIADOS_LISTA.find(f => f.fecha === _feriadoEditando) : null;

  const filas = delAnio.map(f => {
    const pasado = f.fecha < hoyISO;
    return '<tr style="' + (pasado ? 'opacity:.6' : '') + '">' +
      '<td><strong>' + _feriadoFechaCorta(f.fecha) + '</strong></td>' +
      '<td>' + _feriadoDiaSemana(f.fecha) + '</td>' +
      '<td>' + (_feriadoEsc(f.nombre) || '<span style="color:var(--text-muted)">—</span>') + '</td>' +
      '<td style="text-align:center"><label style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">' +
        '<input type="checkbox" data-fer-toggle="' + f.fecha + '"' + (f.cuenta ? ' checked' : '') + '>' +
        '<span style="font-size:12px;font-weight:600;color:' + (f.cuenta ? '#0e7490' : 'var(--text-muted)') + '">' + (f.cuenta ? 'Se registra' : 'No se registra') + '</span>' +
      '</label></td>' +
      '<td style="white-space:nowrap">' +
        '<button class="btn-admin-edit" data-fer-edit="' + f.fecha + '">' + icon('edit', 'icon-14') + ' Editar / mover</button> ' +
        '<button class="btn-admin-edit" data-fer-del="' + f.fecha + '" title="Eliminar">' + icon('trash', 'icon-14') + '</button>' +
      '</td></tr>';
  }).join('');

  container.innerHTML =
    '<div style="padding:1.5rem">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:.75rem;flex-wrap:wrap">' +
        '<label style="font-size:13px;color:var(--text-secondary);font-weight:500" for="feriadosAnioSel">Año:</label>' +
        '<select class="filter-select" id="feriadosAnioSel">' +
          anios.map(a => '<option value="' + a + '"' + (a === _feriadosAnio ? ' selected' : '') + '>' + a + '</option>').join('') +
        '</select>' +
        '<span style="font-size:12.5px;color:var(--text-muted)">' + nCuentan + ' se registran como feriado · ' + (delAnio.length - nCuentan) + ' no</span>' +
      '</div>' +
      '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 1rem">' +
        'En un día marcado <strong>Se registra</strong>, las horas trabajadas van a “Hs feriado” (no cuentan como extra). ' +
        'Cambiar fechas o marcas recalcula también los períodos ya cargados.' +
      '</p>' +
      '<div class="admin-table-wrap" style="padding:1rem;margin-bottom:1rem">' +
        '<div style="font-size:13px;font-weight:600;margin-bottom:8px">' + (ed ? 'Editar / mover feriado del ' + _feriadoFechaCorta(ed.fecha) : 'Agregar feriado') + '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
          '<div><label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:3px">Fecha</label>' +
            '<input type="date" id="ferFecha" class="filter-select" value="' + (ed ? ed.fecha : '') + '"></div>' +
          '<div style="flex:1;min-width:200px"><label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:3px">Nombre</label>' +
            '<input type="text" id="ferNombre" class="filter-select" maxlength="80" style="width:100%" placeholder="Ej: Día de la Soberanía" value="' + (ed ? _feriadoEsc(ed.nombre) : '') + '"></div>' +
          '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;padding-bottom:8px;cursor:pointer">' +
            '<input type="checkbox" id="ferCuenta"' + (!ed || ed.cuenta ? ' checked' : '') + '> Se registra como feriado</label>' +
          '<div style="display:flex;gap:6px;padding-bottom:2px">' +
            '<button class="btn-admin-edit" id="ferGuardar">' + (ed ? 'Guardar cambios' : icon('plus', 'icon-14') + ' Agregar') + '</button>' +
            (ed ? '<button class="btn-admin-edit" id="ferCancelar">Cancelar</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="admin-table-wrap">' +
        '<table class="admin-tabla"><thead><tr>' +
          '<th>Fecha</th><th>Día</th><th>Nombre</th><th style="text-align:center">Registro</th><th></th>' +
        '</tr></thead><tbody>' +
          (filas || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.5rem">No hay feriados cargados para ' + _feriadosAnio + '.</td></tr>') +
        '</tbody></table>' +
      '</div>' +
    '</div>';

  const $ = id => container.querySelector('#' + id);
  $('feriadosAnioSel').addEventListener('change', e => { _feriadosAnio = parseInt(e.target.value, 10); _feriadoEditando = null; _pintarFeriadosAdmin(); });
  $('ferGuardar').addEventListener('click', _guardarFeriadoForm);
  if ($('ferCancelar')) $('ferCancelar').addEventListener('click', () => { _feriadoEditando = null; _pintarFeriadosAdmin(); });
  container.querySelectorAll('[data-fer-toggle]').forEach(el => el.addEventListener('change', () => _toggleCuentaFeriado(el.dataset.ferToggle, el.checked)));
  container.querySelectorAll('[data-fer-edit]').forEach(el => el.addEventListener('click', () => { _feriadoEditando = el.dataset.ferEdit; _pintarFeriadosAdmin(); container.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  container.querySelectorAll('[data-fer-del]').forEach(el => el.addEventListener('click', () => _borrarFeriado(el.dataset.ferDel)));
}

// Tras cualquier cambio: refrescar la lista local y los cálculos de la app.
async function _feriadosRefrescar(msg) {
  await cargarFeriadosServidor();
  _pintarFeriadosAdmin();
  if (msg) showToast(msg);
  try { if (typeof state !== 'undefined' && state.datos && state.datos.length && typeof renderAll === 'function') renderAll(); } catch (e) {}
}

async function _guardarFeriadoForm() {
  const fecha  = document.getElementById('ferFecha').value;
  const nombre = document.getElementById('ferNombre').value.trim();
  const cuenta = document.getElementById('ferCuenta').checked;
  if (!fecha) { showToast('Elegí una fecha'); return; }
  const editando = _feriadoEditando;
  const r = editando
    ? await apiFeriados('/' + editando, { method: 'PUT', body: JSON.stringify({ fecha_nueva: fecha, nombre, cuenta }) })
    : await apiFeriados('', { method: 'POST', body: JSON.stringify({ fecha, nombre, cuenta }) });
  if (!r.ok) { showToast(r.error || 'No se pudo guardar'); return; }
  _feriadoEditando = null;
  _feriadosAnio = Number(r.feriado.fecha.slice(0, 4));
  await _feriadosRefrescar(editando ? '✓ Feriado actualizado' : '✓ Feriado agregado');
}

async function _toggleCuentaFeriado(fecha, cuenta) {
  const r = await apiFeriados('/' + fecha, { method: 'PUT', body: JSON.stringify({ cuenta }) });
  if (!r.ok) showToast(r.error || 'No se pudo guardar');
  await _feriadosRefrescar(r.ok ? (cuenta ? '✓ Se registra como feriado' : '✓ Ya no se registra como feriado') : null);
}

async function _borrarFeriado(fecha) {
  if (!confirm('¿Eliminar el feriado del ' + _feriadoFechaCorta(fecha) + '? Ese día dejará de registrarse como feriado.')) return;
  const r = await apiFeriados('/' + fecha, { method: 'DELETE' });
  if (!r.ok) { showToast(r.error || 'No se pudo eliminar'); return; }
  if (_feriadoEditando === fecha) _feriadoEditando = null;
  await _feriadosRefrescar('✓ Feriado eliminado');
}
