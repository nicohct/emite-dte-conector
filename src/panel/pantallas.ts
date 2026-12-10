/** Las pantallas de los flujos y de los eventos (sólo lectura). */
import type { Evento, FlujoEvento, TipoEvento } from '../estado.js';
import type { ResumenCatalogo, SistemaCatalogo } from '../estado-catalogo.js';
import { SISTEMAS_CATALOGO, clavePresencia } from '../estado-catalogo.js';
import { NOMBRES_ACCIONES } from '../flujos/productos/acciones.js';
import type { RespuestaSalud, UltimaFalla, UltimaPasada } from '../salud.js';
import { cifra, enlaceExterno, fecha, html, paginas, type Html } from './html.js';

export interface Enlaces {
  /** URL con que la gente abre Emite DTE; `null` muestra los ids sin enlace. */
  emite: string | null;
}

export const FLUJOS_EVENTOS: readonly FlujoEvento[] = ['cotizaciones', 'productos'];
/** Los valores de `estado` que produce `Estado.eventos`, por tipo (las acciones, por su nombre). */
export const ESTADOS_EVENTOS: readonly string[] = [
  'creada',
  'error',
  'visto',
  'sincronizado',
  'omitido',
  'abierto',
  'resuelto',
  'propuesto',
  'confirmado',
  'rechazado',
  'precio_cero',
  'precio_corregido',
  ...NOMBRES_ACCIONES,
];

export interface FiltroPanelEventos {
  flujo: FlujoEvento | null;
  estado: string | null;
  pagina: number;
  porPagina: number;
}

const encendido = (activo: boolean) =>
  activo
    ? html`<span class="etiqueta bien">activo</span>`
    : html`<span class="etiqueta tenue">apagado</span>`;

const CLASE_ESTADO: Record<string, string> = {
  creada: 'bien',
  sincronizado: 'bien',
  resuelto: 'bien',
  confirmado: 'bien',
  aprobado: 'bien',
  visto: 'tenue',
  omitido: 'aviso',
  abierto: 'aviso',
  propuesto: 'aviso',
  error: 'mal',
  rechazado: 'mal',
  precio_cero: 'mal',
  precio_corregido: 'bien',
};

export const etiquetaEstado = (estado: string) =>
  html`<span class="etiqueta ${CLASE_ESTADO[estado] ?? 'tenue'}">${estado}</span>`;

function pasadaHtml(p: UltimaPasada | null): Html {
  if (!p) return html`<span class="tenue">sin pasadas desde el último arranque</span>`;
  const cuentas = Object.entries(p.resultado).map(
    ([k, v]) => html`<span class="tenue">${k}</span> ${cifra(v)} `,
  );
  return html`${fecha(p.en)}<br />${cuentas}`;
}

function fallaHtml(f: UltimaFalla | null): Html {
  if (!f) return html`<span class="tenue">ninguna desde el último arranque</span>`;
  return html`${fecha(f.en)}<br /><span class="id mal">${f.codigo}</span>
    ${f.status === null ? '' : html` · status <span class="cifra">${f.status}</span>`} ·
    ${f.transitorio ? html`<span class="aviso">transitoria, se reintenta sola</span>` : html`<span class="mal">no transitoria</span>`}`;
}

const nada = html`<span class="tenue">—</span>`;

/** Enlace al producto en el panel; `base` es el prefijo de los enlaces internos. */
export const enlaceSku = (sku: string, base: string) =>
  html`<a href="${base}productos/${encodeURIComponent(sku)}">${sku}</a>`;

/** Enlace a la cotización creada en Emite DTE (la misma ruta que va en la actividad del CRM). */
function emiteDe(e: Evento, enlaces: Enlaces): Html {
  if (!e.emiteId) return nada;
  if (e.tipo !== 'cotizacion') return html`<span class="id">${e.emiteId}</span>`;
  return enlaceExterno(
    enlaces.emite ? `${enlaces.emite}/cotizaciones/${e.emiteId}` : null,
    e.emiteNumero === null ? e.emiteId : `N° ${e.emiteNumero}`,
  );
}

/** Los ids van sin enlace (una alerta lleva el enlace a la ficha en el detalle). */
function origenDe(e: Evento): Html {
  const id = html`<span class="id tenue">${e.idExterno ?? ''}</span>`;
  if (e.tipo === 'cotizacion') return html`${e.referencia ?? ''} ${id}`;
  if (e.tipo === 'empate') return html`histórico ${id}`;
  if (e.tipo === 'conflicto') return html`conflicto ${id}`;
  if (e.tipo === 'accion') return html`acción ${id}`;
  if (e.tipo === 'escritura')
    return html`${e.sistema ?? ''}${e.campo ? html` · ${e.campo}` : ''} ${id}`;
  if (e.tipo === 'alerta') return html`${nombreSistema(e.sistema)} ${id}`;
  return id;
}

function detalleDe(e: Evento): Html | string {
  if (e.tipo === 'cotizacion') return e.estado === 'error' ? (e.mensaje ?? '') : nada;
  if (e.tipo === 'conflicto') return html`campo <strong>${e.mensaje ?? ''}</strong>`;
  if (e.tipo === 'accion')
    return e.mensaje ? html`por ${e.mensaje}` : html`<span class="tenue">sin usuario</span>`;
  if (e.tipo === 'alerta') {
    const sistema = nombreSistema(e.sistema);
    const texto =
      e.estado !== 'precio_cero'
        ? `Ya no está en 0 en ${sistema}`
        : e.sistema === 'emite'
          ? `Precio 0 en ${sistema}: corregirlo allá`
          : `Precio 0 en ${sistema}: corregirlo o eliminarlo allá`;
    return html`${texto} · ${enlaceExterno(e.mensaje, `ver en ${sistema}`)}`;
  }
  return e.mensaje ?? nada;
}

export const NOMBRE_TIPO: Record<TipoEvento, string> = {
  cotizacion: 'Cotización',
  webhook: 'Webhook de Emite DTE',
  producto: 'Producto',
  conflicto: 'Conflicto',
  empate: 'Empate de histórico',
  accion: 'Acción del panel',
  escritura: 'Escritura',
  alerta: 'Alerta de datos',
};

function tablaEventos(eventos: Evento[], enlaces: Enlaces, base: string): Html {
  return html`<div class="tabla">
    <table>
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Qué</th>
          <th>Estado</th>
          <th>Coreinbox / origen</th>
          <th>SKU</th>
          <th>Emite DTE</th>
          <th>Detalle</th>
        </tr>
      </thead>
      <tbody>
        ${eventos.map(
          (e) =>
            html`<tr>
              <td>${fecha(e.en)}</td>
              <td>${NOMBRE_TIPO[e.tipo]}</td>
              <td>${etiquetaEstado(e.estado)}</td>
              <td>${origenDe(e)}</td>
              <td>${e.sku ? enlaceSku(e.sku, base) : nada}</td>
              <td>${emiteDe(e, enlaces)}</td>
              <td>${detalleDe(e)}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
}

export interface DatosFlujos {
  salud: RespuestaSalud;
  /** Últimos con error de cada flujo, ya leídos del estado. */
  errores: { cotizaciones: Evento[]; productos: Evento[] };
  base: string;
}

const SISTEMA_EN_TEXTO: Record<SistemaCatalogo, string> = {
  coreinbox: 'Coreinbox',
  woocommerce: 'la web',
  emite: 'Emite DTE',
};

/** El sistema de un evento en texto (un evento de antes sin sistema, como Coreinbox). */
function nombreSistema(sistema: string | null): string {
  return SISTEMA_EN_TEXTO[(sistema ?? 'coreinbox') as SistemaCatalogo] ?? sistema ?? '';
}

/** Las combinaciones de presencia en el orden en que se muestran, con su texto. */
const PRESENCIAS: Array<[SistemaCatalogo[], string]> = [
  [['coreinbox', 'woocommerce', 'emite'], 'En los tres'],
  [['coreinbox', 'emite'], 'En Coreinbox y Emite DTE, no en la web'],
  [['coreinbox', 'woocommerce'], 'En Coreinbox y la web, no en Emite DTE'],
  [['woocommerce', 'emite'], 'En la web y Emite DTE, no en Coreinbox'],
  [['coreinbox'], 'Sólo en Coreinbox'],
  [['woocommerce'], 'Sólo en la web'],
  [['emite'], 'Sólo en Emite DTE'],
  [[], 'En ninguno todavía (alta del panel)'],
];

/** La lista de productos con exactamente esos sistemas. */
export function rutaPresencia(presentes: readonly SistemaCatalogo[]): string {
  const q = new URLSearchParams();
  for (const s of SISTEMAS_CATALOGO) q.append(presentes.includes(s) ? 'en' : 'no_en', s);
  return `productos?${q.toString()}`;
}

/**
 * El desglose por presencia: estar en unos sistemas y no en otros es normal (no todo va a la web).
 * Lo que de verdad falta es lo que le falta a un SKU de su alcance.
 */
function presencia(r: ResumenCatalogo, base: string): Html {
  const n = (presentes: readonly SistemaCatalogo[]) => r.presencia[clavePresencia(presentes)] ?? 0;
  const noEn = (s: SistemaCatalogo) =>
    Object.entries(r.presencia)
      .filter(([clave]) => !clave.split('+').includes(s))
      .reduce((total, [, k]) => total + k, 0);
  return html`<dt>Por sistema</dt>
    <dd>
      <dl class="presencia">
        ${PRESENCIAS.filter(([p]) => n(p) > 0).map(
          ([p, texto]) =>
            html`<dt>${texto}</dt>
              <dd><a href="${base}${rutaPresencia(p)}">${cifra(n(p))}</a></dd>`,
        )}
      </dl>
    </dd>
    <dt>No están en</dt>
    <dd>
      ${SISTEMAS_CATALOGO.map(
        (s, i) =>
          html`${i > 0 ? ' · ' : ''}<span class="tenue">${SISTEMA_EN_TEXTO[s]}</span>
            <a href="${base}productos?no_en=${s}">${cifra(noEn(s))}</a>`,
      )}
    </dd>`;
}

/**
 * Productos de Coreinbox y de Emite DTE con precio 0: un error de datos que se corrige allá. Con
 * alguno, destacado y con enlace a cada lista.
 */
function precioCero(r: ResumenCatalogo, base: string): Html {
  return html`${precioCeroCoreinbox(r, base)} ${precioCeroEmite(r, base)}`;
}

function precioCeroEmite(r: ResumenCatalogo, base: string): Html {
  const n = r.precioCeroEmite;
  if (n === 0) {
    return html`<dt>Precio 0 en Emite DTE</dt>
      <dd>${cifra(0)}</dd>`;
  }
  return html`<dt class="mal"><strong>Precio 0 en Emite DTE</strong></dt>
    <dd class="mal">
      <a href="${base}productos?precio_cero_emite=1"><strong>${cifra(n)}</strong></a>
    </dd>`;
}

function precioCeroCoreinbox(r: ResumenCatalogo, base: string): Html {
  const { total, conSku, sinSku } = r.precioCeroCoreinbox;
  if (total === 0) {
    return html`<dt>Precio 0 en Coreinbox</dt>
      <dd>${cifra(0)}</dd>`;
  }
  return html`<dt class="mal"><strong>Precio 0 en Coreinbox</strong></dt>
    <dd class="mal">
      <strong>${cifra(total)}</strong> ·
      <span class="tenue">con SKU</span>
      <a href="${base}productos?precio_cero=1">${cifra(conSku)}</a> ·
      <span class="tenue">sin SKU</span>
      <a href="${base}productos?vista=sin_sku&amp;sistema=coreinbox&amp;precio_cero=1"
        >${cifra(sinSku)}</a
      >
    </dd>`;
}

function tarjetaCatalogo(r: ResumenCatalogo, base: string): Html {
  const fila = (texto: string, n: number, ruta: string) =>
    html`<dt>${texto}</dt>
      <dd><a href="${base}${ruta}">${cifra(n)}</a></dd>`;
  return html`<section class="tarjeta">
    <header>
      <h2>Catálogo</h2>
      <a href="${base}productos">ver productos</a>
    </header>
    <dl>
      ${fila('SKUs', r.skus, 'productos')} ${presencia(r, base)}
      ${fila('Le falta un sistema de su alcance', r.faltaAlcance, 'productos?falta_alcance=1')}
      <dt>Leídos</dt>
      <dd>
        <span class="tenue">Coreinbox</span> ${cifra(r.leidos.coreinbox)} ·
        <span class="tenue">web</span> ${cifra(r.leidos.woocommerce)} ·
        <span class="tenue">Emite DTE</span> ${cifra(r.leidos.emite)}
      </dd>
      ${fila('Históricos', r.historicos, 'historicos')}
      ${fila('Con diferencias', r.conDiferencias, 'productos?diferencias=1')}
      ${fila('En conflicto', r.enConflicto, 'conflictos')}
      ${fila('Empates propuestos', r.empatesPropuestos, 'historicos?estado=propuesto')}
      ${fila('Sin SKU', r.sinSku, 'productos?vista=sin_sku')} ${precioCero(r, base)}
    </dl>
  </section>`;
}

export function pantallaFlujos(d: DatosFlujos, enlaces: Enlaces): Html {
  const { cotizaciones: c, productos: p } = d.salud.flujos;
  const errores = (flujo: FlujoEvento, lista: Evento[]) =>
    lista.length
      ? html`<h2 style="margin-top:12px">Errores recientes</h2>
          ${tablaEventos(lista, enlaces, d.base)}
          <p>
            <a href="${d.base}eventos?flujo=${flujo}&amp;estado=error">Ver todos los errores</a>
          </p>`
      : '';
  return html`<h1>Flujos</h1>
    <div class="tarjetas">
      <section class="tarjeta">
        <header>
          <h2>Cotizaciones</h2>
          ${encendido(c.activo)}
        </header>
        <dl>
          <dt>Cursor</dt>
          <dd>${fecha(c.cursor)}</dd>
          <dt>Creadas</dt>
          <dd>${cifra(c.creadas)}</dd>
          <dt>Con error</dt>
          <dd>${cifra(c.conError)}</dd>
          <dt>Última pasada</dt>
          <dd>${pasadaHtml(c.ultimaPasada)}</dd>
          <dt>Última falla</dt>
          <dd>${fallaHtml(c.ultimaFalla)}</dd>
        </dl>
      </section>
      <section class="tarjeta">
        <header>
          <h2>Productos</h2>
          ${encendido(p.activo)}
        </header>
        <dl>
          <dt>Cursor</dt>
          <dd>${fecha(p.cursor)}</dd>
          <dt>Sincronizados</dt>
          <dd>${cifra(p.sincronizados)}</dd>
          <dt>Omitidos</dt>
          <dd>${cifra(p.omitidos)}</dd>
          <dt>Con error</dt>
          <dd>${cifra(p.conError)}</dd>
          <dt>Última pasada</dt>
          <dd>${pasadaHtml(p.ultimaPasada)}</dd>
          <dt>Última falla</dt>
          <dd>${fallaHtml(p.ultimaFalla)}</dd>
        </dl>
      </section>
      ${tarjetaCatalogo(p.catalogo, d.base)}
      <section class="tarjeta">
        <header>
          <h2>Pedidos</h2>
          ${encendido(false)}
        </header>
        <p class="tenue">Pedidos web a Emite DTE: todavía no implementado.</p>
      </section>
    </div>
    ${errores('cotizaciones', d.errores.cotizaciones)} ${errores('productos', d.errores.productos)}
    <p class="tenue">
      La última pasada y la última falla viven en memoria: se pierden al reiniciar el conector.
    </p>`;
}

/** Consulta de una página de eventos conservando los filtros. */
export function consultaEventos(f: FiltroPanelEventos, pagina: number): string {
  const q = new URLSearchParams();
  if (f.flujo) q.set('flujo', f.flujo);
  if (f.estado) q.set('estado', f.estado);
  if (pagina > 1) q.set('pagina', String(pagina));
  const s = q.toString();
  return s ? `?${s}` : '?';
}

export function pantallaEventos(
  p: { eventos: Evento[]; total: number },
  f: FiltroPanelEventos,
  enlaces: Enlaces,
  base: string,
): Html {
  const opciones = (valores: readonly string[], actual: string | null, todos: string) => [
    html`<option value="">${todos}</option>`,
    ...valores.map(
      (v) => html`<option value="${v}" ${v === actual ? html` selected` : ''}>${v}</option>`,
    ),
  ];
  return html`<h1>Eventos</h1>
    <form class="filtros" method="get">
      <label
        >Flujo
        <select name="flujo">
          ${opciones(FLUJOS_EVENTOS, f.flujo, 'todos')}
        </select></label
      >
      <label
        >Estado
        <select name="estado">
          ${opciones(ESTADOS_EVENTOS, f.estado, 'todos')}
        </select></label
      >
      <button type="submit">Filtrar</button>
      ${f.flujo || f.estado ? html`<a href="?">Quitar filtros</a>` : ''}
    </form>
    ${p.eventos.length ? tablaEventos(p.eventos, enlaces, base) : html`<p class="tenue">No hay eventos${f.flujo || f.estado ? ' con estos filtros' : ''}.</p>`}
    ${paginas(p.total, f.pagina, f.porPagina, (n) => consultaEventos(f, n), {
      anterior: '← Más nuevos',
      siguiente: 'Más antiguos →',
    })}
    <p class="tenue">
      Cotizaciones y productos muestran su último estado y la fecha de su último cambio; conflictos
      y empates, la de su apertura o su decisión.
    </p>`;
}
