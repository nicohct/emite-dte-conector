# Deuda técnica

Problemas conocidos, atajos y pruebas que faltan. Lo que es una funcionalidad diferida va en
`BACKLOG.md`.

## Abiertos

- **Escritura hacia Coreinbox y la web sin probar contra sistemas reales.** La escritura hacia
  Emite DTE está confirmada en certificación. La de Coreinbox y la web (1b, 7a y PR 11) sólo tiene
  pruebas con dobles. Certificación y producción leen el mismo Coreinbox, así que la primera prueba
  real de esa escritura será la de producción: hacerla con la simulación de la primera pasada
  revisada y con un respaldo del estado.
- **Precio 0 leído desde Emite DTE.** Se trata como un precio más. Debería alertar igual que el de
  Coreinbox (PR 13). En curso en el PR de ajustes de precio 0.
- **El formulario del panel acepta precio 0.** El alta y la edición deberían rechazarlo. En curso
  en el PR de ajustes de precio 0.
- **«Ver en Coreinbox» apunta a la API.** El enlace de los avisos abre la URL de la API y no la
  ficha del producto en el CRM. En curso en el PR de ajustes de precio 0.
- **Un histórico adoptado sigue con `origen=historial`.** La API de Emite DTE no deja cambiarlo
  (pedido al núcleo), así que el núcleo lo sigue contando entre los históricos.
- **La categoría no se puede quitar en Emite DTE.** El PATCH no acepta `categoria: null`. Cuando
  Coreinbox deja un producto sin categoría, Emite DTE conserva la anterior y el conector omite el
  campo.
- **Fusión con inventario.** `POST /productos/fusionar` rechaza productos con inventario y no hay
  forma de saberlo antes. El conector crea el canónico y la fusión queda pendiente a mano.
- **El respaldo de decisiones depende de `CATALOGO_API_KEY`.** Sin la clave,
  `GET /catalogo/decisiones` responde 404 y el único respaldo es el SQLite. El estado está en modo WAL:
  respaldarlo con `VACUUM INTO`, no con una copia del archivo, que deja fuera lo del `-wal`.
- **Sin CI.** El repositorio no tiene GitHub Actions. `pnpm test`, `typecheck`, `build` y
  `format:check` se corren a mano en la rama de cada PR antes de fusionar.
- **`format:check` no cubre estos documentos.** Prettier revisa sólo `src/` y `README.md`.

## Resueltos

- **Precio 0 o vacío de la web pisaba los precios de Coreinbox.** Resuelto en el PR 12: es «sin
  precio», no es canónico y el hub no escribe precio en la web donde no lo hay.
- **Con `Referrer-Policy: no-referrer` los formularios del panel mandaban `Origin: null`** y el
  guardia anti-CSRF de Emite DTE los rechazaba con 403. Resuelto en el PR 8 con `same-origin`.
- **Fallas de red de Coreinbox tratadas como definitivas.** Resuelto en el PR 2: son transitorias
  y se reintentan.
