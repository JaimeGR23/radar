/** Window code for the tests, taken from a script of src/web as it is: the top-level statements that define some names
 *  (pick), or every statement from the one that defines a name up to the one that defines another (between). Read by
 *  the syntax tree, so a change of layout (the formatter) never breaks a test. */
import ts from "typescript";

const tree = (src: string) => ts.createSourceFile("window.js", src, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
function names(st: ts.Statement): string[] {
  if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) return [st.name.text];
  if (ts.isVariableStatement(st)) return st.declarationList.declarations.flatMap(d => (ts.isIdentifier(d.name) ? [d.name.text] : []));
  return [];
}
/** The statements that define these names, in the order of the file. */
export function pick(src: string, wanted: string[]): string {
  const t = tree(src),
    left = new Set(wanted),
    out: string[] = [];
  for (const st of t.statements) {
    const n = names(st);
    if (n.some(x => left.has(x))) {
      out.push(st.getText(t));
      for (const x of n) left.delete(x);
    }
  }
  if (left.size) throw new Error(`Not in the script: ${[...left].join(", ")}`);
  return out.join("\n");
}
/** The statements from the one that defines `from` to the one before the one that defines `to`. */
export function between(src: string, from: string, to: string): string {
  const t = tree(src),
    all = [...t.statements];
  const a = all.findIndex(st => names(st).includes(from)),
    b = all.findIndex(st => names(st).includes(to));
  if (a < 0 || b <= a) throw new Error(`Not in the script: ${from} before ${to}`);
  return all
    .slice(a, b)
    .map(st => st.getFullText(t))
    .join("");
}
