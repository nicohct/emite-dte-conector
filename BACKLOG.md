# Backlog

Lo diferido o no priorizado, con el porqué. Las fases planificadas están en `ROADMAP.md`.

## Catálogo de productos

- **Archivos de paso (1c-7b).** Foto principal, fichas y manuales desde el panel hacia la
  biblioteca de medios de la tienda (`wp/v2/media`) y la imagen de Coreinbox. Diferido hasta que la
  escritura de la 1b lleve unas semanas funcionando y haya una contraseña de aplicación de
  WordPress en certificación (es distinta de la clave `wc/v3`).
- **El conector manda en todos los campos.** Después de la etapa de sincronización, el hub pasa a
  ser el maestro de nombre, precio, activo, tipo, categoría y visibilidad, y revierte en los
  sistemas lo que se cambie directo en ellos. Esto revisa la regla de reconstruibilidad («el hub no
  es un cuarto maestro»). Diferido porque falta definir qué pasa con un cambio hecho directo en un
  sistema y cómo se respalda el hub, en un diseño y una ADR.
- **Variaciones de productos variables.** Hoy sólo se lee el SKU del padre. No hay casos que lo
  pidan.
- **Productos borrados en Coreinbox o en la web.** No se detectan y quedan con su última lectura.
  Diferido hasta que haga falta: nada se borra desde el hub.

## Pedidos y cotizaciones

- **Fase 3 · Pedidos web → Emite DTE.** Planificada para después del corte del núcleo. Entran los
  pedidos `processing` siempre y los `on-hold` confirmados a mano.
- **Emisión automática de boletas para pedidos pagados.** Decisión pendiente. Necesitaría
  una API key con `dte:emitir` y una regla de corte (monto, tipo de cliente).
- **Fase 4 · Solicitudes de cotización web → Coreinbox.** Sólo si supera al lector de correo de
  Coreinbox en pasos, velocidad y trazabilidad. Exigiría publicar una ruta de entrada al conector,
  que hoy no está expuesto a Internet.
- **Folio como insignia y PDF adjunto en Coreinbox.** Hoy va como actividad con enlace. Espera a
  que Coreinbox tenga webhooks salientes y campos de factura.

## Cruces anotados, sin fase

- Inventario de Emite DTE en cero → «Agotado» en la web.
- Clientes con RUT entre los receptores de Emite DTE y las empresas de Coreinbox.
- Folio y PDF en «Mi cuenta» de la tienda.
- El pedido web como negocio ganado en Coreinbox.

## Pedidos al núcleo de Emite DTE

Se hacen en el repositorio de Emite DTE, no aquí:

- Permitir cambiar `origen` de un producto adoptado, que hoy sigue como `historial`.
- Aceptar `categoria: null` en el PATCH de productos.
- Saber si un producto lleva inventario antes de fusionarlo.
- Evento `producto.actualizado`, sólo si leer `GET /productos?orden=reciente` resulta pesado.
