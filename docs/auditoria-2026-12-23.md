# Auditoría del código, 23 de diciembre de 2026 (versión 1.38.0)

Carga supuesta: una persona, un ordenador, un historial de unas 18.000 ofertas. Medido en Windows sobre una copia de datos reales.

## Medidas

| Qué | Antes (1.37.0) | Ahora |
| --- | --- | --- |
| Dibujar Ofertas | 212 ms | 8 ms |
| Dibujar Resumen | 128 ms | 16 ms |
| Recargar la ventana tras un cambio | 226 ms | 50 ms |
| Lista de ofertas que recibe la ventana | 2,6 MB | 1,1 MB |
| Elementos en la página de Ofertas | 7.500 | 2.900 |

## Hecho

Lo que se pidió:

- **Ofertas duplicadas.** Los títulos se comparaban letra a letra. Ahora se comparan por sus palabras, sin marcas de género (m/w/d, F/M) ni el pueblo escrito al final. El mismo puesto en varios sitios sale una vez, con los otros sitios en la tarjeta. Las copias de una oferta descartada (90 días) o con candidatura no vuelven, y Claude no gasta en leerlas (`src/repeats.ts`, `src/triage.ts`).
- **«Destacar» pasa a ser «★ Favorita»**, para que no se confunda con «Descartar».
- **Responder un correo.** Un cuadro para preguntar a Claude o decirle qué escribir. Las preguntas de Claude solo salen si se piden (`reply` en `src/mail.ts`, `renderReply` en `src/web/06-mail.js`).
- **Chat.** Solo sigue el texto nuevo si estás al final (`atEnd` en `src/web/11-chat.js`).

Fallos encontrados en la auditoría:

- La copia cifrada del correo se perdía si el llavero del sistema fallaba un momento: se creaba otra clave (`src/mailcopy.ts`).
- Una ficha de entrevista a medias al cerrar Radar se quedaba en «Preparando» para siempre (`src/interview-prep.ts`).
- Seguir una candidatura o un formulario tras reiniciar Radar decía que faltaba LaTeX, y no era verdad (`src/assistant.ts`).
- Parar el chat antes de que Claude arrancase no lo paraba (`src/assistant.ts`).
- Quitar una palabra de un filtro con expresión regular no funcionaba si la había añadido Radar, si estaba fuera de un grupo o si llevaba signos, como `c\+\+` (`src/criteria.ts`).
- En los tablones de Recruitee, una oferta sin sitio salía con el sitio «null» (`portals/company-boards`).
- Un encaje que no es un número se guardaba como «NaN» (`src/apps.ts`).
- Las páginas de ofertas en windows-1252 se leían con las tildes rotas (`src/posting.ts`).
- Una prueba tenía fechas de 2026 y caducó el 22 de diciembre (`src/chat-facts.test.ts`).

Rendimiento:

- La ventana baja las ofertas solo si han cambiado; antes lo hacía tras cada nota o evento, y dos veces al descartar.
- No se le envían las que dejó fuera el filtro de palabras (siguen en la búsqueda del historial) ni los campos que no usa.
- El historial (10 MB) no se vuelve a leer del disco después de guardarlo.
- La nota de cada oferta se calcula una vez al ordenar, y las listas plegadas se dibujan al abrirlas.
- El chat dibuja el texto que llega una vez por fotograma como mucho.

## Pendiente

Por orden de utilidad:

1. **Dos buzones:** si uno falla (clave cambiada), tampoco se leen los correos del otro. `look()` en `src/mail.ts` debería seguir con el que funciona y avisar.
2. **`seen_jobs.json` solo crece.** Con 18.000 ofertas, guardar cuesta unos 25 ms y va bien. Hacia las 50.000 convendría archivar las cerradas de hace más de un año.
3. **Análisis** es ahora la vista más lenta (27 ms). No se nota.
4. **`renderOverview`** (`src/web/03-views.js`): una función de 300 líneas que hace seis tarjetas. Partirla por tarjeta cuando haya que tocarla.
5. **Entidades HTML:** hay cuatro decodificadores casi iguales (`posting.ts`, `mail.ts`, `chats.ts`, `portals/`). El de LinkedIn decodifica `&amp;` primero y puede decodificar dos veces.

## Sin revisar a fondo

`05-profile.js`, `07-linkedin.js`, `10-drawers.js`, `12-look.js`, `13-fx.js`, `14-styles.js` y `16-find.js` (solo por partes), la aplicación de Mac (`mac/`) y los portales freehire, eures, tecnoempleo y workwithindies.
