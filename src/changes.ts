/** What each version brings, shown once after an update (newest first). Every new version adds its lines here,
 *  in Spanish and English, the same number in each. Written for people, not for programmers. */
import { newer } from "./update";

export type Change = { version: string; es: string[]; en: string[] };
export const CHANGES: Change[] = [
  { version: "1.20.1", es: [
    "Después de actualizar, el chat de Claude empieza una conversación nueva con lo que sabe hacer la nueva versión, sin perder lo que estabais hablando. Antes seguía con lo de la versión anterior y decía que no podía hacer borradores.",
    "El icono de Radar en la barra de tareas se ve nítido: los tamaños pequeños se dibujan pixel a pixel.",
  ], en: [
    "After an update, the Claude chat starts a new conversation with what the new version can do, keeping what you were talking about. Before, it kept the old version's abilities and said it could not make drafts.",
    "Radar's icon in the taskbar is sharp: the small sizes are drawn pixel by pixel.",
  ] },
  { version: "1.20.0", es: [
    "El chat de Claude hace más cosas por ti: pídele un correo (un seguimiento, una respuesta) y te lo deja en los borradores de tu correo, dentro de la conversación con la empresa; tú lo revisas y lo envías.",
    "También cambia tus horarios si se lo dices: días libres y vacaciones, franjas de cada día y reuniones fijas. Y revisa el correo cuando le preguntas por novedades.",
    "Antes de cambiar nada te enseña qué va a hacer, y lo hace al pulsar Aplicar. Ya no te dice que no puede hacer cosas que Radar sí sabe hacer.",
  ], en: [
    "The Claude chat does more for you: ask it for an email (a follow-up, an answer) and it leaves it in your mail drafts, inside the conversation with the company; you check it and send it.",
    "It also changes your hours when you tell it: days off and vacation, each day's times and fixed meetings. And it checks your email when you ask for news.",
    "Before changing anything it shows what it will do, and does it when you press Apply. It no longer says it cannot do things Radar can do.",
  ] },
  { version: "1.19.0", es: [
    "Chats de LinkedIn: cuando en la conversación queda cerrada una cita, Radar te ofrece apuntarla en el calendario con un botón. Si ya está, lo dice: «En tu calendario».",
    "Lo importante dice qué ha anotado Radar de cada correo: el estado de la candidatura y la cita en el calendario. Si falta la fecha, puedes apuntarla desde ahí.",
    "«Descartar» pasa a llamarse «Visto»: solo lo quita de la lista; lo anotado se queda. En LinkedIn, el botón que borra un chat se llama «Borrar de Radar».",
    "Los mensajes pegados de LinkedIn ya no incluyen el botón «Remove reaction». Un fallo al revisar el correo se explica con palabras.",
    "Nuevo botón «+ Añadir un chat» en Mensajes de LinkedIn, para conversaciones que Radar no ha visto en tu correo. Si después llega el aviso, se une al mismo chat.",
    "Los chats de LinkedIn en los que te toca responder salen también en Pendiente, en el Resumen.",
    "El calendario semanal marca tus días libres y usa el horario correcto esas semanas. Las reuniones fijas siguen en su día.",
    "Arreglos: «Ya le he respondido» guarda tu respuesta tal como la dejaste; lo pegado no se pierde si falla al guardar; si Claude falla, tu borrador se queda; una cita no se apunta dos veces ni se confunde con otra a la misma hora; «Deshacer» no pisa un correo posterior; las entrevistas nuevas salen siempre en Lo importante; Actividad reciente y Estadísticas se leen mejor y cuadran con el Resumen.",
  ], en: [
    "LinkedIn chats: when the conversation settles a date, Radar offers a button to put it in your calendar. If it is already there, it says so: \"In your calendar\".",
    "What matters says what Radar noted from each email: the application's status and the date in the calendar. If the date is missing, you can add it from there.",
    "\"Dismiss\" is now \"Seen\": it only takes it off the list; what was noted stays. On LinkedIn, the button that deletes a chat is called \"Delete from Radar\".",
    "Pasted LinkedIn messages no longer include the \"Remove reaction\" button. A failed email check is explained in words.",
    "New \"+ Add a chat\" button in LinkedIn messages, for conversations Radar has not seen in your email. If LinkedIn's email comes later, it joins the same chat.",
    "LinkedIn chats where it is your turn also show in Pending, on the Overview.",
    "The week calendar marks your days off and uses the right hours in those weeks. Fixed meetings stay on their day.",
    "Fixes: \"I have replied\" keeps your answer as you left it; a paste is not lost if saving fails; if Claude fails, your draft stays; a meeting is not added twice nor taken for another one at the same time; Undo does not override a later email; new interviews always show in What matters; Recent activity and Insights read better and match the Overview.",
  ] },
  { version: "1.18.0", es: [
    "Días libres: apunta tus festivos y vacaciones en «Horarios para entrevistas». Esos días Radar usa tu horario del sábado.",
    "Si en las semanas con un día libre no puedes teletrabajar o salir antes, marca esos días: Radar los trata como un día normal de trabajo al proponer horas.",
  ], en: [
    "Days off: add your public holidays and vacation in \"Interview hours\". On those days Radar uses your Saturday hours.",
    "If in a week with a day off you cannot work from home or leave early, tick those days: Radar treats them as a normal workday when it offers times.",
  ] },
  { version: "1.17.2", es: [
    "Arreglado: con la copia cifrada activada, revisar el correo podía fallar con «y is not a function» cuando llegaban correos nuevos.",
  ], en: [
    "Fixed: with the encrypted copy on, checking email could fail with \"y is not a function\" when new emails came in.",
  ] },
  { version: "1.17.1", es: [
    "Chats de LinkedIn: escribir ya no te devuelve arriba de la página, y cada chat va en su propia tarjeta.",
    "«Ya le he respondido» añade al chat la respuesta que enviaste, y el chat se queda pequeño mientras esperas su respuesta.",
  ], en: [
    "LinkedIn chats: typing no longer takes you back to the top of the page, and each chat has its own card.",
    "\"I have replied\" adds the answer you sent to the chat, and the chat stays small while you wait for theirs.",
  ] },
  { version: "1.17.0", es: [
    "Respuestas de LinkedIn: habla con Claude sobre la respuesta que te propone («este miércoles no puedo», «más corto») y la reescribe.",
    "Claude te explica cada propuesta: qué horas ofrece y cuáles deja fuera, por ejemplo porque ya tienes una entrevista.",
  ], en: [
    "LinkedIn answers: talk to Claude about the answer it suggests (\"not this Wednesday\", \"shorter\") and it rewrites it.",
    "Claude explains each answer: which times it offers and which it leaves out, for example because you already have an interview.",
  ] },
  { version: "1.16.0", es: [
    "Chats de LinkedIn: selecciona los mensajes en LinkedIn, cópialos y pégalos. Radar se queda solo con los mensajes y los enseña como un chat, también en la ficha de la candidatura.",
    "Cada chat dice a quién le toca: «Te toca responder», «Esperando a…» o «Cerrada». Lo pendiente ya no se esconde.",
    "Cuando te toca responder, Claude te propone una respuesta con tus huecos libres. La copias y la envías tú en LinkedIn.",
  ], en: [
    "LinkedIn chats: select the messages on LinkedIn, copy and paste them. Radar keeps only the messages and shows them as a chat, also in the application.",
    "Each chat says whose turn it is: \"Your turn to reply\", \"Waiting for…\" or \"Closed\". What is pending no longer hides.",
    "When it is your turn, Claude suggests an answer with your free times. You copy it and send it yourself on LinkedIn.",
  ] },
  { version: "1.15.0", es: [
    "Novedades como esta: cuando Radar se actualiza, te enseña qué trae.",
    "Mensajes de LinkedIn: «Descartar» borra de Radar a quien no te interesa, sin dejar registro. Si vuelve a escribir, aparece otra vez.",
  ], en: [
    "News like this: when Radar updates, it shows you what it brings.",
    "LinkedIn messages: \"Dismiss\" deletes someone who does not interest you from Radar, without a trace. If they write again, they show again.",
  ] },
  { version: "1.14.1", es: [
    "La copia cifrada explica mejor que solo guarda correos de trabajo: el resto de tu buzón nunca se guarda.",
  ], en: [
    "The encrypted copy explains better that it only keeps job emails: the rest of your mailbox is never kept.",
  ] },
  { version: "1.14.0", es: [
    "Mensajes de LinkedIn: cuando alguien te escribe, sale destacado en Correo y enlazado a su candidatura. Pegas la conversación y Claude la resume.",
    "Tus datos más personales (DNI, IBAN, tarjetas, contraseñas, códigos) se tapan antes de guardarse, mostrarse o llegar a Claude.",
    "Copia cifrada de tus correos de trabajo, opcional: busca dentro de ellos y ábrelos al momento.",
  ], en: [
    "LinkedIn messages: when someone writes to you, it stands out in Email, tied to its application. Paste the conversation and Claude sums it up.",
    "Your most personal data (ID, IBAN, cards, passwords, codes) is hidden before it is kept, shown or sent to Claude.",
    "Optional encrypted copy of your job emails: search inside them and open them at once.",
  ] },
  { version: "1.12.1", es: [
    "Respuestas de correo: Claude te dice qué ha cambiado en el borrador y qué revisar.",
  ], en: [
    "Email answers: Claude tells you what it changed in the draft and what to check.",
  ] },
];

/** The versions after the one the person last saw, up to the running one. */
export const newsSince = (seen: string, current: string, list: Change[] = CHANGES) => list.filter(c => newer(c.version, seen) && !newer(c.version, current));
