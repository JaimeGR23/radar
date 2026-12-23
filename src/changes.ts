/** What each version brings, shown once after an update (newest first). Every new version adds its lines here,
 *  in Spanish and English, the same number in each. Written for people, not for programmers. */
import { newer } from "./update";

export type Change = { version: string; es: string[]; en: string[] };
export const CHANGES: Change[] = [
  {
    version: "1.38.0",
    es: [
      "Menos ofertas repetidas: el mismo puesto publicado en varias webs o en varias ciudades sale una sola vez, y la tarjeta dice en qué otros sitios está. Si descartas una oferta o ya tienes candidatura, sus copias no vuelven a salir.",
      "«Destacar» ahora es «★ Favorita», para que no se confunda con «Descartar».",
      "Al responder un correo mandas tú: pregúntale a Claude lo que quieras sobre ese correo o dile qué quieres contestar. Ya no te hace preguntas si no se las pides.",
      "Mientras Claude escribe en el chat puedes subir a leer: ya no te devuelve abajo. Si vuelves al final, sigue el texto nuevo.",
      "Radar va más rápido: Ofertas y Resumen se abren casi al instante y guardar un cambio pesa mucho menos.",
      "Arreglos: una ficha de entrevista que se quedó a medias al cerrar Radar ya no dice «Preparando» para siempre, y parar a Claude nada más empezar ahora lo para de verdad.",
    ],
    en: [
      "Fewer repeated postings: the same job published on several sites or in several towns shows once, and its card says where else it is. If you dismiss a posting or already have an application for it, its copies do not come back.",
      "In Spanish, the button to shortlist a posting is now called “★ Favorita”, so it is not confused with “Descartar” (dismiss).",
      "When you answer an email, you lead: ask Claude anything about that email or tell it what you want to say. It no longer asks you questions unless you want it to.",
      "While Claude writes in the chat you can scroll up to read: it no longer pulls you back down. Go back to the end and it follows the new text again.",
      "Radar is faster: Postings and Overview open almost at once, and saving a change is much lighter.",
      "Fixes: an interview sheet left half way when Radar closed no longer says “Preparing” for ever, and stopping Claude right at the start now really stops it.",
    ],
  },
  {
    version: "1.37.0",
    es: [
      "Si el enlace de una oferta ya no lleva a ella (algunas webs mandan las ofertas que quitan a su buscador), Radar busca la misma oferta donde sigue publicada y abre esa, aunque sea la copia de otro pueblo cercano: te avisa de dónde es y guarda el enlace nuevo. Si no la encuentra, abre la copia de freehire o te dice que ya no está publicada.",
    ],
    en: [
      "If a posting's link no longer leads to it (some sites send the postings they remove to their search page), Radar looks for the same posting where it is still published and opens that one, even if it is the copy for a nearby town: it tells you where it is and keeps the new link. If it cannot find it, it opens freehire's copy or tells you it is no longer published.",
    ],
  },
  {
    version: "1.36.0",
    es: [
      "«Rellenar formulario» ya rellena el formulario aunque antes tenga que preparar el CV y la carta: no se para a preguntarte si el puesto encaja (ya has decidido aplicar) y, si se para por otra cosa y le contestas, sigue con el formulario.",
      "La ventana de los formularios recuerda dónde has iniciado sesión (LinkedIn, portales de empleo), así que solo tienes que entrar una vez. Entra con tu email y contraseña: el botón de Google no funciona en esa ventana.",
      "La candidatura solo dice «formulario rellenado» cuando de verdad ha llegado a la última página, no cuando se ha parado antes, por ejemplo al pedir iniciar sesión.",
      "El chat sabe que una oferta con candidatura, aunque sea un borrador, ya no está en Ofertas sino en Candidaturas (Borradores).",
    ],
    en: [
      "“Fill the form” now fills the form even when it has to prepare the CV and letter first: it does not stop to ask whether the role fits (you have decided to apply), and if it stops for something else and you answer, it goes on with the form.",
      "The forms window remembers where you signed in (LinkedIn, job portals), so you only sign in once. Use your email and password: the Google button does not work in that window.",
      "An application only says “form filled” when the form really reached its last page, not when it stopped earlier, for example at a sign-in.",
      "The chat knows that a posting with an application, even a draft, is no longer in Postings but in Applications (Drafts).",
    ],
  },
  {
    version: "1.35.0",
    es: [
      "Si guardas tus CV maestros en la carpeta cv/base, cada CV que prepara Radar parte de uno de ellos (Claude elige el que encaja con el puesto) y no del de la última candidatura parecida. Así no se van deformando de una oferta a otra.",
      "Al adaptar el CV, Claude no añade un resumen si tu CV no lo tiene, deja los títulos de las secciones como están y mantiene el número de páginas sin dejar media página en blanco.",
    ],
    en: [
      "If you keep your master CVs in the cv/base folder, every CV Radar prepares starts from one of them (Claude picks the one that fits the role) instead of the last similar application's. So they no longer drift from one posting to the next.",
      "When tailoring the CV, Claude adds no summary if your CV has none, keeps the section headings as they are and keeps the page count without leaving half a page blank.",
    ],
  },
  {
    version: "1.34.0",
    es: [
      "Los correos y mensajes que Radar te prepara (respuestas, seguimientos, LinkedIn y los del chat) suenan más a ti y menos a texto de IA: van al grano, sin frases de plantilla, sin guiones largos y con tu forma de saludar y despedirte.",
      "El chat recuerda lo que le cuentas de un día para otro (un día libre, un viaje, una decisión) y apunta los días libres en tus horarios sin que pulses nada. Lo ves y lo borras en «Memoria», arriba del chat.",
      "Nuevo estilo «Monitor btop», como el monitor de terminal: fondo negro, letra de terminal, cajas con bordes de colores y el título encima, barras de verde a rojo por bloques y el número de atajo de cada pestaña. En Personalización, Estilo.",
      "La búsqueda de ofertas enseña sus tres pasos (buscar, leer y valorar), en qué web y qué está buscando en cada momento y cuánto le queda, con una sola barra que solo avanza.",
    ],
    en: [
      "The emails and messages Radar drafts for you (answers, follow-ups, LinkedIn and the chat's) sound more like you and less like AI text: straight to the point, no stock phrases, no long dashes, and your own way of greeting and signing off.",
      "The chat remembers what you tell it from one day to the next (a day off, a trip, a decision) and puts days off in your hours without a click. See and remove it in “Memory”, at the top of the chat.",
      "New “btop monitor” style, like the terminal monitor: black background, terminal type, boxes with coloured borders and their title on top, green-to-red block meters and each tab's shortcut number. In Personalization, Style.",
      "The postings search shows its three steps (search, read and judge), which site and what it is searching right now and how long is left, with one bar that only moves forward.",
    ],
  },
  {
    version: "1.33.0",
    es: [
      "Más seguridad al preparar candidaturas y entrevistas: Claude solo puede abrir páginas que le haya dado una búsqueda en la web, el enlace de la oferta y la web de la empresa. Así un texto escondido en una oferta no puede hacer que envíe tus datos a otra web.",
      "En Mac, un CV o un calendario abierto en tu navegador ya no deja la clave de Radar en el historial: usa un código que solo vale una vez.",
    ],
    en: [
      "Safer when preparing applications and interviews: Claude can only open pages that a web search gave it, the posting's link and the company's own site. So text hidden in a posting cannot make it send your data to another site.",
      "On Mac, a CV or calendar opened in your browser no longer leaves Radar's key in its history: it uses a code that works only once.",
    ],
  },
  {
    version: "1.32.0",
    es: [
      "Más seguridad al preparar candidaturas y rellenar formularios: Radar revisa cada orden que Claude quiere ejecutar y bloquea cualquiera que no haga falta (por ejemplo, LaTeX con permiso para ejecutar programas, copiar archivos de fuera de tu carpeta, subir a un formulario algo que no sea tu CV o tu carta, o usar tu propio navegador con tus sesiones).",
      "Si en una conversación Claude ha leído una oferta, una web o un enlace tuyo, los cambios en tu perfil, en la búsqueda o en las normas del chat esperan a que pulses el botón. Así un texto escondido en una oferta no puede cambiarlos por su cuenta.",
      "El archivo de candidaturas ya no puede llevar fórmulas peligrosas para Excel escondidas en el nombre de una oferta.",
      "Para preparar candidaturas y rellenar formularios hace falta Claude Code 2.1.325 o posterior (se actualiza solo).",
    ],
    en: [
      "Safer when preparing applications and filling forms: Radar checks every command Claude wants to run and blocks any that is not needed (for example LaTeX allowed to run programs, copying files from outside your folder, uploading anything other than your CV or letter to a form, or using your own browser with your sign-ins).",
      "If Claude read a posting, a web page or a link of yours in a conversation, changes to your profile, your search or the chat's rules wait for you to press the button. So text hidden in a posting cannot change them on its own.",
      "The applications file can no longer carry formulas hidden in a posting's name that would be dangerous in Excel.",
      "Preparing applications and filling forms needs Claude Code 2.1.325 or later (it updates itself).",
    ],
  },
  {
    version: "1.31.0",
    es: [
      "Cuando un correo te cita a una entrevista, Radar apunta también quién te entrevista y por dónde (Meet, Teams, teléfono...). Así la preparación de la entrevista puede buscar información sobre esa persona.",
      "Si tenías una entrevista apuntada sin hora y llega el correo que la confirma, Radar completa esa misma entrevista en vez de añadir otra al lado.",
    ],
    en: [
      "When an email invites you to an interview, Radar also notes who will interview you and where (Meet, Teams, phone...). The interview preparation can then look up that person.",
      "If you had an interview noted without a time and the email confirming it arrives, Radar completes that same interview instead of adding a second one next to it.",
    ],
  },
  {
    version: "1.30.0",
    es: [
      "Más seguridad: cuando Claude prepara una candidatura, rellena un formulario o te contesta en el chat, solo puede abrir y guardar archivos dentro de tu carpeta de Radar. Antes podía hacerlo en cualquier carpeta del ordenador.",
      "Las preguntas sueltas a Claude (valorar ofertas, leer correos, escribir respuestas) ya no dejan una copia guardada en tu ordenador.",
      "Si respondes a una pregunta o haces otra búsqueda mientras Claude aún está valorando ofertas, ahora las valora en cuanto termina. Antes se quedaban sin valorar hasta la búsqueda siguiente.",
    ],
    en: [
      "Safer: when Claude prepares an application, fills a form or answers you in the chat, it can only open and save files inside your Radar folder. Before, it could do so in any folder of the computer.",
      "One-off questions to Claude (judging postings, reading emails, writing answers) no longer leave a copy saved on your computer.",
      "If you answer a question or search again while Claude is still judging postings, it now judges them as soon as it finishes. Before, they waited unjudged until the next search.",
    ],
  },
  {
    version: "1.29.0",
    es: [
      "Cuando Claude duda de una oferta por algo de tus gustos que tu perfil no aclara, te lo pregunta en Ofertas: Sí, No o Depende. Tu respuesta queda como criterio y vuelve a mirar las ofertas que tenían esa duda.",
      "Si le pides al chat que haga algo siempre («pregúntame antes de cambiar la búsqueda»), lo recuerda en todas las conversaciones, también después de actualizar. Lo ves y lo quitas en «Qué busco».",
      "Los correos de «hemos recibido tu candidatura» vuelven a marcar la candidatura como enviada: el método antiguo había dejado de funcionar. Ahora se leen del correo que conectaste en Radar, igual que los códigos de acceso de los formularios.",
      "Radar ya no depende del repositorio ai-job-search: no usa su /apply ni sus scripts, y cada mensaje a Claude es más ligero porque Radar le da tu perfil directamente.",
      "Preparar el CV y la carta ya no repite la compilación varias veces.",
    ],
    en: [
      "When Claude has a doubt about a posting because of something about your taste that your profile does not settle, it asks you in Postings: Yes, No or It depends. Your answer becomes a criterion and the postings with that doubt are judged again.",
      'If you ask the chat to always do something ("ask me before changing the search"), it remembers it in every conversation, also after an update. You see and remove it in "What I search for".',
      '"We received your application" emails mark the application as sent again: the old way had stopped working. They are now read from the mailbox you connected in Radar, like the sign-in codes of forms.',
      "Radar no longer depends on the ai-job-search repository: it does not use its /apply or its scripts, and each message to Claude is lighter because Radar gives it your profile directly.",
      "Preparing the CV and letter no longer compiles them again and again.",
    ],
  },
  {
    version: "1.28.1",
    es: [
      "Con el chat abierto, los botones de cada oferta van debajo del texto y la nota de la oferta se lee en una o dos líneas.",
      "En Candidaturas, las columnas del tablero ocupan todo el ancho y los títulos largos ya no se parten en tres líneas.",
    ],
    en: [
      "With the chat open, each posting's buttons go under its text and the posting's note reads on one or two lines.",
      "In Applications, the board's columns fill the width and long titles no longer break over three lines.",
    ],
  },
  {
    version: "1.28.0",
    es: [
      'Radar prepara el CV y la carta por su cuenta: parte de tu candidatura pasada más parecida, revisa la oferta en busca de trampas y una segunda revisión la hace un modelo más barato. Cuesta en torno a un tercio menos y anota la candidatura solo. Si prefieres el método anterior, pon "applyWith": "repo" en radar/settings.json.',
      "La carta se escribe en el idioma de la oferta solo si lo hablas; si no, en inglés y diciendo tu nivel con claridad.",
      "Rellenar un formulario cuesta unos céntimos en vez de 3 a 5 $: rellena cada página de una vez y nunca pulsa Enviar. Si la oferta aún no tiene CV, Radar lo prepara primero y luego abre el formulario.",
      "El código de acceso que algunas webs envían por correo al rellenar un formulario vuelve a funcionar.",
      "Responder un correo o un chat de LinkedIn, los seguimientos y los consejos usan solo tu perfil y lo que no quieres, no todo tu historial: más rápido y más barato.",
      "La búsqueda deja pasar más ofertas buenas: un puesto «Mid/Senior» cuenta como Mid, los grandes estudios y editoras y las empresas a las que ya escribiste cuentan como videojuegos, y entiende puestos en alemán, francés, italiano y otros idiomas.",
      "Con muchas ofertas la ventana va mucho más rápida: la lista de ofertas se dibuja en 20 ms en vez de 200.",
      "En una ventana estrecha los botones de cada oferta van debajo del texto, y la próxima cita ya no repite el nombre de la empresa.",
    ],
    en: [
      'Radar prepares the CV and letter on its own: it starts from your most similar past application, screens the posting for traps and has a cheaper model do the second review. It costs about a third less and records the application by itself. To use the previous way, set "applyWith": "repo" in radar/settings.json.',
      "The letter is written in the posting's language only if you speak it; otherwise in English, stating your level plainly.",
      "Filling a form costs a few cents instead of $3 to $5: each page is filled in one go and Send is never pressed. If the posting has no CV yet, Radar prepares it first and then opens the form.",
      "The sign-in code some sites email while you fill a form works again.",
      "Answering an email or a LinkedIn chat, follow-ups and advice use only your profile and what you do not want, not your whole history: faster and cheaper.",
      'The search lets more good postings through: a "Mid/Senior" role counts as Mid, big studios and publishers and companies you wrote to before count as games, and it understands job titles in German, French, Italian and other languages.',
      "With many postings the window is much faster: the postings list draws in 20 ms instead of 200.",
      "In a narrow window each posting's buttons go under its text, and the next appointment no longer repeats the company's name.",
    ],
  },
  {
    version: "1.27.0",
    es: [
      "Claude cuesta menos: las preguntas sueltas (revisar ofertas, leer correos, escribir el CV y la carta) cuestan más o menos la mitad, y en el chat cada mensaje lleva solo lo que ha cambiado de tus datos, no todo otra vez.",
      "Si algo falla por dentro, Radar ya no se cierra: sigue funcionando y lo anota en radar/errors.log, por si quieres enviarlo.",
      "Guardar es más seguro en Windows: si el antivirus u otro programa tiene un archivo ocupado un momento, Radar espera en vez de fallar, y ya no puede tomar un archivo ocupado por uno vacío y guardar encima de tus datos.",
      "Mientras se buscan o revisan ofertas, la ventana recarga solo las ofertas, no todo, y va más fluida. Radar abierto durante días ya no ocupa cada vez más memoria.",
      "Las fechas («hoy», los últimos días, los costes de cada día) se cuentan con tu hora: después de medianoche algunas iban un día atrasadas.",
      "Quitar un criterio aprendido con dos clics rápidos ya no quita también el siguiente.",
      "Por dentro: código más ordenado y fácil de ampliar, y más pruebas automáticas.",
    ],
    en: [
      "Claude costs less: one-off questions (reviewing postings, reading emails, writing the CV and letter) cost about half, and in the chat each message carries only what changed in your data, not all of it again.",
      "If something fails inside, Radar no longer closes: it keeps working and notes it in radar/errors.log, in case you want to send it.",
      "Saving is safer on Windows: if an antivirus or another program holds a file for a moment, Radar waits instead of failing, and it can no longer take a busy file for an empty one and save over your data.",
      "While postings are searched or reviewed, the window reloads only the postings, not everything, and runs smoother. Radar left open for days no longer takes more and more memory.",
      'Dates ("today", the last days, each day\'s costs) are counted in your own time: after midnight some were a day behind.',
      "Removing a learned criterion with two quick clicks no longer removes the next one too.",
      "Under the hood: tidier code that is easier to extend, and more automatic tests.",
    ],
  },
  {
    version: "1.26.0",
    es: [
      "Nuevo en tu perfil: «Copia de seguridad». Radar copia tus datos una vez al día a la carpeta que elijas; si es de OneDrive o iCloud Drive, la copia queda también en la nube. Se guardan las 10 últimas.",
      "Pausar una búsqueda desde Estadísticas fallaba siempre en la versión anterior. Ya funciona.",
      "Si cambias o añades un trabajo en tu perfil y tu filtro de títulos es una lista de palabras, sus ofertas ya no se quedan fuera por error.",
      "Marcar una candidatura como enviada ya no marca también las otras ofertas de la misma página de empleo de esa empresa; tampoco te enseña el CV de otra oferta de esa página.",
      "Deshacer «recuperar» deja la oferta exactamente como estaba.",
      "Por dentro: revisión a fondo del código, más pruebas automáticas y el coste de preparar candidaturas ya no se cuenta como chat.",
    ],
    en: [
      'New in your profile: "Backup". Radar copies your data once a day to the folder you choose; if it is in OneDrive or iCloud Drive, the copy is in the cloud too. The last 10 are kept.',
      "Pausing a search from Insights always failed in the previous version. It works now.",
      "If you change or add a job in your profile and your title filter is a list of words, its postings are no longer left out by mistake.",
      "Marking an application sent no longer also marks the other postings on that company's careers page; nor does it show you the CV of another posting on that page.",
      'Undoing "rescue" leaves the posting exactly as it was.',
      "Under the hood: a thorough code review, more automatic tests, and the cost of preparing applications is no longer counted as chat.",
    ],
  },
  {
    version: "1.25.0",
    es: [
      "Nuevo en Estadísticas: «Aprender de tus resultados». Claude mira qué candidaturas llegaron a entrevista, cuáles se rechazaron y cuáles nadie contestó, te dice qué te está funcionando y te propone ajustes en tu búsqueda. No cambia nada hasta que lo aceptes.",
      "Las búsquedas que no traen nada tras 5 pasadas se pueden pausar con un botón en Estadísticas, y volver a activar cuando quieras.",
      "LinkedIn: cuando la primera página de resultados viene llena de ofertas nuevas que encajan, Radar mira también la siguiente (hasta la tercera). Si no trae nada nuevo, no pierde tiempo.",
      "Cuando Claude duda entre «para mirar» y «descartar», ahora la deja para que la mires: perder un minuto leyendo es mejor que no ver la oferta buena.",
    ],
    en: [
      'New in Insights: "Learn from your results". Claude looks at which applications reached an interview, which were rejected and which nobody answered, tells you what is working, and proposes changes to your search. Nothing changes until you accept.',
      "Searches that bring nothing after 5 runs can be paused with one button in Insights, and turned back on whenever you like.",
      "LinkedIn: when the first page of results is full of new postings that fit, Radar also looks at the next one (up to the third). If it brings nothing new, it does not waste time.",
      'When Claude cannot decide between "worth a look" and "drop", it now keeps the posting for you to look at: a minute spent reading beats missing the good job.',
    ],
  },
  {
    version: "1.24.0",
    es: [
      "Cuando preguntas en el chat por una oferta con su enlace, Radar la lee antes y Claude contesta con el texto real. Si no se puede leer, te lo dice claro en vez de suponer lo que pone.",
      "Ofertas que la web de la empresa no deja leer (por ejemplo Himalayas) se leen ahora desde la copia de freehire, también las que antes se quedaban sin texto.",
      "El chat ya no te manda a otro programa para preparar una candidatura: te propone un botón «Preparar el CV y la carta» y lo hace dentro de Radar.",
      "Si Games Jobs Index no responde, Radar no vuelve a preguntarle en cada búsqueda: usa la copia que tiene hasta el día siguiente.",
    ],
    en: [
      "When you ask the chat about a posting by its link, Radar reads it first and Claude answers from the real text. If it cannot be read, it tells you plainly instead of guessing what it says.",
      "Postings whose employer site refuses to be read (for example Himalayas) are now read from freehire's copy, also the ones that used to be left without text.",
      'The chat no longer sends you to another program to prepare an application: it offers a "Prepare the CV and letter" button and does it inside Radar.',
      "If Games Jobs Index does not answer, Radar does not ask it again at every search: it uses the copy it has until the next day.",
    ],
  },
  {
    version: "1.23.0",
    es: [
      "Nueva web para quien busca trabajo en videojuegos: Games Jobs Index, con las ofertas de las páginas de empleo de unos mil estudios de todo el mundo. Radar la consulta como mucho una vez al día y solo descarga la lista cuando ha cambiado, con permiso de su autor.",
    ],
    en: [
      "A new site for people looking for work in video games: Games Jobs Index, with the postings from the careers pages of about a thousand studios worldwide. Radar checks it at most once a day and downloads the list only when it has changed, with its owner's permission.",
    ],
  },
  {
    version: "1.22.1",
    es: [
      "En Estadísticas, «Lo que cuesta la búsqueda» ya no muestra un texto raro («nullnull») cuando aún no hay datos de búsquedas.",
      "El icono de Radar en la barra de tareas vuelve a verse nítido también cuando Edge se reinicia solo al abrir la ventana.",
    ],
    en: [
      'In Insights, "What the search costs" no longer shows stray text ("nullnull") when there is no search data yet.',
      "Radar's taskbar icon stays sharp also when Edge restarts itself while opening the window.",
    ],
  },
  {
    version: "1.22.0",
    es: [
      "Buscar cuesta menos y es más rápido: si una oferta repite otra ya revisada (la misma vacante en otra web, en una agencia o publicada otra vez), se queda con el mismo veredicto sin volver a leerla. Y antes de la lectura a fondo, un primer vistazo barato aparta solo lo que seguro no es para ti; lo demás lo sigue leyendo Claude como siempre.",
      "No se te escapa nada por el filtro de palabras: después de cada búsqueda, Claude mira los títulos que el filtro dejó fuera y recupera los que sí podrían interesarte.",
      "Rescatar y aprender: en Ofertas, «Descartadas por Claude» enseña cada descartada con su motivo. Si rescatas una, Claude mira si tu criterio ha cambiado desde que configuraste la búsqueda y te propone cambiarlo; no se cambia nada hasta que lo aceptes, y puedes quitarlo después en «Qué busco».",
      "Las ofertas ya leídas se guardan unos días en tu ordenador: no se descargan otra vez para comparar, revisar o preparar una entrevista.",
      "En Estadísticas ves lo que cuesta la búsqueda (cuánto de tu plan usa cada cosa) y qué búsquedas no traen nada, para que decidas si quitarlas.",
    ],
    en: [
      "Searching costs less and is faster: when a posting repeats one already reviewed (the same job on another site, through an agency or posted again), it keeps the same verdict without being read again. And before the close reading, a cheap first look sets aside only what is surely not for you; the rest is read by Claude as always.",
      "Nothing slips through the word filter: after each search, Claude looks at the titles the filter left out and brings back the ones that might interest you.",
      'Rescue and learn: in Postings, "Dropped by Claude" shows each dropped posting with its reason. If you rescue one, Claude looks at whether your criteria changed since you set up the search and proposes the change; nothing changes until you accept, and you can remove it later in "What I search for".',
      "Postings already read are kept on your computer for a few days: they are not downloaded again to compare, check or prepare an interview.",
      "In Insights you see what the search costs (how much of your plan each thing uses) and which searches bring nothing, so you can decide to remove them.",
    ],
  },
  {
    version: "1.21.0",
    es: [
      "Prepara cada entrevista: en Preparación, o con el botón de la cita, Claude investiga la empresa, cómo suelen ser sus entrevistas y quién te entrevista, y te hace una ficha con lo que pueden preguntarte, cómo responder, los términos de tu CV que conviene saber explicar, qué preguntar tú y una lista para el día. El CV, la carta y la oferta que enviaste están a un clic.",
      "Al lado de la ficha tienes un chat privado con Claude para estudiar: te explica un concepto paso a paso con un ejemplo, te dice cómo contarlo en la entrevista y te hace una pregunta para comprobar que lo has entendido. Puedes pedirle que te haga de entrevistador y guardar un concepto en tus temas de estudio.",
      "Seguimientos de una vez: en Candidaturas, «Seguimientos» junta las que llevan tiempo sin noticias y Claude escribe un correo corto y concreto para cada una, en el idioma de cada proceso. Los revisas y los dejas en tus borradores; Radar nunca envía nada.",
      "Busca cualquier cosa con Ctrl+K (⌘K en Mac): candidaturas, citas, correos, chats de LinkedIn, notas, ofertas y preparaciones, sin importar tildes ni mayúsculas. También sirve para ir a una vista o crear una cita.",
      "Si empiezas desde cero, Candidaturas y Estadísticas te explican para qué sirven y por dónde empezar.",
    ],
    en: [
      "Prepare each interview: in Practice, or from the event's button, Claude researches the company, how its interviews usually go and who interviews you, and writes a sheet with what they may ask, how to answer, the terms on your CV you should be able to explain, what to ask them and a checklist for the day. The CV, letter and posting you sent are one click away.",
      "Next to the sheet there is a private chat with Claude to study: it explains a concept step by step with an example, tells you how to say it in the interview and asks you one question to check you got it. You can ask it to play the interviewer and save a concept to your study topics.",
      'Follow-ups in one go: in Applications, "Follow-ups" gathers the ones that have been quiet for a while and Claude writes a short, specific email for each, in the language of each process. You check them and leave them in your drafts; Radar never sends anything.',
      "Find anything with Ctrl+K (⌘K on a Mac): applications, events, emails, LinkedIn chats, notes, postings and preparations, whatever the accents or capitals. It also takes you to a view or creates an event.",
      "If you start from scratch, Applications and Insights tell you what they are for and where to start.",
    ],
  },
  {
    version: "1.20.1",
    es: [
      "Después de actualizar, el chat de Claude empieza una conversación nueva con lo que sabe hacer la nueva versión, sin perder lo que estabais hablando. Antes seguía con lo de la versión anterior y decía que no podía hacer borradores.",
      "El icono de Radar en la barra de tareas se ve nítido: los tamaños pequeños se dibujan pixel a pixel.",
    ],
    en: [
      "After an update, the Claude chat starts a new conversation with what the new version can do, keeping what you were talking about. Before, it kept the old version's abilities and said it could not make drafts.",
      "Radar's icon in the taskbar is sharp: the small sizes are drawn pixel by pixel.",
    ],
  },
  {
    version: "1.20.0",
    es: [
      "El chat de Claude hace más cosas por ti: pídele un correo (un seguimiento, una respuesta) y te lo deja en los borradores de tu correo, dentro de la conversación con la empresa; tú lo revisas y lo envías.",
      "También cambia tus horarios si se lo dices: días libres y vacaciones, franjas de cada día y reuniones fijas. Y revisa el correo cuando le preguntas por novedades.",
      "Antes de cambiar nada te enseña qué va a hacer, y lo hace al pulsar Aplicar. Ya no te dice que no puede hacer cosas que Radar sí sabe hacer.",
    ],
    en: [
      "The Claude chat does more for you: ask it for an email (a follow-up, an answer) and it leaves it in your mail drafts, inside the conversation with the company; you check it and send it.",
      "It also changes your hours when you tell it: days off and vacation, each day's times and fixed meetings. And it checks your email when you ask for news.",
      "Before changing anything it shows what it will do, and does it when you press Apply. It no longer says it cannot do things Radar can do.",
    ],
  },
  {
    version: "1.19.0",
    es: [
      "Chats de LinkedIn: cuando en la conversación queda cerrada una cita, Radar te ofrece apuntarla en el calendario con un botón. Si ya está, lo dice: «En tu calendario».",
      "Lo importante dice qué ha anotado Radar de cada correo: el estado de la candidatura y la cita en el calendario. Si falta la fecha, puedes apuntarla desde ahí.",
      "«Descartar» pasa a llamarse «Visto»: solo lo quita de la lista; lo anotado se queda. En LinkedIn, el botón que borra un chat se llama «Borrar de Radar».",
      "Los mensajes pegados de LinkedIn ya no incluyen el botón «Remove reaction». Un fallo al revisar el correo se explica con palabras.",
      "Nuevo botón «+ Añadir un chat» en Mensajes de LinkedIn, para conversaciones que Radar no ha visto en tu correo. Si después llega el aviso, se une al mismo chat.",
      "Los chats de LinkedIn en los que te toca responder salen también en Pendiente, en el Resumen.",
      "El calendario semanal marca tus días libres y usa el horario correcto esas semanas. Las reuniones fijas siguen en su día.",
      "Arreglos: «Ya le he respondido» guarda tu respuesta tal como la dejaste; lo pegado no se pierde si falla al guardar; si Claude falla, tu borrador se queda; una cita no se apunta dos veces ni se confunde con otra a la misma hora; «Deshacer» no pisa un correo posterior; las entrevistas nuevas salen siempre en Lo importante; Actividad reciente y Estadísticas se leen mejor y cuadran con el Resumen.",
    ],
    en: [
      'LinkedIn chats: when the conversation settles a date, Radar offers a button to put it in your calendar. If it is already there, it says so: "In your calendar".',
      "What matters says what Radar noted from each email: the application's status and the date in the calendar. If the date is missing, you can add it from there.",
      '"Dismiss" is now "Seen": it only takes it off the list; what was noted stays. On LinkedIn, the button that deletes a chat is called "Delete from Radar".',
      'Pasted LinkedIn messages no longer include the "Remove reaction" button. A failed email check is explained in words.',
      'New "+ Add a chat" button in LinkedIn messages, for conversations Radar has not seen in your email. If LinkedIn\'s email comes later, it joins the same chat.',
      "LinkedIn chats where it is your turn also show in Pending, on the Overview.",
      "The week calendar marks your days off and uses the right hours in those weeks. Fixed meetings stay on their day.",
      'Fixes: "I have replied" keeps your answer as you left it; a paste is not lost if saving fails; if Claude fails, your draft stays; a meeting is not added twice nor taken for another one at the same time; Undo does not override a later email; new interviews always show in What matters; Recent activity and Insights read better and match the Overview.',
    ],
  },
  {
    version: "1.18.0",
    es: [
      "Días libres: apunta tus festivos y vacaciones en «Horarios para entrevistas». Esos días Radar usa tu horario del sábado.",
      "Si en las semanas con un día libre no puedes teletrabajar o salir antes, marca esos días: Radar los trata como un día normal de trabajo al proponer horas.",
    ],
    en: [
      'Days off: add your public holidays and vacation in "Interview hours". On those days Radar uses your Saturday hours.',
      "If in a week with a day off you cannot work from home or leave early, tick those days: Radar treats them as a normal workday when it offers times.",
    ],
  },
  {
    version: "1.17.2",
    es: [
      "Arreglado: con la copia cifrada activada, revisar el correo podía fallar con «y is not a function» cuando llegaban correos nuevos.",
    ],
    en: ['Fixed: with the encrypted copy on, checking email could fail with "y is not a function" when new emails came in.'],
  },
  {
    version: "1.17.1",
    es: [
      "Chats de LinkedIn: escribir ya no te devuelve arriba de la página, y cada chat va en su propia tarjeta.",
      "«Ya le he respondido» añade al chat la respuesta que enviaste, y el chat se queda pequeño mientras esperas su respuesta.",
    ],
    en: [
      "LinkedIn chats: typing no longer takes you back to the top of the page, and each chat has its own card.",
      '"I have replied" adds the answer you sent to the chat, and the chat stays small while you wait for theirs.',
    ],
  },
  {
    version: "1.17.0",
    es: [
      "Respuestas de LinkedIn: habla con Claude sobre la respuesta que te propone («este miércoles no puedo», «más corto») y la reescribe.",
      "Claude te explica cada propuesta: qué horas ofrece y cuáles deja fuera, por ejemplo porque ya tienes una entrevista.",
    ],
    en: [
      'LinkedIn answers: talk to Claude about the answer it suggests ("not this Wednesday", "shorter") and it rewrites it.',
      "Claude explains each answer: which times it offers and which it leaves out, for example because you already have an interview.",
    ],
  },
  {
    version: "1.16.0",
    es: [
      "Chats de LinkedIn: selecciona los mensajes en LinkedIn, cópialos y pégalos. Radar se queda solo con los mensajes y los enseña como un chat, también en la ficha de la candidatura.",
      "Cada chat dice a quién le toca: «Te toca responder», «Esperando a…» o «Cerrada». Lo pendiente ya no se esconde.",
      "Cuando te toca responder, Claude te propone una respuesta con tus huecos libres. La copias y la envías tú en LinkedIn.",
    ],
    en: [
      "LinkedIn chats: select the messages on LinkedIn, copy and paste them. Radar keeps only the messages and shows them as a chat, also in the application.",
      'Each chat says whose turn it is: "Your turn to reply", "Waiting for…" or "Closed". What is pending no longer hides.',
      "When it is your turn, Claude suggests an answer with your free times. You copy it and send it yourself on LinkedIn.",
    ],
  },
  {
    version: "1.15.0",
    es: [
      "Novedades como esta: cuando Radar se actualiza, te enseña qué trae.",
      "Mensajes de LinkedIn: «Descartar» borra de Radar a quien no te interesa, sin dejar registro. Si vuelve a escribir, aparece otra vez.",
    ],
    en: [
      "News like this: when Radar updates, it shows you what it brings.",
      'LinkedIn messages: "Dismiss" deletes someone who does not interest you from Radar, without a trace. If they write again, they show again.',
    ],
  },
  {
    version: "1.14.1",
    es: ["La copia cifrada explica mejor que solo guarda correos de trabajo: el resto de tu buzón nunca se guarda."],
    en: ["The encrypted copy explains better that it only keeps job emails: the rest of your mailbox is never kept."],
  },
  {
    version: "1.14.0",
    es: [
      "Mensajes de LinkedIn: cuando alguien te escribe, sale destacado en Correo y enlazado a su candidatura. Pegas la conversación y Claude la resume.",
      "Tus datos más personales (DNI, IBAN, tarjetas, contraseñas, códigos) se tapan antes de guardarse, mostrarse o llegar a Claude.",
      "Copia cifrada de tus correos de trabajo, opcional: busca dentro de ellos y ábrelos al momento.",
    ],
    en: [
      "LinkedIn messages: when someone writes to you, it stands out in Email, tied to its application. Paste the conversation and Claude sums it up.",
      "Your most personal data (ID, IBAN, cards, passwords, codes) is hidden before it is kept, shown or sent to Claude.",
      "Optional encrypted copy of your job emails: search inside them and open them at once.",
    ],
  },
  {
    version: "1.12.1",
    es: ["Respuestas de correo: Claude te dice qué ha cambiado en el borrador y qué revisar."],
    en: ["Email answers: Claude tells you what it changed in the draft and what to check."],
  },
];

/** The versions after the one the person last saw, up to the running one. */
export const newsSince = (seen: string, current: string, list: Change[] = CHANGES) =>
  list.filter(c => newer(c.version, seen) && !newer(c.version, current));
