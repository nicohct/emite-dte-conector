import { Coreinbox } from './adaptadores/coreinbox/cliente.js';
import { EmiteDte } from './adaptadores/emite/cliente.js';
import { WooCommerce } from './adaptadores/woocommerce/cliente.js';
import { leerConfig } from './config.js';
import { Estado } from './estado.js';
import { esTransitorio } from './flujos/comun.js';
import { pasada } from './flujos/cotizaciones/pasada.js';
import { atenderCatalogo, configurarCatalogo } from './flujos/productos/api.js';
import { pasadaCatalogo } from './flujos/productos/catalogo.js';
import { recalcularTodo } from './flujos/productos/lectura.js';
import { log } from './log.js';
import { crearDescargaImagen } from './panel/imagen.js';
import { crearPanel } from './panel/index.js';
import { Salud } from './salud.js';
import { crearServidor } from './servidor.js';

const config = leerConfig();
for (const aviso of config.avisos) log('warn', aviso);
const estado = new Estado(config.estadoRuta);
// El canónico guardado es derivado: se recalcula si una versión nueva cambió lo leído (`migrar`) o
// si cambió lo que se crea en Coreinbox.
const migrado = estado.catalogo.migrar();
const desdeWebCambio = estado.catalogo.fijarCrearEnCoreinboxDesdeWeb(
  config.productos.crearEnCoreinboxDesdeWeb,
);
if (migrado || desdeWebCambio) recalcularTodo(estado.catalogo);
if (migrado) log('info', 'registro del catálogo puesto al día y recalculado');
const coreinbox = new Coreinbox(
  config.coreinbox.url,
  config.coreinbox.apiKey,
  fetch,
  config.coreinbox.urlWeb,
);
const emite = new EmiteDte(config.emite.url, config.emite.apiKey, fetch, config.emite.urlPublica);
const woocommerce = config.woocommerce ? new WooCommerce(config.woocommerce) : null;
const salud = new Salud(estado, config.flujos);
configurarCatalogo({ estado, clave: config.catalogoApiKey });

const servidor = crearServidor(
  {
    coreinbox,
    estado,
    secreto: config.emite.webhookSecret,
    urlPublica: config.emite.urlPublica,
    tipoActividad: config.coreinbox.tipoActividad,
  },
  () => salud.respuesta(),
  [
    crearPanel({
      salud: () => salud.respuesta(),
      estado,
      enlaces: { emite: config.emite.urlPublica },
      descargarImagen: crearDescargaImagen({ coreinbox, tienda: config.woocommerce?.url ?? null }),
    }),
    atenderCatalogo,
  ],
);
servidor.listen(config.puerto, () =>
  log('info', 'conector escuchando', {
    puerto: config.puerto,
    flujos: config.flujos,
    woocommerce: config.woocommerce !== null,
    estado: estado.resumen(),
  }),
);

let detener = false;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Corre la pasada de un flujo; una falla queda en el log y en `GET /salud`, nunca tumba el bucle. */
async function correr<R extends object>(
  flujo: 'cotizaciones' | 'productos',
  pasadaDelFlujo: () => Promise<R>,
  hubo: (r: R) => boolean,
  mensajes: { terminada: string; fallida: string },
): Promise<void> {
  try {
    const r = await pasadaDelFlujo();
    salud.registrarPasada(flujo, r);
    if (hubo(r)) log('info', mensajes.terminada, { ...(r as Record<string, unknown>) });
  } catch (e) {
    const transitorio = esTransitorio(e);
    salud.registrarFalla(flujo, e, transitorio);
    log(transitorio ? 'warn' : 'error', mensajes.fallida, { transitorio, error: String(e) });
  }
}

async function bucle() {
  while (!detener) {
    if (config.flujos.cotizaciones) {
      await correr(
        'cotizaciones',
        () =>
          pasada({
            coreinbox,
            emite,
            estado,
            emisorId: config.emite.emisorId,
            urlPublica: config.emite.urlPublica,
            tipoActividad: config.coreinbox.tipoActividad,
            desde: config.desde,
          }),
        (r) => r.revisadas > 0,
        {
          terminada: 'pasada terminada',
          fallida: 'la pasada falló; se reintenta en el intervalo siguiente',
        },
      );
    }
    if (config.flujos.productos && !detener) {
      await correr(
        'productos',
        () =>
          pasadaCatalogo({
            coreinbox,
            emite,
            woocommerce,
            estado,
            emisorId: config.emite.emisorId,
            escribir: config.productos.escribir,
            sistemas: config.productos.sistemas,
          }),
        (r) => r.camposCambiados > 0 || (r.revisados ?? 0) > 0,
        {
          terminada: 'pasada de productos terminada',
          fallida: 'la pasada de productos falló; se reintenta en el intervalo siguiente',
        },
      );
    }
    await dormir(config.intervaloS * 1000);
  }
}
void bucle();

for (const señal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(señal, () => {
    detener = true;
    servidor.close(() => {
      estado.cerrar();
      process.exit(0);
    });
  });
}
