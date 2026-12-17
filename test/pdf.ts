// Draws an invented CV long enough for two pages: bun test/pdf.ts out.pdf   (or out.html --html)
import { type Doc, docHtml } from "../src/docs";
import { htmlToPdf } from "../src/pdf";
const job = (n: number) => ({
  title: `Auxiliar de enfermería ${n}`,
  place: "Residencia Ejemplo, Zaragoza",
  dates: `201${n} - 201${n + 1}`,
  points: [
    "Cuidado diario de 20 personas mayores en turno de noche.",
    "Coordinación con enfermería y familias.",
    "Registro de constantes y medicación.",
  ],
});
const d: Doc = {
  company: "Clínica Ejemplo",
  title: "TCAE",
  url: "",
  lang: "es",
  name: "Lucía Núñez Peña",
  contact: "600 000 000 · lucia@example.com · Zaragoza",
  cv: {
    headline: "Auxiliar de enfermería",
    summary: "Siete años cuidando a personas mayores. Carnet de conducir y coche propio.",
    sections: [
      { title: "Experiencia", items: [1, 2, 3, 4, 5, 6, 7, 8].map(job) },
      { title: "Idiomas", list: ["Español: nativo", "Rumano: B2 (ș, ț, ă)", "Polski: ł, ą"] },
    ],
  },
};
const html = docHtml(d, "cv", null),
  out = process.argv[2]!;
await Bun.write(out, process.argv.includes("--html") ? html : await htmlToPdf(html));
console.log(out, Bun.file(out).size);
