# Devlog

Diario de desarrollo, lo más reciente arriba. El detalle de cada decisión de producto está en el
repositorio de Emite DTE (`docs/10-conector-hub.md`, ADR-031 y su `DEVLOG.md`).

## 2026-12-10 · Documentación del proyecto y etapa «cerrar lo abierto»

- Se crean `ROADMAP.md`, `BACKLOG.md`, `TECH_DEBT.md` y este archivo, que el estándar de proyectos
  pide desde el día 1 y faltaban. Se reconstruyen desde el historial de PR y el plan del hub.
- Las etapas que siguen, sin fechas: cerrar lo abierto (estos documentos y los ajustes de precio 0, PR 14 y 15), producción
  escribe hacia Emite DTE, producción escribe hacia Coreinbox y la web, archivos de paso, pedidos
  web, y el diseño de «el conector manda».
- **PR 15:** un precio 0 leído desde Emite DTE es un error de datos, igual que en Coreinbox:
  aviso, contador `precioCeroEmite` en panel y `/salud`, filtro `precio_cero_emite`, y no se
  vuelve canónico ni se corrige solo. Mientras siga en 0, el hub no le escribe a Emite DTE el precio
  de otro sistema; una edición de precio desde el panel sí llega y cierra la alerta. Con 0 en todos
  los sistemas, el SKU queda sin precio canónico. El registro migra a la versión 4. El formulario
  del panel y la API JSON rechazan un precio 0, y «ver en Coreinbox» abre la ficha en el CRM
  (`COREINBOX_WEB_URL`, opcional, por omisión `COREINBOX_URL`).
- PR 15 desplegado en certificación y producción, con respaldo previo del estado. El registro
  migró solo a la versión 4. En certificación la primera pasada levantó alertas de precio 0 en
  productos de su Emite DTE; en producción no hay ninguna.

## 2026-11-19 · Alerta de precio 0 en Coreinbox (PR 13)

- Un producto de Coreinbox con precio 0 es un error de datos, no un producto «a cotizar». Levanta
  un aviso, suma al contador `precioCeroCoreinbox` del panel y de `/salud`, se puede filtrar con
  `precio_cero=1` y registra los eventos `precio_cero` y `precio_corregido`. El 0 no se propaga ni
  se corrige solo: se arregla en Coreinbox. El registro migra solo a la versión 3.

## 2026-11-18 · Web sin precio, presencia y crear en Coreinbox desde la web (PR 11 y 12)

- **Por qué:** al preparar la primera escritura en producción se vio que los productos «a cotizar»
  de la web tienen precio 0 o vacío. Como la web manda en precio al arrancar, Coreinbox habría
  recibido 0 sobre precios reales y la tienda habría publicado precios que hoy no muestra.
- **PR 12:** el precio 0 o vacío de la web es «sin precio». No es canónico, no pisa a Coreinbox y
  el hub no escribe precio en la web donde no lo hay. Que un producto esté en un sistema y no en
  otro es normal: la web no manda en qué existe, y el panel y `GET /catalogo` filtran por presencia.
- **PR 11:** el hub también crea en Coreinbox lo publicado en la web con SKU, que antes quedaba para
  siempre como «falta en Coreinbox». Sólo bienes con nombre y precio, sin categoría (se asigna en
  Coreinbox) y sin un homónimo sin SKU en Coreinbox. Detrás de `COREINBOX_CREAR_DESDE_WEB`, apagada
  por omisión; con ella encendida la categoría de la web no se escribe en Coreinbox.
- **Decisión de rumbo:** la etapa actual es sincronizar las fuentes tal como están. La siguiente
  será que el conector mande en todos los campos. Queda en el backlog hasta tener diseño y ADR.

## 2026-10-30 · Fases 1a, 1b, 1c-7a y 2 (PR 3 a 10)

- **Panel (PR 3 y 5):** servido en `/panel` y visto dentro de Emite DTE, en la sección «Conector»
  del núcleo, que lo reenvía por la red interna. Así no hay un cuarto lugar donde entrar. Acciones
  por formulario sin JavaScript, comprobación de `Origin` contra `Host` o `X-Forwarded-Host`, y
  miniatura de la foto principal en la tabla `miniaturas` como caché derivado.
- **1a (PR 4):** registro canónico por SKU en el SQLite, lectura de los tres sistemas sin escribir,
  cruce, propuestas de empate para los productos históricos de Emite DTE e índice de enlaces por
  SKU servido en `GET /catalogo`. El catálogo histórico de Emite DTE no es fuente: se empata y se
  absorbe en los canónicos.
- **1b (PR 6):** escritura con marca de eco y conflictos, modos «propietario» y «último cambio»,
  adopción del histórico con SKU exacto (fusión sólo sin coincidencia exacta o con duplicados),
  categorías fuera de la web y respaldo de decisiones en JSON. Las decisiones del panel son la
  excepción explícita a la regla de reconstruibilidad. Lo publicado en la web arranca aprobado.
- **1c-7a (PR 7):** alta y edición desde el panel como pendientes que la pasada lleva a los
  sistemas. El SKU no se edita. Los archivos (7b) quedan para después.
- **Ajustes (PR 8 a 10):** `Referrer-Policy: same-origin` para que los formularios conserven su
  `Origin`, hasta tres candidatos por histórico con buscador para empatar a mano, y vuelta a la
  fila decidida tras cada acción, con anclas.

## 2026-10-29 · Fase 0: el conector pasa a ser un hub (PR 1 y 2)

- Se separa en adaptadores por sistema (`src/adaptadores`) y flujos con interruptor
  (`src/flujos`), y se agrega un adaptador mínimo de WooCommerce `wc/v3`. El paquete pasa a
  llamarse `@emite-dte/conector`.
- Las fallas de red de Coreinbox se tratan como transitorias.

## 2026-10-28 · Flujo A: cotizaciones aceptadas

- Primera versión: cada minuto lee las cotizaciones aceptadas de Coreinbox, las crea en Emite DTE
  con origen e id externo (idempotente) y devuelve folio, estado ante el SII y envío como
  actividades en el negocio de Coreinbox.
