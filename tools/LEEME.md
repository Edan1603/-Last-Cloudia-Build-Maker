# Herramientas

## Actualizar los datos del juego (cuando salen personajes, arcas o equipo nuevos)

1. Conseguir un export nuevo de Last Cloudia Goldmine (`lc_goldmine_raw.json`) con las claves
   `U` (personajes), `SK` (habilidades), `ARK` (arcas), `EQ` (equipo y crestas) y `BUFFS`.
   Hoy ese export lo arma Claude desde el navegador en lastcloudia-goldmine.com: pedíselo.
2. Correr `python3 tools/actualizar.py ruta/a/lc_goldmine_raw.json`.
   Regenera `data/*.json` y agrega lo nuevo al final de `data/keys.json` sin mover lo viejo,
   así los códigos de respaldo que ya tiene la gente siguen funcionando.
3. Correr `node tools/test.js`. Tiene que decir `0 fallas`.
4. Subir los cambios. La página muestra abajo la fecha de los datos.

## Pruebas automáticas

`node tools/test.js` arma todas las builds (cada personaje × rol × enfoque, con varios elementos)
usando `sample_collection.json` y revisa las reglas: hasta 130 SC, nada del tablero, exclusivos
solo en su dueño, todo de la colección, sin buffs repetidos, solo bonos de su elemento, sin
recuperación de MP en físicos y cortes que entran en el SC. También compara con las 38 builds
hechas a mano (`ref_builds.json`) y muestra cuántas habilidades coinciden (`-v` para el detalle).
GitHub corre esta prueba sola en cada cambio (pestaña Actions).

## Archivos

- `gen.py`, `fam2.py`, `roles.py`, `crests.py`, `boardmag.py`, `spec.py`, `catinfo.json`: generan los datos.
- `actualizar.py`: corre todo el proceso de datos.
- `test.js`, `sample_collection.json`, `ref_builds.json`: pruebas.

## Al subir cambios

Subí el número `?v=` en `index.html` (scripts) y en `app.js` (datos) para que los navegadores no usen archivos viejos guardados.
