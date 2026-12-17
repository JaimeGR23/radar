import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { REDACT_SOURCE } from "../redact.js";
import { SAY_SOURCE } from "../say.js";

/** The window's script is 17 files that share one scope (page.ts joins them), so a name defined twice, a name that does
 *  not exist or a value used before the file that defines it has run is invisible to the build (issue #79). TypeScript
 *  reads them here as the browser does, as plain scripts in their order, and only these mistakes fail the test: the
 *  types of the window's code are not checked. */
const MISTAKES = new Map([
  [2300, "a name defined twice"],
  [2393, "a function defined twice"],
  [2451, "a name defined twice"],
  [2304, "a name that does not exist"],
  [2552, "a name that does not exist"],
  [2448, "used before it is defined"],
  [2449, "used before it is defined"],
  [2454, "used before it gets a value"],
]);

test("the window's scripts define each name once and use only names that exist", () => {
  const dir = import.meta.dir,
    parts = readdirSync(dir)
      .filter(f => /^\d\d-.*\.js$/.test(f))
      .sort()
      .map(f => join(dir, f));
  const head = /<script id="look">([\s\S]*?)<\/script>/.exec(readFileSync(join(dir, "page.html"), "utf8"))?.[1] ?? "";
  const made: Record<string, string> = {
    // set on window by the page's first script (page.html), before the rest loads
    [join(dir, "00-globals.d.ts")]:
      "declare var LOOK_TONE: any; declare function lookTone(...a: any[]): any; declare function paintLook(...a: any[]): any;",
    [join(dir, "00-page-head.js")]: head,
    [join(dir, "00-shared.js")]: REDACT_SOURCE + SAY_SOURCE,
  };
  const options: ts.CompilerOptions = {
    allowJs: true,
    checkJs: true,
    noEmit: true,
    target: ts.ScriptTarget.ESNext,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: [],
    skipLibCheck: true,
  };
  const host = ts.createCompilerHost(options),
    file = host.getSourceFile.bind(host),
    exists = host.fileExists.bind(host),
    read = host.readFile.bind(host);
  const key = (f: string) => Object.keys(made).find(k => k.replace(/\\/g, "/").toLowerCase() === f.replace(/\\/g, "/").toLowerCase());
  host.getSourceFile = (f, lang, ...rest) => {
    const k = key(f);
    return k ? ts.createSourceFile(f, made[k], lang) : file(f, lang, ...rest);
  };
  host.fileExists = f => !!key(f) || exists(f);
  host.readFile = f => {
    const k = key(f);
    return k ? made[k] : read(f);
  };
  const program = ts.createProgram([...Object.keys(made), ...parts], options, host);
  expect(program.getSourceFiles().filter(f => /[\\/]\d\d-[^\\/]*\.js$/.test(f.fileName)).length).toBe(parts.length + 2);
  const found = ts
    .getPreEmitDiagnostics(program)
    .filter(d => MISTAKES.has(d.code))
    .map(d => {
      const at = d.file && d.start != null ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : 0;
      return `${d.file?.fileName.split(/[\\/]/).pop()}:${at} ${MISTAKES.get(d.code)}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`;
    });
  // TypeScript lets plain JavaScript define a function twice (the later one silently wins): count every top-level name
  const where = new Map<string, string[]>();
  for (const f of program.getSourceFiles().filter(f => /[\\/]\d\d-[^\\/]*\.js$/.test(f.fileName)))
    for (const st of f.statements) {
      const names =
        ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)
          ? [st.name?.text]
          : ts.isVariableStatement(st)
            ? st.declarationList.declarations.flatMap(d => (ts.isIdentifier(d.name) ? [d.name.text] : []))
            : [];
      for (const n of names) if (n) where.set(n, [...(where.get(n) ?? []), f.fileName.split(/[\\/]/).pop()!]);
    }
  for (const [n, files] of where) if (files.length > 1) found.push(`${n} is defined twice: ${files.join(", ")}`);
  expect(found).toEqual([]);
}, 60000);
