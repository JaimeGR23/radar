/**
 * The window, end to end: Radar starts on made-up data, a headless Edge or Chrome opens it, and every view is drawn
 * in Spanish and in English, wide and narrow. It fails on a script error, on text such as "undefined" or "NaN", on a
 * view left empty and on a page wider than the window. Screenshots go to the output folder.
 *
 *   bun test/ui.ts <Radar.exe | radar-engine | src> [output folder] [es | en | btop | claude]
 *
 * The last word runs one part only: the four at the same time take a third of the time of the whole.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const target = process.argv[2] ?? "src",
  out = resolve(process.argv[3] ?? "dist/ui"),
  only = process.argv[4],
  part = (name: string) => !only || only === name;
if (only && !["es", "en", "btop", "claude"].includes(only)) throw new Error(`Unknown part: ${only}`);
const port = 47000 + Math.floor(Math.random() * 900);
const dir = mkdtempSync(join(tmpdir(), "radar-ui-"));
mkdirSync(out, { recursive: true });

/* ---- made-up data: a few applications, interviews before and after today, notes, a study list ---- */
const day = (n: number) => {
  const d = new Date(Date.now() + n * 864e5);
  return d.toISOString().slice(0, 10);
};
const at = (n: number, h: number) => {
  const d = new Date(Date.now() + n * 864e5);
  d.setUTCHours(h, 0, 0, 0);
  return d.toISOString();
};
export function fixture(root: string) {
  mkdirSync(join(root, "radar"), { recursive: true });
  const rows = [
    [
      "date",
      "company",
      "sector",
      "role",
      "role_type",
      "channel",
      "status",
      "contact_person",
      "fit_rating",
      "notes",
      "cv_file",
      "cover_letter_file",
      "source",
      "deadline",
    ],
    [
      day(-20),
      "Northwind Games",
      "games",
      "Graphics Programmer",
      "graphics",
      "linkedin",
      "interview",
      "Sam Rivera",
      "82",
      "First call went well. Follow-up ~" + day(3),
      "",
      "",
      "https://example.com/jobs/1",
      "",
    ],
    [
      day(-45),
      "Contoso Robotics",
      "robotics",
      "Rendering Engineer",
      "graphics",
      "web",
      "applied",
      "",
      "70",
      "",
      "",
      "",
      "https://example.com/jobs/2",
      "",
    ],
    [
      day(-10),
      "Fabrikam Studio",
      "games",
      "Engine Programmer",
      "engine",
      "email",
      "applied",
      "",
      "75",
      "",
      "",
      "",
      "https://example.com/jobs/3",
      "",
    ],
    [
      day(-60),
      "Litware",
      "software",
      "C++ Developer",
      "software",
      "linkedin",
      "rejected",
      "",
      "55",
      "status -> rejected (radar): email",
      "",
      "",
      "",
      "",
    ],
    [day(-2), "Adatum", "games", "Tools Programmer", "tools", "web", "drafted", "", "64", "", "", "", "https://example.com/jobs/5", day(9)],
  ];
  writeFileSync(
    join(root, "job_search_tracker.csv"),
    rows.map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n",
  );
  const key = (r: string[]) => `${r[0]}|${r[1].toLowerCase()}|${r[3].toLowerCase()}`;
  writeFileSync(
    join(root, "radar", "events.json"),
    JSON.stringify(
      {
        events: [
          {
            id: "ev-next",
            appKey: key(rows[1]),
            kind: "interview",
            status: "scheduled",
            title: "Technical interview",
            start: at(2, 14),
            end: at(2, 15),
            with: "Sam Rivera",
            where: "Teams",
            notes: "Rendering and C++ questions",
          },
          {
            id: "ev-past",
            appKey: key(rows[1]),
            kind: "call",
            status: "scheduled",
            title: "First call",
            start: at(-5, 9),
            end: at(-5, 9.5),
          },
          { id: "ev-pending", appKey: key(rows[3]), kind: "interview", status: "pending", title: "To schedule" },
          { id: "ev-dead", appKey: key(rows[5]), kind: "deadline", status: "scheduled", date: day(9), title: "Deadline" },
        ],
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, "radar", "notes.json"),
    JSON.stringify(
      {
        notes: [
          {
            id: "n1",
            text: "Asked about shadow maps and frame pacing.",
            appKey: key(rows[1]),
            pinned: true,
            createdAt: at(-5, 10),
            updatedAt: at(-5, 10),
          },
          {
            id: "n2",
            text: "Idea: write to Fabrikam's lead on LinkedIn.",
            appKey: null,
            pinned: false,
            createdAt: at(-1, 18),
            updatedAt: at(-1, 18),
          },
        ],
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, "radar", "settings.json"),
    JSON.stringify(
      {
        language: "es",
        timezone: "Europe/Madrid",
        seenVersion: "99.0.0",
        reminders: { on: false, leads: [] },
        profile: { name: "Alex Example", facts: { work: "Graphics programmer, C++ and Vulkan." } },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, "radar", "practice.json"),
    JSON.stringify(
      {
        topics: [
          {
            id: "t1",
            title: "Percentage-closer filtering",
            why: "Came up in the first call",
            tip: "Average several shadow-map comparisons around the point.",
            from: "Northwind Games",
            times: 2,
            done: false,
            at: at(-5, 11),
          },
        ],
        reviews: {},
        mocks: [],
      },
      null,
      2,
    ),
  );
  const k = key(rows[1]);
  writeFileSync(
    join(root, "radar", "prep.json"),
    JSON.stringify(
      {
        preps: {
          [k]: {
            appKey: k,
            company: "Northwind Games",
            role: "Graphics Programmer",
            eventId: "ev-next",
            lang: "es",
            status: "ready",
            startedAt: at(-1, 9),
            at: at(-1, 9.1),
            checked: [0],
            sheet: {
              summary: "A technical round about rendering.",
              stage: "60 minutes with a rendering lead.",
              company: {
                about: "A studio that makes racing games.",
                facts: ["About 200 people."],
                news: ["Shipped a new title."],
                culture: "Small teams.",
              },
              interviewer: {
                name: "Sam Rivera",
                found: false,
                about: "Could not confirm the public profile.",
                angle: "Expect depth on your shadow work.",
              },
              process: ["Call with HR (done).", "Technical round (this one)."],
              match: [
                { need: "Real-time shadows", you: "Cascaded shadow maps in your engine.", level: "strong" },
                { need: "Console experience", you: "None yet.", level: "gap" },
              ],
              questions: [
                { q: "How do you filter shadow maps?", kind: "technical", why: "It is in your CV.", how: "Explain PCF with your numbers." },
              ],
              cvTerms: [
                { term: "Percentage-closer filtering", explain: "Average several depth comparisons.", say: "I used a 3x3 kernel." },
              ],
              ask: ["What does the team ship next?"],
              checklist: ["Test the Teams link."],
              sources: [{ title: "Company site", url: "https://example.com" }],
            },
            chat: {
              sid: null,
              turns: [
                { role: "user", text: "Explain PCF", at: at(-1, 10) },
                {
                  role: "assistant",
                  text: '### The idea\nAverage **several** comparisons.\n\n> I used a 3x3 kernel.\n\n```topic\n{"title":"PCF","tip":"Average comparisons."}\n```',
                  at: at(-1, 10.01),
                },
              ],
            },
          },
        },
      },
      null,
      2,
    ),
  );
}

/* ---- a browser with its DevTools port ---- */
function browserPath(): string {
  const all = process.env.BROWSER
    ? [process.env.BROWSER]
    : process.platform === "win32"
      ? [
          "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
          "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
          "C:/Program Files/Google/Chrome/Application/chrome.exe",
        ]
      : process.platform === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
        : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  const p = all.find(f => existsSync(f));
  if (!p) throw new Error("No Edge or Chrome found (set BROWSER)");
  return p;
}
type Cdp = {
  send: (method: string, params?: object) => Promise<any>;
  on: (method: string, fn: (p: any) => void) => void;
  close: () => void;
};
async function cdp(ws: string): Promise<Cdp> {
  const sock = new WebSocket(ws);
  let n = 0;
  const wait = new Map<number, [(v: any) => void, (e: Error) => void]>(),
    subs = new Map<string, ((p: any) => void)[]>();
  await new Promise((ok, ko) => {
    sock.onopen = ok;
    sock.onerror = () => ko(new Error("DevTools did not answer"));
  });
  sock.onmessage = m => {
    const d = JSON.parse(String(m.data));
    if (d.id && wait.has(d.id)) {
      const [ok, ko] = wait.get(d.id)!;
      wait.delete(d.id);
      d.error ? ko(new Error(d.error.message)) : ok(d.result);
    } else for (const fn of subs.get(d.method) ?? []) fn(d.params);
  };
  return {
    send: (method, params = {}) =>
      new Promise((ok, ko) => {
        const id = ++n;
        wait.set(id, [ok, ko]);
        sock.send(JSON.stringify({ id, method, params }));
      }),
    on: (method, fn) => subs.set(method, [...(subs.get(method) ?? []), fn]),
    close: () => sock.close(),
  };
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until<T>(what: string, fn: () => Promise<T | undefined | null | false>, ms = 30000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    if (Date.now() > end) throw new Error("Timed out: " + what);
    await sleep(250);
  }
}

/* ---- the run ---- */
/** Other drawers worth drawing once per language. */
const EXTRA: Record<string, string> = {
  "drawer-new-event": "openEventForm(); 1",
  "drawer-new-app": "openNewApp(); 1",
  "drawer-hours": "openAvailEditor(); 1",
  "drawer-review": "openReview(state.events.get('ev-past')); 1",
  "drawer-help": "openHelp(); 1",
  "drawer-alerts": "openAlerts(); 1",
  "drawer-search": "openScrapeCfg(); 1",
  "drawer-mailboxes": "openMailboxes(); 1",
  "drawer-follow-ups": "fu.pick=null; openFollowUps(); 1",
  "drawer-chat-memory": "openChatMemory(); 1",
};
/** The search card at each step of a search, from made-up states, in the order they come: the bar must only move forward. */
const SCRAPE_STEPS = `(()=>{ const ago=s=>new Date(Date.now()-s*1000).toISOString();
  const portals={LinkedIn:{total:12,done:12,found:240,bad:0},freehire:{total:4,done:4,found:60,bad:0},EURES:{total:1,done:1,found:0,bad:1},"My companies":{total:3,done:3,found:12,bad:0}};
  const half={LinkedIn:{total:12,done:5,found:110,bad:0},freehire:{total:4,done:2,found:30,bad:0},EURES:{total:1,done:1,found:0,bad:1},"My companies":{total:3,done:0,found:0,bad:0}};
  const found={running:false,startedAt:ago(200),finishedAt:ago(60),total:20,done:20,raw:312,portals,summary:{raw:312,unique:41,fresh:37}};
  return [
    ["sites",{status:{running:true,phase:"sites",startedAt:ago(8)},triage:{}}],
    ["searching",{status:{running:true,startedAt:ago(75),total:20,done:8,raw:140,current:"LinkedIn · graphics programmer · Valencia",portals:half},triage:{}}],
    ["titles",{status:{running:true,phase:"titles",startedAt:ago(130),total:20,done:20,raw:312,portals},triage:{}}],
    ["reading",{status:found,triage:{running:true,phase:"reading",startedAt:ago(59),total:37,read:12,judged:0,interesting:0}}],
    ["first-look",{status:found,triage:{running:true,phase:"first-look",startedAt:ago(59),lookFrom:ago(20),total:37,read:37,judged:0,interesting:0,toLook:37,looked:15,firstNo:6}}],
    ["judging",{status:found,triage:{running:true,phase:"judging",startedAt:ago(59),judgeFrom:ago(30),total:37,read:37,judged:10,interesting:3,toLook:37,looked:37,firstNo:12,toJudge:25}}],
    ["done",{status:found,triage:{running:false,phase:"done",startedAt:ago(59),finishedAt:ago(2),total:37,read:37,judged:37,interesting:5,maybe:9,skipped:23,cost:0.12}}],
    ["nothing-new",{status:{...found,summary:{raw:312,unique:0,fresh:0}},triage:{}}],
    ["failed",{status:{running:false,startedAt:ago(40),finishedAt:ago(30),failed:"The job sites cannot be reached. Check your internet connection and try again."},triage:{}}],
  ]; })()`;
const problems: string[] = [],
  timings: [string, number][] = [];
const VIEWS = ["overview", "calendar", "apps", "mail", "jobs", "prep", "notes", "insights", "profile"];
const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b(?! ?[-:])/;
let app: ReturnType<typeof Bun.spawn> | null = null,
  browser: ReturnType<typeof Bun.spawn> | null = null,
  page: Cdp | null = null;
const profileDir = mkdtempSync(join(tmpdir(), "radar-ui-browser-"));
try {
  fixture(dir);
  const cmd = target === "src" ? [process.execPath, join(import.meta.dir, "..", "src", "main.ts")] : [resolve(target)];
  app = Bun.spawn([...cmd, "--no-open", "--port", String(port), "--dir", dir], { stdout: "ignore", stderr: "pipe" });
  const token = await until(
    "Radar's session",
    async () => {
      const t = existsSync(join(dir, "radar", "session.token")) && readFileSync(join(dir, "radar", "session.token"), "utf8").trim();
      return t && (await fetch(`http://127.0.0.1:${port}/api/ping`)).ok ? t : null;
    },
    60000,
  );
  browser = Bun.spawn(
    [
      browserPath(),
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--window-size=1400,900",
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  const devPort = await until("the browser's DevTools", async () =>
    readFileSync(join(profileDir, "DevToolsActivePort"), "utf8").split("\n")[0].trim(),
  );
  const tab = await until("a browser tab", async () =>
    ((await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json()) as any[]).find(t => t.type === "page"),
  );
  page = await cdp(tab.webSocketDebuggerUrl);
  let where = "start";
  page.on("Runtime.exceptionThrown", p =>
    problems.push(`[${where}] script error: ${p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text}`.slice(0, 600)),
  );
  page.on("Runtime.consoleAPICalled", p => {
    if (p.type === "error")
      problems.push(`[${where}] console.error: ${p.args?.map((a: any) => a.value ?? a.description).join(" ")}`.slice(0, 600));
  });
  // a script the Content Security Policy refuses (an inline one without its hash) only shows in the browser's log
  page.on("Log.entryAdded", p => {
    if (/Content Security Policy/i.test(p.entry?.text ?? "")) problems.push(`[${where}] ${p.entry.text}`.slice(0, 600));
  });
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  await page.send("Log.enable");
  const js = async (expr: string) => {
    const r = await page!.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (name: string) => {
    const r = await page!.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(out, name + ".png"), Buffer.from(r.data, "base64"));
  };
  const size = (w: number, hgt: number) =>
    page!.send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile: false });
  const open = async (lang: string) => {
    await page!.send("Page.navigate", { url: `http://127.0.0.1:${port}/?t=${token}` });
    await until("the page", () => js("typeof state!=='undefined'&&state.loaded===true"));
    await js(`localStorage.setItem("radar.lang",JSON.stringify(${JSON.stringify(lang)})); localStorage.removeItem("radar.view"); 1`);
    await page!.send("Page.reload");
    await until("the page again", () => js("typeof state!=='undefined'&&state.loaded===true&&LANG===" + JSON.stringify(lang)));
  };
  const look = async (label: string, sel: string) => {
    const r = await js(`(()=>{ const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return {missing:true};
      const text=el.innerText||""; return {text:text.slice(0,20000),len:text.trim().length,hidden:el.hidden||el.offsetParent===null,wide:document.documentElement.scrollWidth-innerWidth}; })()`);
    if (r.missing) {
      problems.push(`[${label}] ${sel} is missing`);
      return;
    }
    if (r.hidden) problems.push(`[${label}] ${sel} is not shown`);
    else if (r.len < 20) problems.push(`[${label}] ${sel} is empty`);
    const bad = BAD_TEXT.exec(r.text);
    if (bad)
      problems.push(`[${label}] shows "${bad[0]}": …${r.text.slice(Math.max(0, bad.index - 60), bad.index + 40).replace(/\s+/g, " ")}…`);
    if (r.wide > 2) problems.push(`[${label}] the page is ${r.wide}px wider than the window`);
  };
  for (const lang of ["es", "en"].filter(part)) {
    for (const [w, hgt] of [
      [1400, 900],
      [820, 1000],
    ]) {
      await size(w, hgt);
      where = `${lang} ${w}px start`;
      await open(lang);
      for (const v of VIEWS) {
        where = `${lang} ${w}px ${v}`;
        timings.push([
          where,
          await js(`(()=>{ const t=performance.now(); setView(${JSON.stringify(v)}); return performance.now()-t; })()`),
        ]);
        await sleep(500);
        await look(where, "#view-" + v);
        if (w === 1400) await shot(`${lang}-${v}`);
      }
      where = `${lang} ${w}px search progress`;
      await js(`setView("jobs"); clearInterval(scrapePoll); state.feat={...state.feat,claude:true}; window.__steps=${SCRAPE_STEPS}; 1`);
      let last = -1;
      for (let i = 0; i < 9; i++) {
        const [name, pct] = await js(
          `(()=>{ const [n,s]=window.__steps[${i}]; state.feat={...state.feat,claude:true}; state.scrape={...(state.scrape||{}),...s,config:state.scrape?.config||{}}; renderScrapeCard(); return [n,parseFloat(document.querySelector("#sc-bar").style.width)||0]; })()`,
        );
        where = `${lang} ${w}px search ${name}`;
        await sleep(900);
        await look(where, ".scrape-card");
        if (i < 7 && pct < last) problems.push(`[${where}] the bar went back from ${last}% to ${pct}%`);
        if (i < 7) last = pct;
        if (w === 1400 || name === "searching") await shot(`${lang}-${w}-search-${name}`);
      }
      where = `${lang} ${w}px interview prep`;
      await js(`openPrep(${JSON.stringify("")}+[...state.apps.keys()].find(k=>k.includes("northwind"))); 1`);
      await sleep(600);
      await look(where, "#view-prep");
      if (w === 1400) await shot(`${lang}-prep-sheet`);
      const prep = await js(
        `({topic:!!document.querySelector(".ip-topic"),quote:!!document.querySelector(".ip-md blockquote"),h4:!!document.querySelector(".ip-md h4"),cv:!!document.querySelector(".ip-docs")})`,
      );
      for (const [k, v] of Object.entries(prep)) if (!v) problems.push(`[${where}] missing ${k}`);
      await js("closePrep(); 1");
      if (w === 1400) {
        where = `${lang} find`;
        const found = await js(
          `(async()=>{ document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true})); const inp=document.querySelector(".find-in"); if(!inp) return "no box"; inp.value="northwind"; inp.dispatchEvent(new Event("input")); const rows=document.querySelectorAll(".find-row").length; inp.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})); await new Promise(r=>setTimeout(r,300)); return rows&&document.querySelector("#layer .drawer")?"ok":"rows "+rows; })()`,
        );
        if (found !== "ok") problems.push(`[${where}] Ctrl+K did not find and open an application: ${found}`);
        await js("closeLayer(); 1");
        where = `${lang} application drawer`;
        await js(`openApp([...state.apps.keys()][0]); 1`);
        await sleep(400);
        await look(where, "#layer");
        await shot(`${lang}-drawer-app`);
        await js("closeLayer(); 1");
        where = `${lang} event drawer`;
        await js(`openEvent("ev-next"); 1`);
        await sleep(400);
        await look(where, "#layer");
        await shot(`${lang}-drawer-event`);
        await js("closeLayer(); 1");
        for (const [name, fn] of Object.entries(EXTRA)) {
          where = `${lang} ${name}`;
          await js(fn);
          await sleep(500);
          await look(where, "#layer");
          await shot(`${lang}-${name}`);
          await js("closeLayer(); 1");
        }
      }
    }
  }
  if (part("claude")) {
    // Claude's chat: a long answer arrives while the person reads further up, and the chat stays where they are
    await size(1400, 900);
    await open("es");
    where = "chat scroll";
    const scroll = await js(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms)), real=window.fetch, enc=new TextEncoder(), box=document.querySelector("#ch-msgs");
    window.fetch=(u,o)=>String(u)!=="/api/chat"?real(u,o):Promise.resolve(new Response(new ReadableStream({async start(c){
      const send=e=>c.enqueue(enc.encode("data: "+JSON.stringify(e)+"\\n\\n"));
      for(let i=0;i<60;i++){ send({type:"TEXT_MESSAGE_CONTENT",delta:"Line "+i+" of a long answer.\\n\\n"}); await wait(25); }
      send({type:"RUN_FINISHED",threadId:"t",result:{text:Array.from({length:60},(_,i)=>"Line "+i+" of a long answer.").join("\\n\\n")}}); c.close();
    }})));
    try{
      const run=askClaude("Hello"); await wait(900);
      const followed=box.scrollHeight-box.scrollTop-box.clientHeight<40&&box.scrollHeight>box.clientHeight;
      box.scrollTop=30; const at=box.scrollTop; await wait(300); const during=box.scrollTop; await run; await wait(100);
      return {followed,at,during,after:box.scrollTop};
    } finally { window.fetch=real; document.querySelector("#ch-new").click(); }
  })()`);
    if (!scroll.followed || scroll.during !== scroll.at || scroll.after !== scroll.at)
      problems.push(`[${where}] the chat moved the person who scrolled up: ${JSON.stringify(scroll)}`);
    // answering an email: Claude does nothing until asked, a question writes no email, and "write" does
    where = "mail answer";
    const answer = await js(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms)), real=window.fetch, sent=[]; state.feat={...state.feat,claude:true};
    window.fetch=(u,o)=>{ if(String(u)!=="/api/mail/reply") return real(u,o); const b=JSON.parse(o.body); sent.push(b);
      return Promise.resolve(new Response(JSON.stringify(b.step==="talk"?{answer:"They ask for **Tuesday**."}:{text:"Hi Sam,\\n\\nTuesday works.\\n\\nBest,\\nAlex",note:"I kept it short.",to:"sam@example.com"}),{headers:{"content-type":"application/json"}})); };
    try{
      const g={wait:{id:"x"}}; ml.sel="x"; const foot=h("div",{class:"ml-reply"}); drawer("Sam Rivera","Graphics Programmer",foot); renderReply(foot,g);
      const btn=t=>[...foot.querySelectorAll("button")].find(b=>b.textContent.trim()===t), type=v=>{ const s=foot.querySelector("#ml-say"); s.value=v; s.oninput(); };
      const quiet=sent.length===0&&!foot.querySelector(".ml-q");
      type("What day do they ask for?"); btn("Preguntar").click(); await wait(200);
      const asked=sent[0]?.step==="talk"&&sent[0].say==="What day do they ask for?"&&!foot.querySelector(".ml-draft")&&/Tuesday/.test(foot.querySelector(".ml-talk").textContent);
      type("Say Tuesday"); btn("Escribir la respuesta").click(); await wait(200);
      const wrote=sent[1]?.step==="write"&&sent[1].say==="Say Tuesday"&&sent[1].talk.length===1&&/Tuesday works/.test(foot.querySelector(".ml-draft")?.value||"");
      return {quiet,asked,wrote,n:sent.length};
    } finally { window.fetch=real; }
  })()`);
    if (!answer.quiet || !answer.asked || !answer.wrote || answer.n !== 2) problems.push(`[${where}] ${JSON.stringify(answer)}`);
    await look(where, "#layer");
    await shot("es-mail-answer");
    await js(`ml.replies.delete("x"); ml.sel=null; closeLayer(); 1`);
  }
  // the btop look reshapes the boxes, the tabs and the meters: every view once more in it, wide and narrow
  for (const [w, hgt] of part("btop")
    ? [
        [1400, 900],
        [820, 1000],
      ]
    : []) {
    await size(w, hgt);
    where = `btop ${w}px start`;
    await open("es");
    await js(`localStorage.setItem("radar.look",JSON.stringify("btop")); 1`);
    await page.send("Page.reload");
    await until("the page in btop", () =>
      js("typeof state!=='undefined'&&state.loaded===true&&document.documentElement.dataset.look==='btop'"),
    );
    for (const v of VIEWS) {
      where = `btop ${w}px ${v}`;
      await js(`setView(${JSON.stringify(v)}); 1`);
      await sleep(500);
      await look(where, "#view-" + v);
      if (w === 1400) await shot(`btop-${v}`);
    }
  }
} catch (e: any) {
  problems.push("The run stopped: " + e.message);
} finally {
  page?.close();
  browser?.kill();
  app?.kill();
  await sleep(800);
  for (const d of [dir, profileDir])
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {}
}
const slow = timings
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)
  .map(([k, ms]) => `${k} ${ms.toFixed(0)} ms`)
  .join(", ");
console.log(`Slowest views to draw: ${slow}`);
console.log(
  problems.length
    ? `${problems.length} problem(s):\n` + [...new Set(problems)].map(p => "- " + p).join("\n")
    : `The window works${only ? ` (${only})` : ""}. Screenshots in ${out}`,
);
process.exit(problems.length ? 1 : 0);
