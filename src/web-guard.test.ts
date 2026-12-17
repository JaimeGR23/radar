import { expect, test } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonical, companyPage, fetchRefusal, redirectOf, searchLinks, siteName, siteNames, WEB_FETCH_LIMIT } from "./web-guard";
import { guardSettings, runGuard } from "./command-guard";
import { applyCommand } from "./assistant";
import { onceFlags } from "./claude";

test("addresses are compared without www, #, the final / or http", () => {
  expect(canonical("http://www.Larian.com/careers/#top")).toBe("https://larian.com/careers");
  expect(canonical("https://larian.com/careers?team=VFX")).toBe("https://larian.com/careers?team=VFX");
  expect(canonical("https://user:pw@x.example/")).toBeNull();
  expect(canonical("file:///C:/Users/x/.ssh/id_rsa")).toBeNull();
  expect(canonical("not a url")).toBeNull();
});

test("the company's own site is the one named after it", () => {
  expect(siteNames("Larian Studios")).toEqual(["larianstudios", "larian"]);
  expect(siteNames("The Game Kitchen")).toEqual(["thegamekitchen", "kitchen"]);
  expect(siteNames("Nubaria Sistemas Inteligentes S.L.")).toContain("nubaria");
  expect(siteName("careers.larian.com")).toBe("larian");
  expect(siteName("www.qualcomm.co.uk")).toBe("qualcomm");
  expect(siteName("the-game-kitchen.com")).toBe("thegamekitchen");
  const ok = (u: string, c = "Larian Studios") => companyPage(new URL(u), c);
  expect(ok("https://larian.com/careers")).toBe(true);
  expect(ok("https://www.larian.com/jobs/engine-programmer")).toBe(true);
  expect(ok("https://larian.com/careers?team=VFX")).toBe(false); // "?" could carry a text
  expect(ok("https://larian.com:8443/careers")).toBe(false);
  expect(ok(`https://larian.com/${"a".repeat(70)}`)).toBe(false);
  expect(ok("https://larian-jobs.example/careers")).toBe(false);
  expect(ok("https://larian.com.evil.example/careers")).toBe(false);
  expect(ok("https://evil.example/larian")).toBe(false);
  expect(ok("https://studios.example/x")).toBe(false); // a generic word of the name is not the company
  expect(ok("https://larian.com/careers", "")).toBe(false);
});

test("WebFetch opens what the web gave this run, the posting and the company's site, and nothing the model wrote", () => {
  const seen = new Set([canonical("https://www.glassdoor.com/Interview/Larian-Studios-Interview-Questions-E1.htm?x=1")!]);
  const scope = { company: "Larian Studios", posting: "https://jobs.lever.co/larian/81f77b67" };
  const no = (u: string, n = 0) => expect(fetchRefusal(u, seen, scope, n)).not.toBeNull();
  const yes = (u: string, n = 0) => expect(fetchRefusal(u, seen, scope, n)).toBeNull();
  yes("https://glassdoor.com/Interview/Larian-Studios-Interview-Questions-E1.htm?x=1");
  yes("https://jobs.lever.co/larian/81f77b67/");
  yes("https://larian.com/careers");
  no("https://glassdoor.com/Interview/Larian-Studios-Interview-Questions-E1.htm?x=2");
  no("https://evil.example/?d=Jane+Doe+jane@example.com");
  no("https://evil.example/jane-doe");
  no("https://jobs.lever.co/larian/other");
  no("https://larian.com/careers", WEB_FETCH_LIMIT);
  expect(fetchRefusal("https://evil.example/x", seen, scope, 0)).toContain("WebSearch");
});

test("what a search found and where a page redirects come from Claude Code's answer, not from the text the model wrote", () => {
  const search = {
    query: "Larian careers https://evil.example/q",
    results: [
      {
        tool_use_id: "s",
        content: [
          { title: "larian.com", url: "https://larian.com/careers?team=VFX" },
          { title: "x", url: "https://builtin.com/company/larian-studios/jobs" },
        ],
      },
      "Larian careers https://evil.example/q is ...",
    ],
  };
  expect(searchLinks(search)).toEqual(["https://larian.com/careers?team=VFX", "https://builtin.com/company/larian-studios/jobs"]);
  expect(searchLinks({})).toEqual([]);
  const moved = {
    code: 301,
    result:
      "REDIRECT DETECTED: The URL redirects to a location that was not fetched automatically.\n\n    Original URL: https://aka.ms/vscode\n    Redirect URL (from the server's Location header — server-supplied, not verified): https://code.visualstudio.com/?WT.mc_id=x\n    Status: 301 Moved Permanently",
  };
  expect(redirectOf(moved)).toBe("https://code.visualstudio.com/?WT.mc_id=x");
  expect(redirectOf({ ...moved, code: 200 })).toBeNull();
});

test("the hook records searches, follows redirects only from given pages, counts pages and refuses the rest", async () => {
  const sid = `test-${process.pid}-${Date.now()}`,
    file = join(tmpdir(), "radar-web-guard", `${sid}.txt`);
  const argv = ["x", "--guard", "web", "--dir", "D:/data", "--company", "Larian Studios", "--posting", "https://jobs.lever.co/larian/1"];
  const call = (ev: object) => runGuard(argv, JSON.stringify({ session_id: sid, ...ev }));
  const fetch = async (url: string) => {
    const out = await call({ hook_event_name: "PreToolUse", tool_name: "WebFetch", tool_input: { url } });
    return out ? JSON.parse(out).hookSpecificOutput.permissionDecision : "allow";
  };
  try {
    expect(await fetch("https://builtin.com/company/larian-studios/jobs")).toBe("deny");
    expect(
      await call({
        hook_event_name: "PostToolUse",
        tool_name: "WebSearch",
        tool_input: { query: "Larian" },
        tool_response: {
          results: [
            {
              content: [
                { title: "b", url: "https://builtin.com/company/larian-studios/jobs" },
                { title: "s", url: "https://aka.ms/short" },
              ],
            },
          ],
        },
      }),
    ).toBe("");
    expect(await fetch("https://builtin.com/company/larian-studios/jobs")).toBe("allow");
    expect(await fetch("https://jobs.lever.co/larian/1")).toBe("allow");
    expect(await fetch("https://larian.com/about")).toBe("allow");
    expect(await fetch("https://evil.example/?who=jane")).toBe("deny");
    // a redirect from a search result is opened; one from a page the model named (the company site) is not
    const moved = (from: string, to: string) =>
      call({
        hook_event_name: "PostToolUse",
        tool_name: "WebFetch",
        tool_input: { url: from },
        tool_response: { code: 302, result: `Redirect URL (from the server's Location header): ${to}` },
      });
    await moved("https://aka.ms/short", "https://learn.microsoft.com/page");
    await moved("https://larian.com/go/x", "https://evil.example/x");
    expect(await fetch("https://learn.microsoft.com/page")).toBe("allow");
    expect(await fetch("https://evil.example/x")).toBe("deny");
    // the subagent (same session) and Read are not in the way
    expect(
      await runGuard(argv, JSON.stringify({ session_id: sid, hook_event_name: "PreToolUse", tool_name: "Read", tool_input: {} })),
    ).toBe("");
    expect(
      JSON.parse(await call({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } })).hookSpecificOutput
        .permissionDecisionReason,
    ).toContain("no commands");
    for (let i = 0; i < WEB_FETCH_LIMIT; i++) await fetch("https://larian.com/careers");
    expect(await fetch("https://larian.com/careers")).toBe("deny");
    expect(
      await runGuard(
        argv,
        JSON.stringify({
          session_id: "../../x",
          hook_event_name: "PreToolUse",
          tool_name: "WebFetch",
          tool_input: { url: "https://larian.com/" },
        }),
      ),
    ).toContain("deny");
  } finally {
    rmSync(file, { force: true });
  }
  expect(existsSync(file)).toBe(false);
});

test("every run that can fetch carries the web guard", () => {
  const apply = applyCommand(["claude"], "{}", "p.txt", ["Radar.exe"], "D:/data", {
    company: "Acme",
    posting: "https://acme.example/job/1",
  });
  const s = JSON.parse(apply[apply.indexOf("--settings") + 1]);
  expect(s.hooks.PreToolUse[0].matcher).toBe("Bash|WebFetch");
  expect(s.hooks.PostToolUse[0].matcher).toBe("WebSearch|WebFetch");
  expect(s.hooks.PreToolUse[0].hooks[0].args).toEqual([
    "--guard",
    "apply",
    "--dir",
    "D:/data",
    "--company",
    "Acme",
    "--posting",
    "https://acme.example/job/1",
  ]);
  const once = onceFlags(["WebSearch", "WebFetch", "Read"], "D:/data", { company: "Acme" }, ["Radar.exe"]),
    o = JSON.parse(once[once.indexOf("--settings") + 1]);
  expect(o.hooks.PreToolUse[0].matcher).toBe("WebFetch");
  expect(o.hooks.PreToolUse[0].hooks[0].onFailure).toBe("block");
  expect(onceFlags(["WebSearch"], "D:/data")).not.toContain("--settings");
  expect(JSON.parse(guardSettings("fill", ["Radar.exe"], "D:/data")).hooks.PostToolUse).toBeUndefined();
});
