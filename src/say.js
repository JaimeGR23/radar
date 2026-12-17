/** What can go wrong, in Spanish: Radar writes its own messages in English. One table for both sides: the server
 *  answers with it when the person uses Radar in Spanish, and the window with what comes from elsewhere (Claude Code,
 *  the network). Plain JavaScript in one function: the server calls it and the page carries its source (SAY_SOURCE),
 *  as redact.js does. */
function makeSpanish() {
  const SAY = [
    [/hit your .*limit.*?resets ([^(·]+)/i, m => `Has llegado al límite de uso de Claude. Vuelve a las ${m[1].trim()}.`],
    [/Claude is not connected/, "Claude no está conectado. Inicia sesión desde tu perfil."],
    [
      /answer was not complete|did not return a complete|did not return a JSON/,
      "La respuesta de Claude ha llegado incompleta. Prueba otra vez.",
    ],
    [/Claude did not answer|Claude Code did not answer/, "Claude no ha respondido. Prueba otra vez."],
    [/Could not start Claude/, "No se ha podido abrir Claude. Vuelve a iniciar sesión desde tu perfil."],
    [/applications file is open/, "Tu archivo de candidaturas está abierto en otro programa, como Excel. Ciérralo y prueba otra vez."],
    [/job sites cannot be reached/, "No se puede llegar a las webs de empleo. Revisa tu conexión a internet y prueba otra vez."],
    [/Nothing to search yet/, "Todavía no sé qué buscar. Dímelo en «Qué busco»."],
    [/Write at least one job/, "Escribe al menos un trabajo."],
    [/Write something first/, "Escribe algo primero."],
    [/Write what to search/, "Escribe qué buscar."],
    [/company and role are required/, "Faltan la empresa y el puesto."],
    [/title and company are required/, "Faltan el puesto y la empresa."],
    [/Posting without a title/, "La oferta no tiene título."],
    [/Application not found|Posting not found|^Not found/, "Eso ya no está. Puede que haya cambiado hace un momento."],
    [/empty or too big/, "El archivo está vacío o pesa más de 20 MB."],
    [/Use a PDF, a Word/, "Usa un PDF, un Word (.docx), una foto o un texto."],
    [/document could not be read/, "No he podido leer ese documento. Guárdalo como PDF y prueba otra vez."],
    [/No browser found/, "Para hacer el PDF hace falta Edge o Chrome."],
    [/PDF could not be made/, "No se ha podido hacer el PDF. Prueba otra vez."],
    [/no ai-job-search data/, "En esa carpeta no hay datos de ai-job-search."],
    [/No form is being filled/, "Ahora mismo no se está rellenando ningún formulario."],
    [/^Empty message/, "El mensaje está vacío."],
    [/picture could not be used/, "Esa foto no se ha podido usar."],
    [/Failed to fetch|Load failed|NetworkError/, "Radar no responde. Ciérralo y vuelve a abrirlo."],
  ];
  return e => {
    e = String(e ?? "");
    for (const [re, t] of SAY) {
      const m = re.exec(e);
      if (m) return typeof t === "function" ? t(m) : t;
    }
    return e;
  };
}
/** The Spanish for a message, or the message itself when the table does not know it. */
export const spanish = makeSpanish();
/** The same code for the window's script, which has no imports. */
export const SAY_SOURCE = `const spanish=(${makeSpanish})();
`;
