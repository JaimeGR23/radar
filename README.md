<div align="center">

<img src="assets/logo.svg" width="96" alt="">

# Radar

**Tu búsqueda de trabajo en una sola ventana.**<br>
Le dices a Claude qué trabajo quieres y Radar te trae las ofertas que encajan contigo, te prepara el CV y te lleva las entrevistas.

[![Windows](https://img.shields.io/badge/Descargar-Windows-0969da?style=for-the-badge)](../../releases/latest)
[![Mac](https://img.shields.io/badge/Descargar-Mac-1f2328?style=for-the-badge)](../../releases/latest)

[Instalar](#instalar) · [Cómo funciona](#cómo-funciona) · [Tus datos](#tus-datos) · [English](#english)

<img src="assets/readme/ofertas.webp" width="900" alt="Ofertas ordenadas por cuánto encajan contigo, con los motivos de cada una">

</div>

## Qué hace

| | |
|---|---|
| **Busca por ti** | En LinkedIn, en EURES (empleo público europeo, todos los oficios) y en webs de informática y videojuegos. También con Radar cerrado, si quieres, y te avisa. |
| **Te dice cuáles merecen la pena** | Claude lee cada oferta, le pone nota y explica por qué encaja contigo y qué te falta. |
| **Escribe el CV y la carta** | Para cada oferta, solo con lo que hay en tu perfil. Los cambias dentro de Radar y los guardas en PDF, con foto o sin ella. |
| **Te dice cuánto pagan** | El sueldo de la oferta o, si no lo pone, una estimación con sus fuentes. |
| **Te prepara las entrevistas** | Haces un simulacro con Claude, que te corrige cada respuesta. Después de las de verdad apuntas lo que se te resistió y pasa a tu lista de estudio. |
| **Te avisa** | El día antes y una hora antes de cada entrevista, aunque Radar esté cerrado. Se quita con un clic. |
| **Lleva la cuenta** | Candidaturas, entrevistas, huecos libres y notas. |

No hace falta saber de ordenadores: le hablas normal. «Ahora prefiero algo en remoto», «primero las de media jornada».

<table>
<tr>
<td width="50%"><img src="assets/readme/cv.webp" alt="CV escrito para una oferta"><br><sub>Un CV para cada oferta</sub></td>
<td width="50%"><img src="assets/readme/resumen.webp" alt="Resumen con la próxima entrevista y las candidaturas"><br><sub>Tu semana de un vistazo</sub></td>
</tr>
<tr>
<td colspan="2"><img src="assets/readme/preparacion.webp" alt="Simulacro de entrevista con la corrección de cada respuesta y la lista de estudio"><br><sub>Un simulacro antes de la entrevista de verdad</sub></td>
</tr>
<tr>
<td colspan="2"><img src="assets/readme/candidaturas.webp" alt="Tablero de candidaturas en modo oscuro"><br><sub>Tus candidaturas. Dos aspectos, Clásico y Cristal, en claro y en oscuro</sub></td>
</tr>
</table>

<sub>Las personas, empresas y ofertas de las imágenes son inventadas.</sub>

## Instalar

Descárgalo desde [Releases](../../releases/latest).

**Windows:** abre `Radar.exe`. Si Windows avisa de que no lo conoce, pulsa **Más información → Ejecutar de todas formas**.

**Mac:** abre `Radar-Mac.zip` y arrastra **Radar** a Aplicaciones. La primera vez el Mac lo bloqueará: ve a **Ajustes del Sistema → Privacidad y seguridad**, baja del todo y pulsa **Abrir igualmente**.

Los avisos salen porque la aplicación no está firmada (firmarla es de pago).

## Primeros pasos

1. **Conecta Claude.** Pulsa **Iniciar sesión**. Radar instala Claude Code, el programa oficial de Anthropic, y abre su página para que entres con tu cuenta. Radar no ve tu contraseña.
2. **Cuéntale quién eres.** Elige una forma:
   - **Hazme preguntas:** Claude pregunta y rellena tu perfil. Unos 10 minutos.
   - **Tengo un CV:** lo lee y solo pregunta lo que falte.
   - **Ya usaba ai-job-search:** copia tu perfil, candidaturas y documentos.
3. **Pulsa «Buscar ofertas nuevas».**

> [!NOTE]
> Claude necesita un plan de pago (Pro o superior) o una cuenta de pago por uso; lo que gastes va a tu cuenta. Sin Claude, Radar también busca, pero no ordena las ofertas a tu gusto.

## Cómo funciona

```mermaid
flowchart LR
  P[Tu perfil] --> R((Radar))
  W[Webs de empleo] -->|ofertas nuevas| R
  R <-->|lee, puntúa y escribe| C[Claude, con tu cuenta]
  R --> O[Ofertas con nota]
  R --> D[CV, carta y PDF]
  R --> E[Candidaturas y entrevistas]
```

Radar es un programa pequeño que funciona en tu ordenador y se ve en su propia ventana. Guarda todo en archivos normales; las candidaturas puedes abrirlas con Excel.

## Tus datos

Radar guarda tus datos solo en tu ordenador, en la carpeta `Radar` de tu usuario. No tiene cuentas ni servidores. Para empezar de cero, borra esa carpeta.

Cuando usas Claude, tu perfil, tus candidaturas y el texto de las ofertas se envían a Anthropic con tu cuenta. Las webs de empleo solo reciben el trabajo y el lugar que buscas.

Cuando una candidatura se marca como rechazada, sus documentos se borran una semana después.

## English

Radar is a desktop app for your job search: it finds postings, Claude scores them against your profile, it writes a CV and cover letter for each one, and it helps you practise for interviews. The app is in Spanish and English (button at the top right).

Download it from [Releases](../../releases/latest), open it, sign in with your own Claude account (paid plan or pay per use), and say what job you want. On Windows: **More info → Run anyway**. On a Mac, the first time: **System Settings → Privacy & Security → Open Anyway**. Radar stores your data only on your computer; what Claude reads is sent to Anthropic under your account.

## Desarrollo

Con [Bun](https://bun.sh):

```sh
bun install
bun start          # abrir sin compilar
bun test src       # pruebas
bun run build      # dist/Radar.exe
bash mac/build.sh  # en un Mac
```

Para usar directamente una carpeta de [ai-job-search](https://github.com/MadsLorentzen/ai-job-search), con sus plantillas: `Radar.exe --dir "C:\ruta\ai-job-search"`.

## Créditos

Los buscadores de LinkedIn y freehire vienen de [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) (MIT) y el visor de PDF es [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0). Solo para uso personal: respeta las condiciones de cada portal. Radar es un proyecto independiente, sin relación con Anthropic.

Hecho por [JaimeGR23](https://github.com/JaimeGR23).
