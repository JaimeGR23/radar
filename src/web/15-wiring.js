/* ---------------- wiring ---------------- */
if (navigator.userAgentData?.brands?.some(b => b.brand === "Chromium")) {
  const ns = "http://www.w3.org/2000/svg",
    mk = (t, a, ...k) => {
      const e = document.createElementNS(ns, t);
      for (const n in a) e.setAttribute(n, a[n]);
      e.append(...k);
      return e;
    };
  const img = mk("feImage", { x: 0, y: 0, result: "map", preserveAspectRatio: "none" }),
    f = mk(
      "filter",
      {
        id: "lens",
        x: 0,
        y: 0,
        width: "100%",
        height: "100%",
        filterUnits: "objectBoundingBox",
        primitiveUnits: "userSpaceOnUse",
        "color-interpolation-filters": "sRGB",
      },
      img,
      mk("feDisplacementMap", { in: "SourceGraphic", in2: "map", scale: 34, xChannelSelector: "R", yChannelSelector: "G" }),
    );
  document.body.append(mk("svg", { width: 0, height: 0, style: "position:absolute", "aria-hidden": "true" }, f));
  new ResizeObserver(([e]) => {
    const b = e.target.getBoundingClientRect(),
      w = Math.round(b.width),
      t = Math.round(b.height);
    if (!w || !t) return;
    img.setAttribute("width", w);
    img.setAttribute("height", t);
    img.setAttribute(
      "href",
      "data:image/svg+xml," +
        encodeURIComponent(
          `<svg xmlns="${ns}" width="${w}" height="${t}"><defs><linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#0f0"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="5"/></filter></defs><rect width="${w}" height="${t}" fill="url(#x)"/><rect width="${w}" height="${t}" fill="url(#y)" style="mix-blend-mode:screen"/><rect x="9" y="9" width="${w - 18}" height="${t - 18}" rx="${t / 2 - 9}" fill="#808000" filter="url(#b)"/></svg>`,
        ),
    );
    document.documentElement.dataset.lens = "";
  }).observe($(".tabs"));
}
new EventSource("/api/alive");
setTimeout(claudeUse, 1500);
setInterval(claudeUse, 3 * 60000);
document.addEventListener("visibilitychange", claudeUse); // closing the window ends this stream, and Radar quits
document.addEventListener(
  "click",
  e => {
    const a = e.target.closest?.("a[href^='https:']");
    if (!a) return;
    e.preventDefault();
    api("/api/open", { method: "POST", body: JSON.stringify({ url: a.href }) }).catch(err => toast(err.message));
  },
  true,
);
for (const t of document.querySelectorAll(".tab"))
  t.addEventListener("click", () => {
    const go = () => setView(t.dataset.view);
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(go);
    else go();
  });
$("#help").onclick = openHelp;
$("#lang").onclick = async () => {
  LANG = LANG === "es" ? "en" : "es";
  lsSet("radar.lang", LANG);
  applyI18n();
  state.finder = null;
  renderAll();
  renderChat();
  claudeUse();
  const said = state.mail?.briefing?.lines?.length;
  try {
    await api("/api/settings", posts({ language: LANG }));
  } catch (e) {
    return toast(e.message);
  }
  if (said && state.feat?.claude && !ml.busy && !state.mail.progress?.running) sumMail();
}; // Claude's own words change too
$("#cal-mode-week").onclick = () => {
  state.cal.mode = "week";
  lsSet("radar.calmode", "week");
  renderCal();
};
$("#cal-mode-month").onclick = () => {
  state.cal.mode = "month";
  lsSet("radar.calmode", "month");
  renderCal();
};
$("#cal-today").onclick = () => {
  state.cal.anchor = new Date();
  renderCal();
};
const shiftMonth = n => {
  const p = partsIn(state.cal.anchor);
  const m0 = p.m - 1 + n;
  return zoned(p.y + Math.floor(m0 / 12), (((m0 % 12) + 12) % 12) + 1, 1, 12);
};
$("#cal-prev").onclick = () => {
  state.cal.anchor = state.cal.mode === "week" ? new Date(state.cal.anchor.getTime() - 7 * 864e5) : shiftMonth(-1);
  renderCal();
};
$("#cal-next").onclick = () => {
  state.cal.anchor = state.cal.mode === "week" ? new Date(state.cal.anchor.getTime() + 7 * 864e5) : shiftMonth(1);
  renderCal();
};
$("#cal-add").onclick = () => openEventForm({});
$("#f-run").onclick = runFinder;
$("#f-copy").onclick = () => copyText(state.finder?.text || "", $("#f-text"));
$("#f-avail").onclick = openAvailEditor;
$("#q").addEventListener("input", e => {
  state.q = e.target.value;
  renderBoard();
});
$("#sort").addEventListener("change", e => {
  state.sort = e.target.value;
  renderBoard();
});
$("#new-app").onclick = openNewApp;
$("#fu-btn").onclick = () => {
  fu.pick = null;
  openFollowUps();
};
$("#ml-check").onclick = startMail;
$("#ml-boxes").onclick = openMailboxes;
$("#ml-q").addEventListener("input", e => {
  ml.q = e.target.value;
  ml.max = 30;
  renderMail();
});
$("#mode-board").onclick = () => {
  state.appsMode = "board";
  lsSet("radar.appsmode", "board");
  renderBoard();
};
$("#mode-table").onclick = () => {
  state.appsMode = "table";
  lsSet("radar.appsmode", "table");
  renderBoard();
};
$("#notify").onclick = openAlerts;
$("#ver").onclick = async () => {
  if (state.app?.update?.state === "ready" && state.app.restarts) return restartRadar();
  toast(L2("Buscando una versión nueva…", "Looking for a new version…"));
  try {
    await api("/api/update", posts({}));
    await load();
    toast(updateLine().textContent);
  } catch (e) {
    toast(e.message);
  }
};
$("#rh-owner").onclick = e => {
  e.preventDefault();
  setView("profile");
};
$("#jm-top").onclick = () => {
  state.jobsMode = "top";
  renderJobs();
};
$("#jm-search").onclick = () => {
  state.jobsMode = "search";
  renderJobs();
  setTimeout(() => $("#hq").focus(), 30);
};
$("#sc-btn").onclick = startScrape;
$("#sc-cfg").onclick = openScrapeCfg;
$("#sc-al").onclick = openAlerts;
$("#hq").addEventListener("input", e => {
  state.hq = e.target.value;
  clearTimeout(histTimer);
  histTimer = setTimeout(runHistory, 250);
});
$("#hstatus").addEventListener("change", e => {
  state.hstatus = e.target.value;
  runHistory();
});
$("#jq").addEventListener("input", e => {
  state.jq = e.target.value;
  renderJobs();
});
$("#jsort").addEventListener("change", e => {
  state.jobSort = e.target.value;
  lsSet("radar.jobsort", state.jobSort);
  renderJobs();
});
$("#sform").addEventListener("submit", e => {
  e.preventDefault();
  runSearch();
});
$("#ncomp").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("#n-text").value.trim();
  if (!text) return;
  const prev = state.nedit ? state.notes.find(n => n.id === state.nedit) : null;
  if (
    await saveNote({ ...(prev || {}), id: state.nedit || undefined, text, appKey: $("#n-app").value || null, pinned: $("#n-pin").checked })
  ) {
    $("#n-text").value = "";
    $("#n-pin").checked = false;
    state.nedit = null;
  }
});
$("#n-text").addEventListener("keydown", e => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) {
    e.preventDefault();
    $("#ncomp").requestSubmit();
  }
});
$("#nq").addEventListener("input", e => {
  state.nq = e.target.value;
  renderNotes();
});
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
  if ($("#layer").children.length) return;
  const go = ["overview", "calendar", "apps", "mail", "jobs", "prep", "notes", "insights", "chat"][e.key - 1];
  if (go) {
    setView(go);
    if (go === "chat") {
      $("#ch-input").focus();
      e.preventDefault();
    }
  } else if (e.key === "/") {
    e.preventDefault();
    setView("apps");
    $("#q").focus();
  } else if (e.key === "n") {
    e.preventDefault();
    openEventForm({});
  }
});
const fitChat = () =>
  document.documentElement.style.setProperty("--off", Math.max(0, Math.round($(".repohead").getBoundingClientRect().top)) + "px");
addEventListener("scroll", fitChat, { passive: true });
addEventListener("resize", fitChat);
fitChat();
$("#ch-form").addEventListener("submit", e => {
  e.preventDefault();
  if (chat.busy) return toast(L2("Claude está respondiendo, espera un momento", "Claude is answering, one moment"));
  const v = $("#ch-input").value;
  $("#ch-input").value = "";
  $("#ch-input").style.height = "";
  askClaude(v);
});
$("#ch-input").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    $("#ch-form").requestSubmit();
  }
});
$("#ch-input").addEventListener("input", e => {
  e.target.style.height = "auto";
  e.target.style.height = Math.min(160, e.target.scrollHeight) + "px";
});
$("#ch-stop").onclick = () => chat.ctl?.abort();
$("#ch-new").onclick = () => {
  if (chat.busy) return;
  chat.turns = [];
  chat.sessionId = null;
  chat.proposals = {};
  chat.mode = "chat";
  saveChat();
  renderChat();
};
$("#work-exit").onclick = exitWork;
$("#ch-mem").onclick = openChatMemory;
(() => {
  const handle = $("#ch-resize"),
    shell = $("#shell");
  const MIN = 320;
  const setW = w => {
    const max = Math.round(innerWidth * 0.72);
    w = Math.max(MIN, Math.min(max, Math.round(w)));
    shell.style.setProperty("--chatw", w + "px");
    return w;
  };
  const saved = lsGet("radar.chatw", null);
  if (saved) setW(saved);
  let drag = null;
  handle.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, w: $("#chatpanel").getBoundingClientRect().width };
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {}
    handle.classList.add("drag");
    document.body.classList.add("resizing");
  });
  handle.addEventListener("pointermove", e => {
    if (drag) setW(drag.w + (drag.x - e.clientX));
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    handle.classList.remove("drag");
    document.body.classList.remove("resizing");
    lsSet("radar.chatw", $("#chatpanel").getBoundingClientRect().width);
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("dblclick", () => {
    shell.style.removeProperty("--chatw");
    lsSet("radar.chatw", null);
  });
  handle.addEventListener("keydown", e => {
    const w = $("#chatpanel").getBoundingClientRect().width;
    if (e.key === "ArrowLeft") {
      lsSet("radar.chatw", setW(w + 40));
      e.preventDefault();
    }
    if (e.key === "ArrowRight") {
      lsSet("radar.chatw", setW(w - 40));
      e.preventDefault();
    }
  });
})();

LANG = lsGet("radar.lang", null) || ((navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en");
state.cal.mode = lsGet("radar.calmode", innerWidth < 700 ? "month" : "week");
state.jobSort = lsGet("radar.jobsort", "fit");
state.appsMode = lsGet("radar.appsmode", innerWidth < 700 ? "board" : "board");
state.filter = lsGet("radar.filter", "open");
applyI18n();
setSync("", T("loading"));
const hashView = location.hash.slice(1);
const startView = ["overview", "calendar", "apps", "mail", "jobs", "prep", "notes", "insights", "profile", "chat"].includes(hashView)
  ? hashView
  : lsGet("radar.view", "overview");
setView(startView === "chat" && innerWidth > 1100 ? "overview" : startView);
renderChat();
load().then(() => {
  checkMail();
  showNews();
});
// While Radar is open, a draft turns into "sent" by itself when the company's receipt arrives: look every 10 minutes, only while there are drafts
setInterval(() => {
  if (![...(state.apps?.values() || [])].some(a => a.status === "drafted")) return;
  checkMail();
  if ((state.settings?.mail || []).length && state.feat?.claude && !state.mail?.progress?.running && !ml.timer)
    api("/api/mail/check", posts({}))
      .then(d => {
        state.mail = { ...state.mail, progress: d.progress };
        followMail(true);
      })
      .catch(() => {});
}, 10 * 60000);
setInterval(poll, 3000);
setInterval(() => {
  if (state.lastMain === "overview" && !document.hidden) renderOverview();
}, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) poll();
});
