# Radar

Tu búsqueda de trabajo en una ventana: ofertas nuevas, candidaturas, entrevistas y notas. Tus datos se guardan en tu ordenador.

## Instalar

Descárgalo desde [Releases](../../releases/latest).

**Windows:** abre `Radar.exe`. Si Windows avisa de que no lo conoce: **Más información → Ejecutar de todas formas**.

**Mac:** abre `Radar-Mac.zip` y arrastra **Radar** a Aplicaciones. La primera vez el Mac lo bloqueará: ve a **Ajustes del Sistema → Privacidad y seguridad**, baja del todo y pulsa **Abrir igualmente**.

Los avisos salen porque la aplicación no está firmada (firmarla es de pago).

## Claude

La primera vez pulsa **Iniciar sesión**. Radar instala Claude Code, el programa oficial de Anthropic, y abre su página para que entres con tu cuenta. Radar no ve tu contraseña. Hace falta un plan de pago (Pro o superior) o una cuenta de pago por uso; lo que gastes va a tu cuenta.

Después háblale normal: «busco de recepcionista en Valencia, mejor media jornada», «ahora prefiero algo en remoto», «ordénalas por cercanía». Cambia la búsqueda, lee las ofertas y te las ordena.

Sin Claude también busca y guarda ofertas, pero no las ordena a tu gusto.

## Tus datos

Están en la carpeta `Radar` de tu usuario. Para empezar de cero, bórrala. Cuando usas Claude, tu perfil, tus candidaturas y el texto de las ofertas se envían a Anthropic con tu cuenta.

## English

Download from Releases, open it, sign in with your own Claude account (paid plan or pay per use), and say what job you want. On a Mac, the first time: System Settings → Privacy & Security → Open Anyway.

## Desarrollo

Con [Bun](https://bun.sh): `bun start`, `bun test src`, `bun run build` (Windows), `bash mac/build.sh` (en un Mac).

Con [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) también prepara CV y carta: `Radar.exe --dir "C:\ruta\ai-job-search"`.

Los buscadores de LinkedIn y freehire vienen de ese proyecto (MIT). Solo para uso personal: respeta las condiciones de cada portal. Radar es un proyecto independiente, sin relación con Anthropic.
