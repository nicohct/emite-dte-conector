# Roadmap

El conector es un hub entre Coreinbox (CRM), Emite DTE (facturador) y una tienda WooCommerce. El
plan completo y las decisiones viven en el repositorio de Emite DTE (`docs/10-conector-hub.md` y
ADR-031). Aquí está sólo el estado de las fases.

## Completadas

| Fase                                  | Qué                                                                                            | PR       | Fecha      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- | -------- | ---------- |
| Flujo A · cotizaciones aceptadas      | Coreinbox → Emite DTE → Coreinbox (folio, estado y envío como actividades)                     | —        | 2026-10-28 |
| 0 · Reestructura                      | Adaptadores por sistema, flujos con interruptor, adaptador de WooCommerce                      | 1, 2     | 2026-10-29 |
| 2a · Panel                            | Pantallas de flujos y eventos en `/panel`, visto dentro de Emite DTE                           | 3        | 2026-10-30 |
| 1a · Catálogo en lectura              | Registro canónico por SKU, lectura de los tres sistemas, propuestas de empate, `GET /catalogo` | 4        | 2026-10-30 |
| 2b · Panel de productos               | Pantallas de productos, acciones por formulario, miniaturas                                    | 5        | 2026-10-30 |
| 1b · Escritura                        | Escritura con eco y conflictos, adopción o fusión de históricos, respaldo de decisiones        | 6        | 2026-10-30 |
| 1c-7a · Alta y edición desde el panel | Creaciones y ediciones como pendientes que la pasada lleva a los sistemas                      | 7        | 2026-10-30 |
| Ajustes del panel                     | `Referrer-Policy`, tres candidatos y empate manual, vuelta a la fila                           | 8, 9, 10 | 2026-10-30 |
| Crear en Coreinbox desde la web       | Lo publicado en la web con SKU se crea en Coreinbox (`COREINBOX_CREAR_DESDE_WEB`)              | 11       | 2026-11-18 |
| Web sin precio y presencia            | Precio 0 o vacío de la web es «sin precio»; filtros de presencia por sistema                   | 12       | 2026-11-18 |
| Alerta de precio 0 en Coreinbox       | Aviso y contador en panel y salud; el 0 no se propaga                                          | 13       | 2026-11-19 |
| Documentación del proyecto            | `ROADMAP`, `BACKLOG`, `TECH_DEBT` y `DEVLOG`                                                   | 14       | 2026-12-10 |
| Precio 0 en Emite DTE y en el panel   | Alerta de precio 0 en Emite DTE, el formulario rechaza 0, «ver en Coreinbox» abre el CRM       | 15       | 2026-12-10 |

## En curso

**Encendido de la escritura.** Todo lo de arriba está desplegado; el PR 15 se desplegó el
2026-12-10 y el registro quedó en la versión 4. En certificación el catálogo escribe sólo hacia
Emite DTE (`PRODUCTOS_ESCRIBIR_SISTEMAS=emite`), y ya confirmó que el Emite DTE real acepta las
creaciones. Producción sigue en sólo lectura hasta decidir los empates propuestos.

Etapa actual, cerrar lo abierto: la documentación (PR 14) y los ajustes de precio 0 (PR 15)
están hechos. Quedan pasos operativos fuera del repositorio: revocar la API key vieja y borrar
los archivos de claves.

## Planificadas (por etapas, sin fechas)

1. **Producción escribe hacia Emite DTE:** empates decididos, estado respaldado, sólo `emite`.
2. **Producción escribe hacia Coreinbox y la web:** simulación repetida, SKU a los homónimos sin
   código en Coreinbox, luego `COREINBOX_CREAR_DESDE_WEB`.
3. **1c-7b · Archivos de paso:** foto principal, fichas y manuales hacia la biblioteca de medios
   de la tienda y la imagen de Coreinbox, sin guardar nada en el hub.
4. **Fase 3 · Pedidos web → Emite DTE:** el pedido entra como cotización con origen en la tienda y el folio,
   el estado y el PDF vuelven como nota del pedido.
5. **El conector manda:** el hub pasa a ser el maestro del catálogo. Requiere diseño y ADR antes
   de construir.
6. **Fase 4 · Solicitudes de cotización web → Coreinbox:** sólo si gana al lector de correo de
   Coreinbox en pasos, velocidad y trazabilidad.
