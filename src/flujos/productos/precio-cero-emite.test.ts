import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { Coreinbox } from '../../adaptadores/coreinbox/cliente.js';
import type {
  CampoCatalogo,
  EdicionPendiente,
  LecturaGuardada,
  SistemaCatalogo,
  ValorCampo,
} from '../../estado-catalogo.js';
import { VERSION_REGISTRO } from '../../estado-catalogo.js';
import { crearPanel } from '../../panel/index.js';
import { AHORA, CI, EMITE, armar, mundoInicial, tic, type Mundo } from '../../prueba/catalogo.js';
import { Salud } from '../../salud.js';
import { crearServidor } from '../../servidor.js';
import { aplicarAccion } from './acciones.js';
import { crearAtencionCatalogo } from './api.js';
import {
  AVISO_PRECIO_CERO_COREINBOX,
  AVISO_PRECIO_CERO_EMITE,
  calcularProducto,
  esPrecioCero,
  esPrecioCeroEmite,
  type EntradaCanonico,
} from './canonico.js';
import { recalcularTodo } from './lectura.js';

const EN = '2026-10-28T15:00:00.000Z';
const PRIMERA = '2026-10-29T00:00:00.000Z';
const HORA_1 = '2026-10-29T10:00:00.000Z';
const HORA_2 = '2026-10-29T11:00:00.000Z';
const CLAVE = 'clave-de-prueba';

// --- Cálculo puro ---

function lectura(
  sistema: SistemaCatalogo,
  campos: Partial<Record<CampoCatalogo, ValorCampo>>,
  cambios: Partial<Record<CampoCatalogo, string>> = {},
  extra: Record<string, unknown> = {},
): LecturaGuardada {
  const guardados: LecturaGuardada['campos'] = {};
  for (const [campo, valor] of Object.entries(campos) as Array<[CampoCatalogo, ValorCampo]>) {
    guardados[campo] = {
      valor,
      vistoEn: EN,
      leidoEn: EN,
      escritoValor: null,
      escritoEn: null,
      cambioEn: cambios[campo] ?? null,
    };
  }
  return {
    sistema,
    idExterno: `${sistema}-1`,
    modificadoEn: EN,
    leidoEn: EN,
    extra,
    campos: guardados,
  };
}

/** La taza en los sistemas dados: precio de cada uno y hora del cambio de precio si lo hubo. */
function tres(
  precios: Partial<Record<SistemaCatalogo, ValorCampo>>,
  cambios: Partial<Record<SistemaCatalogo, string>> = {},
): EntradaCanonico['lecturas'] {
  const r: EntradaCanonico['lecturas'] = {};
  const hora = (s: SistemaCatalogo) => (cambios[s] ? { precio: cambios[s] } : {});
  if ('woocommerce' in precios) {
    r.woocommerce = lectura(
      'woocommerce',
      { nombre: 'Taza', precio: precios.woocommerce ?? null, activo: true },
      hora('woocommerce'),
      { estado: 'publish' },
    );
  }
  if ('coreinbox' in precios) {
    r.coreinbox = lectura(
      'coreinbox',
      { nombre: 'Taza', precio: precios.coreinbox ?? null, activo: true, tipo: 'bien' },
      hora('coreinbox'),
      { moneda: 'CLP' },
    );
  }
  if ('emite' in precios) {
    r.emite = lectura(
      'emite',
      { nombre: 'Taza', precio: precios.emite ?? null, activo: true, tipo: 'bien', exento: false },
      hora('emite'),
    );
  }
  return r;
}

function entrada(extra: Partial<EntradaCanonico> = {}): EntradaCanonico {
  return {
    sku: 'SKU-001',
    lecturas: {},
    reglas: [],
    visibilidad: { estado: 'aprobado', usuario: null, en: EN },
    conflictosAbiertos: [],
    ...extra,
  };
}

const edicion = (valor: number): EdicionPendiente => ({
  sku: 'SKU-001',
  campo: 'precio',
  valor,
  usuario: 'ana@example.com',
  en: HORA_2,
});

const escriturasDePrecio = (p: ReturnType<typeof calcularProducto>) =>
  (p.escrituras ?? []).filter((w) => w.campo === 'precio');

describe('precio 0 en Emite DTE: cálculo del canónico', () => {
  it('0 o negativo en Emite DTE es precio 0; en otro sistema o campo, no', () => {
    expect(esPrecioCeroEmite('emite', 'precio', 0)).toBe(true);
    expect(esPrecioCeroEmite('emite', 'precio', -5)).toBe(true);
    expect(esPrecioCeroEmite('emite', 'precio', 1)).toBe(false);
    expect(esPrecioCeroEmite('emite', 'precio', null)).toBe(false);
    expect(esPrecioCeroEmite('coreinbox', 'precio', 0)).toBe(false);
    expect(esPrecioCero('coreinbox', 'precio', 0)).toBe(true);
    expect(esPrecioCero('emite', 'precio', 0)).toBe(true);
    // En la web un 0 es «sin precio», no un error de datos.
    expect(esPrecioCero('woocommerce', 'precio', 0)).toBe(false);
  });

  it('con precio en los demás: manda otro, lleva el aviso y no se le escribe a Emite DTE', () => {
    const p = calcularProducto(
      entrada({ lecturas: tres({ woocommerce: 5000, coreinbox: 5000, emite: 0 }) }),
    );
    expect(p.canonico.precio).toMatchObject({ valor: 5000, fuente: 'woocommerce' });
    expect(p.avisos).toContain(AVISO_PRECIO_CERO_EMITE);
    expect(p.avisos).not.toContain(AVISO_PRECIO_CERO_COREINBOX);
    expect(escriturasDePrecio(p)).toEqual([]);
    // No es una diferencia: el 0 no cuenta.
    expect(p.diferencias.map((d) => d.campo)).not.toContain('precio');
  });

  it('en último cambio, pasar Emite DTE de un valor a 0 no cuenta: rige el cambio anterior', () => {
    const p = calcularProducto(
      entrada({
        lecturas: tres(
          { woocommerce: 5000, coreinbox: 5000, emite: 0 },
          { woocommerce: HORA_1, emite: HORA_2 },
        ),
        primeraEscritura: PRIMERA,
      }),
    );
    expect(p.canonico.precio).toMatchObject({ valor: 5000, fuente: 'woocommerce' });
    expect(escriturasDePrecio(p)).toEqual([]);
  });

  it('con Emite DTE de propietario, el 0 no manda ni se escribe en ningún sistema', () => {
    const p = calcularProducto(
      entrada({
        lecturas: tres({ woocommerce: 5000, coreinbox: 5000, emite: 0 }),
        reglas: [{ ambito: '*', campo: 'precio', fuente: 'emite', usuario: null, en: EN }],
        primeraEscritura: PRIMERA,
      }),
    );
    expect(p.canonico.precio?.valor).not.toBe(0);
    expect(escriturasDePrecio(p)).toEqual([]);
  });

  it('una edición de precio del panel sí se escribe en Emite DTE', () => {
    const p = calcularProducto(
      entrada({
        lecturas: tres({ woocommerce: 5000, coreinbox: 5000, emite: 0 }),
        primeraEscritura: PRIMERA,
        ediciones: [edicion(6490)],
      }),
    );
    expect(escriturasDePrecio(p).map((w) => w.sistema)).toContain('emite');
  });

  it('con otro propietario, la edición va a él y también a Emite DTE', () => {
    const p = calcularProducto(
      entrada({
        lecturas: tres({ woocommerce: 5000, coreinbox: 5000, emite: 0 }),
        reglas: [{ ambito: '*', campo: 'precio', fuente: 'coreinbox', usuario: null, en: EN }],
        primeraEscritura: PRIMERA,
        ediciones: [edicion(6490)],
      }),
    );
    expect(
      escriturasDePrecio(p)
        .map((w) => w.sistema)
        .sort(),
    ).toEqual(['coreinbox', 'emite']);
  });

  it('con un precio mayor que 0 en Emite DTE no hay aviso', () => {
    const p = calcularProducto(entrada({ lecturas: tres({ coreinbox: 5000, emite: 5000 }) }));
    expect(p.avisos).not.toContain(AVISO_PRECIO_CERO_EMITE);
  });
});

// --- Las pasadas ---

const enEmite = (m: Mundo, id: string) => {
  const p = m.emite.find((e) => e.id === id);
  if (!p) throw new Error(`no está ${id} en Emite DTE`);
  return p;
};

function aManoEmite(m: Mundo, id: string, precioNeto: number): void {
  const p = enEmite(m, id);
  p.precioNeto = precioNeto;
  p.updatedAt = tic(m);
}

/** El mundo de siempre con la válvula (SKU-001, e5) en 0 en Emite DTE. */
function conCero(): Mundo {
  const m = mundoInicial();
  enEmite(m, 'e5').precioNeto = 0;
  return m;
}

const preciosEscritosEnEmite = (m: ReturnType<typeof armar>, desde = 0) =>
  m.escrituras
    .slice(desde)
    .filter((w) => w.ruta.endsWith('/productos/e5') && 'precioNeto' in w.cuerpo);

const alertas = (m: ReturnType<typeof armar>, estado: 'precio_cero' | 'precio_corregido') =>
  m.estado.eventos({ estado, porPagina: 500 });

describe('precio 0 en Emite DTE: pasadas', () => {
  it('no se corrige solo: no se escribe precio en Emite DTE, no hay conflicto y queda una alerta', async () => {
    const m = armar(conCero());
    m.d.escribir = true;
    await m.pasada();
    const r = m.estado.catalogo;
    expect(r.producto('SKU-001')?.canonico.precio).toMatchObject({ valor: 5000 });
    expect(r.producto('SKU-001')?.avisos).toContain(AVISO_PRECIO_CERO_EMITE);
    expect(preciosEscritosEnEmite(m)).toEqual([]);
    expect(enEmite(m.mundo, 'e5').precioNeto).toBe(0);
    expect(r.conflictos('SKU-001', true)).toEqual([]);
    // El 0 sigue guardado: es lo que levanta la alerta.
    expect(r.lecturas('SKU-001').emite?.campos.precio?.valor).toBe(0);
  });

  it('la alerta deja un evento al entrar, una sola vez mientras siga en 0, con enlace a la ficha', async () => {
    const m = armar(conCero());
    m.d.escribir = true;
    await m.pasada();
    await m.pasada();
    await m.pasada();
    expect(alertas(m, 'precio_cero')).toEqual([
      expect.objectContaining({
        flujo: 'productos',
        tipo: 'alerta',
        sku: 'SKU-001',
        idExterno: 'e5',
        emiteId: 'e5',
        sistema: 'emite',
        campo: 'precio',
        mensaje: `${EMITE}/productos/e5`,
      }),
    ]);
    expect(alertas(m, 'precio_corregido')).toEqual([]);
  });

  it('pasar Emite DTE de un valor a 0: sin conflicto, sin escribirle y con alerta', async () => {
    const m = armar();
    m.d.escribir = true;
    await m.pasada();
    aManoEmite(m.mundo, 'e5', 0);
    const marca = m.escrituras.length;
    const r = await m.pasada();
    expect(r.conflictosNuevos).toBe(0);
    expect(preciosEscritosEnEmite(m, marca)).toEqual([]);
    expect(m.estado.catalogo.producto('SKU-001')?.canonico.precio).toMatchObject({ valor: 5000 });
    expect(alertas(m, 'precio_cero')).toHaveLength(1);
  });

  it('una edición de precio del panel llega a Emite DTE y cierra la alerta', async () => {
    const m = armar(conCero());
    m.d.escribir = true;
    await m.pasada();
    aplicarAccion(
      m.estado.catalogo,
      'edicion',
      { sku: 'SKU-001', campos: { precio: 6490 } },
      'ana@example.com',
      AHORA.toISOString(),
    );
    await m.pasada();
    expect(enEmite(m.mundo, 'e5').precioNeto).toBe(5453.78);
    await m.pasada();
    const r = m.estado.catalogo;
    expect(r.producto('SKU-001')?.avisos).not.toContain(AVISO_PRECIO_CERO_EMITE);
    expect(r.resumen().precioCeroEmite).toBe(0);
    expect(alertas(m, 'precio_corregido')).toEqual([
      expect.objectContaining({ sku: 'SKU-001', idExterno: 'e5', sistema: 'emite' }),
    ]);
  });

  it('corregirlo en Emite DTE cierra la alerta; volver a 0 la abre otra vez', async () => {
    const m = armar(conCero());
    m.d.escribir = true;
    await m.pasada();
    aManoEmite(m.mundo, 'e5', 4621.85);
    await m.pasada();
    const r = m.estado.catalogo;
    expect(r.producto('SKU-001')?.avisos).not.toContain(AVISO_PRECIO_CERO_EMITE);
    expect(alertas(m, 'precio_corregido')).toHaveLength(1);
    await m.pasada();
    expect(alertas(m, 'precio_corregido')).toHaveLength(1);

    aManoEmite(m.mundo, 'e5', 0);
    await m.pasada();
    expect(alertas(m, 'precio_cero')).toHaveLength(2);
  });

  it('las alertas de Coreinbox y de Emite DTE van por separado', async () => {
    const mundo = conCero();
    const c1 = mundo.coreinbox.find((c) => c.id === 'c1');
    if (c1) c1.unitPrice = '0';
    const m = armar(mundo);
    await m.pasada();
    const r = m.estado.catalogo;
    expect(r.producto('SKU-001')?.avisos).toEqual(
      expect.arrayContaining([AVISO_PRECIO_CERO_COREINBOX, AVISO_PRECIO_CERO_EMITE]),
    );
    expect(
      alertas(m, 'precio_cero')
        .map((e) => e.sistema)
        .sort(),
    ).toEqual(['coreinbox', 'emite']);
    expect(r.resumen().precioCeroCoreinbox.total).toBe(1);
    expect(r.resumen().precioCeroEmite).toBe(1);
  });
});

describe('precio 0 en Emite DTE: contador y filtro en el registro', () => {
  it('resumen y listar({ precioCeroEmite }) salen del registro', async () => {
    const m = armar(conCero());
    await m.pasada();
    const r = m.estado.catalogo;
    expect(r.resumen().precioCeroEmite).toBe(1);
    expect(r.resumen().precioCeroCoreinbox.total).toBe(0);
    const { items, total } = r.listar({ precioCeroEmite: true }, 1, 50);
    expect(total).toBe(1);
    expect(items.map((p) => p.sku)).toEqual(['SKU-001']);
    expect(r.listar({ precioCero: true }, 1, 50).total).toBe(0);
  });
});

// --- Panel, API y salud ---

const servidores: Server[] = [];

afterEach(async () => {
  await Promise.all(servidores.map((s) => new Promise<void>((ok) => s.close(() => ok()))));
  servidores.length = 0;
});

async function escuchar(s: Server): Promise<string> {
  servidores.push(s);
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

describe('precio 0 en Emite DTE: panel, API y salud', () => {
  it('la tarjeta «Catálogo» lo destaca con enlace; lista, detalle y eventos lo muestran', async () => {
    const m = armar(conCero());
    await m.pasada();
    const salud = new Salud(m.estado, { cotizaciones: false, productos: true, pedidos: false });
    const panel = crearPanel({
      salud: () => salud.respuesta(),
      estado: m.estado,
      enlaces: { emite: null },
      ahora: () => AHORA,
    });
    const base = await escuchar(
      crearServidor(
        {
          coreinbox: new Coreinbox(CI, 'cik_prueba'),
          estado: m.estado,
          secreto: 'whsec_prueba',
          urlPublica: 'http://emite.test',
          tipoActividad: 't-1',
        },
        () => salud.respuesta(),
        [panel],
      ),
    );
    const pagina = async (ruta: string) => (await fetch(`${base}/panel/${ruta}`)).text();

    const flujos = await pagina('flujos');
    expect(flujos).toContain('<strong>Precio 0 en Emite DTE</strong>');
    expect(flujos).toContain('href="./productos?precio_cero_emite=1"');
    expect(flujos).toContain('<dt>Precio 0 en Coreinbox</dt>');

    const lista = await pagina('productos?precio_cero_emite=1');
    expect([...lista.matchAll(/name="sku"\s+value="([^"]+)"/g)].map((x) => x[1])).toEqual([
      'SKU-001',
    ]);
    expect(lista).toContain('name="precio_cero_emite"');

    const detalle = await pagina('productos/SKU-001');
    expect(detalle).toContain(AVISO_PRECIO_CERO_EMITE);
    expect(detalle).toContain('<span class="etiqueta mal">precio 0</span>');

    const eventos = await pagina('eventos?estado=precio_cero');
    expect(eventos).toContain('Alerta de datos');
    expect(eventos).toContain('Precio 0 en Emite DTE: corregirlo allá');
    expect(eventos).toContain(`href="${EMITE}/productos/e5"`);
    expect(eventos).toContain('ver en Emite DTE');
  });

  it('sin productos en 0 la tarjeta no lo destaca', async () => {
    const m = armar();
    await m.pasada();
    const salud = new Salud(m.estado, { cotizaciones: false, productos: true, pedidos: false });
    const panel = crearPanel({
      salud: () => salud.respuesta(),
      estado: m.estado,
      enlaces: { emite: null },
      ahora: () => AHORA,
    });
    const base = await escuchar(
      crearServidor(
        {
          coreinbox: new Coreinbox(CI, 'cik_prueba'),
          estado: m.estado,
          secreto: 'whsec_prueba',
          urlPublica: 'http://emite.test',
          tipoActividad: 't-1',
        },
        () => salud.respuesta(),
        [panel],
      ),
    );
    const flujos = await (await fetch(`${base}/panel/flujos`)).text();
    expect(flujos).toContain('<dt>Precio 0 en Emite DTE</dt>');
    expect(flujos).not.toContain('<strong>Precio 0 en Emite DTE</strong>');
  });

  it('GET /catalogo acepta precio_cero_emite=1 y /salud trae el contador', async () => {
    const m = armar(conCero());
    await m.pasada();
    const atender = crearAtencionCatalogo({ estado: m.estado, clave: CLAVE, ahora: () => AHORA });
    const base = await escuchar(createServer((req, res) => void atender(req, res)));
    const respuesta = await fetch(`${base}/catalogo?precio_cero_emite=1`, {
      headers: { authorization: `Bearer ${CLAVE}` },
    });
    const productos = (await respuesta.json()) as { total: number; items: Array<{ sku: string }> };
    expect(productos.total).toBe(1);
    expect(productos.items.map((p) => p.sku)).toEqual(['SKU-001']);

    const salud = new Salud(m.estado, { cotizaciones: false, productos: true, pedidos: false });
    expect(salud.respuesta().flujos.productos.catalogo.precioCeroEmite).toBe(1);
  });
});

describe('precio 0 en Emite DTE: poner al día un registro de antes (migrar)', () => {
  it('a la versión 4: los conflictos pierden el 0 de Emite DTE y el recálculo pone el aviso', async () => {
    const m = armar(conCero());
    await m.pasada();
    const r = m.estado.catalogo;
    const db = (r as unknown as { db: import('node:sqlite').DatabaseSync }).db;
    r.abrirConflicto(
      'SKU-001',
      'precio',
      { emite: { valor: 0, en: null }, woocommerce: { valor: 5000, en: null } },
      AHORA.toISOString(),
    );
    r.abrirConflicto(
      'SKU-005',
      'precio',
      {
        emite: { valor: 0, en: null },
        woocommerce: { valor: 99990, en: null },
        coreinbox: { valor: 100000, en: null },
      },
      AHORA.toISOString(),
    );
    db.exec(`UPDATE claves SET valor = '3' WHERE clave = 'catalogo_version'`);

    expect(VERSION_REGISTRO).toBe(4);
    expect(r.migrar()).toBe(true);
    recalcularTodo(r);
    expect(r.conflictos('SKU-001', true)).toEqual([]);
    expect(r.conflictos('SKU-005', true)[0]?.valores).toEqual({
      woocommerce: { valor: 99990, en: null },
      coreinbox: { valor: 100000, en: null },
    });
    expect(r.lecturas('SKU-001').emite?.campos.precio?.valor).toBe(0);
    expect(r.producto('SKU-001')?.avisos).toContain(AVISO_PRECIO_CERO_EMITE);
    expect(r.migrar()).toBe(false);
  });
});
