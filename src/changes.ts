/** What each version brings, shown once after an update (newest first). Every new version adds its lines here,
 *  in Spanish and English, the same number in each. Written for people, not for programmers. */
import { newer } from "./update";

export type Change = { version: string; es: string[]; en: string[] };
export const CHANGES: Change[] = [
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
