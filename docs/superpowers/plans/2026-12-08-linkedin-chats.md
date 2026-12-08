# LinkedIn messages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** LinkedIn "new message" emails become chats in Radar's mail view, shown prominently, tied to their application, completed by pasting the conversation and checked later against LinkedIn's messages.csv.

**Architecture:** Pure parsing/matching in a new `src/chats.ts` (no I/O except its own JSON file); `mail.ts` routes LinkedIn notices there instead of to Claude; three API routes in `server.ts`; a card in `src/web/05-mail-postings-notes.js`.

**Tech Stack:** Bun + TypeScript, bun:test, vanilla JS page.

**Spec:** `docs/superpowers/specs/2026-12-08-linkedin-chats-design.md`

## Global Constraints
- Never request linkedin.com. Store only `https://www.linkedin.com/messaging/thread/<id>/` and `https://www.linkedin.com/in/<slug>`; never the email's query strings (they carry otpToken).
- Chats file: `join(DATA_DIR, "linkedin.json")`, shape `{ chats: Chat[] }`.
- Pasted text capped at 20000 chars; export messages per chat capped at 200.
- UI text in Spanish and English through `L2(es, en)`.

## Review Focus
- Several notices for the same conversation (Mickaela x2): one chat, newest date, `count` 2; a notice after "Hecho" reopens it.
- Notices that are not messages (profile views from messages-noreply, invitations, job alerts) are never chats.
- A headline whose company is not in the tracker: chat has `appKey: null` and still shows.
- messages.csv whose conversation id format differs from the email's: falls back to the sender's profile slug.
- Pasting with Claude not connected: the text is kept, no summary, no error.

---

### Task 1: Parsing and matching (`src/chats.ts`)

**Files:** Create `src/chats.ts`, `src/chats.test.ts`

**Interfaces — Produces:**
- `type Chat = { id: string; name: string; headline: string; profile: string; url: string; at: string; first: string; count: number; appKey: string | null; text?: string; pastedAt?: string; say?: string; done?: boolean; export?: { at: string; from: string; text: string }[]; check?: "same" | "more" | null }`
- `isLinkedinMessage(from: string, subject: string): boolean` — from `@linkedin.com` and subject matches `/messaged you|sent you a (new )?message|new message|te ha enviado un mensaje|nuevo mensaje|InMail/i`, or sender is `messaging-digest-noreply@` / `inmail-hit-reply@`.
- `linkedinNotice(from, subject, text, at): Omit<Chat,"appKey"|"first"|"count"> | null` — needs a `messaging/thread/<id>` link, else null.
- `chatApp(c: {name, headline}, rows: {key, company, sector?, notes?, contact?, status}[]): string | null` — company key (contacts.ts `companyKey`, ≥4 chars) contained in the headline's key, or the sender's full name in the row text; prefer open over closed, then newest.
- `addNotices(chats: Chat[], notices, appOf): Chat[]` — merge by id.
- `parseMessagesCsv(rows: string[][]): { conv: string; from: string; profile: string; at: string; text: string }[]`
- `checkExport(chats: Chat[], msgs): { chats: Chat[]; matched: number }`

- [ ] Step 1: tests — Richard's real email body (name "Richard H.", headline "BAE Systems OneArc - Global Talent Acquisition Partner", profile `https://www.linkedin.com/in/richhaider`, url `https://www.linkedin.com/messaging/thread/2-Y2E1...==/`, no `otpToken` anywhere in the result); "48 people visited your profile" → false; invitation → false; `chatApp` matches tracker company "onearc" and the name "Richard Haider" in notes; two notices same thread → count 2 and `done` cleared; export matched by id and by slug, `check` "same" when every export line from the other person is in the pasted text, else "more".
- [ ] Step 2: `bun test src/chats.test.ts` fails (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: tests pass.
- [ ] Step 5: commit.

### Task 2: Mail check and API

**Files:** Modify `src/mail.ts` (`newMail` picks `isLinkedinMessage` too; `look()` splits them out before Claude, `storeChats`), `src/server.ts` routes, `src/chats.ts` storage (`readChats`, `saveChats`, `pasteChat(body)`, `markChat(body)`, `importMessages(body)`); `mailState()` adds `chats`.

- `pasteChat` stores text, and if `claudeReady()` asks Claude (`askObject`, secret) for `{ say: ≤20 words in the UI language, app: index or -1, reply: boolean }` with the applications list; Claude failing keeps the text.
- Routes: `POST /api/linkedin/paste`, `/api/linkedin/mark`, `/api/linkedin/import`.
- [ ] Test `addNotices` is used by `look` through an exported `chatNotices(mails)` split helper: given mixed `Found[]`, returns `[linkedinNotices, others]`.
- [ ] Run full `bun test src`; commit.

### Task 3: Mail view card

**Files:** Modify `src/web/05-mail-postings-notes.js`, `src/web/03-views.js` (tab counter adds chats waiting), `src/web/page.html` (container + CSS).

- Card `#ml-li` above `#ml-now`, accent border, title "Mensajes de LinkedIn", "?" with `title` tooltip on LinkedIn's rules; per pending chat: name, headline, application chip, date, "Abrir chat" (opens url), textarea + "Guardar", "Hecho"; "Anteriores (N)" toggle shows handled chats with summary, text and export check; "Subir messages.csv" link with how to get it.
- [ ] Run the app (`bun src/main.ts` against a copy of the data) and check the card with the real notices; commit.

### Task 4: Release prep
- [ ] Version 1.13.0 in package.json + build script, README line; full tests; PR. Release signing waits for the person.
