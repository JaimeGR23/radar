import { expect, test } from "bun:test";
// The window's own Markdown for Claude's answers, taken from 11-chat.js as it is.
const src = await Bun.file(new URL("./11-chat.js", import.meta.url)).text();
const body = src.slice(src.indexOf("function md(text){"), src.indexOf("\nfunction splitActions"));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const md: (t: string) => string = new Function("redact", "hiddenHtml", "esc", body + "\nreturn md;")((s: string) => s, (s: string) => s, esc);

test("headings, quotes, rules and italics", () => {
  expect(md("### How it works\nStep one")).toBe("<h4>How it works</h4><p>Step one</p>");
  expect(md("> say this\n> and this\nafter")).toBe("<blockquote>say this<br>and this</blockquote><p>after</p>");
  expect(md("a\n---\nb")).toBe("<p>a</p><hr><p>b</p>");
  expect(md("it is *really* fast")).toBe("<p>it is <i>really</i> fast</p>");
});
test("no italics in arithmetic, code or snake_case", () => {
  expect(md("2 * 3 * 4")).toBe("<p>2 * 3 * 4</p>");
  expect(md("`a*b*c` and shadow_map_size")).toBe("<p><code>a*b*c</code> and shadow_map_size</p>");
});
test("lists and quotes stay apart", () => {
  expect(md("- one\n> quote\n- two")).toBe("<ul><li>one</li></ul><blockquote>quote</blockquote><ul><li>two</li></ul>");
});
test("bare links become links, without the full stop", () => {
  expect(md("see https://example.com/a.")).toBe('<p>see <a href="https://example.com/a">https://example.com/a</a>.</p>');
  expect(md("[docs](https://example.com)")).toBe('<p><a href="https://example.com">docs</a></p>');
});
test("text is escaped", () => {
  expect(md("<b>x</b> & y")).toBe("<p>&lt;b&gt;x&lt;/b&gt; &amp; y</p>");
});
