import { expect, test } from "bun:test";
import { between } from "./pick";
// The window's element helper, taken from 02-core.js as it is, with a tiny stand-in for the page.
const src = await Bun.file(new URL("./02-core.js", import.meta.url)).text();
const body = between(src, "LINK_OK", "toastEl");
const doc = {
  createElement: (tag: string) => ({
    tag,
    attrs: {} as Record<string, string>,
    setAttribute(k: string, v: string) {
      this.attrs[k] = v;
    },
    append() {},
    addEventListener() {},
  }),
  createTextNode: (t: string) => t,
};
const h: (tag: string, attrs: any) => any = new Function("document", body + "\nreturn h;")(doc);

test("a link never leads to a script, whatever the data says", () => {
  for (const bad of [
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "data:text/html,<script>x</script>",
    "vbscript:x",
    "//evil.example/x",
    "file:///C:/x",
  ])
    expect(h("a", { href: bad }).attrs.href).toBeUndefined();
  for (const ok of ["https://example.com/job", "http://example.com", "mailto:a@b.c", "/api/file?path=cv%2Fa.pdf", "#top", "?q=1"])
    expect(h("a", { href: ok }).attrs.href).toBe(ok);
});
