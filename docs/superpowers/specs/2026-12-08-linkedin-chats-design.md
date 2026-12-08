# LinkedIn messages in Radar

## Why
A recruiter writes on LinkedIn, LinkedIn sends an email, and Radar ignores it ("Richard just messaged you" has no job words). The person wants every recruiter message on record in Radar, next to the application it belongs to, and to see clearly that one is waiting to be read.

## Goals
- Spot LinkedIn's "new message" emails while checking mail, on this computer, without Claude: who wrote (name, headline), when, their profile and a clean link to the conversation.
- Guess the application: the tracker company found in the sender's headline, or the sender's name written in an application's row.
- Show them prominently at the top of the mail view until handled; count them in the mail tab.
- The person opens the chat on LinkedIn, copies it and pastes it into Radar. Radar keeps the text and, if Claude is connected, Claude writes a short summary and confirms the application.
- A "?" next to the section explains on hover why Radar does not open LinkedIn itself (its rules forbid automated access; the account could be restricted).
- Upload LinkedIn's own export (messages.csv) later to check the pasted chats against the real record, and fill the ones never pasted.

## Non-goals / anti-goals
- Never open, read or automate linkedin.com. No cookies, no scraping.
- No tracking tokens kept: the email's links carry a login token (otpToken); only `https://www.linkedin.com/messaging/thread/<id>/` and `https://www.linkedin.com/in/<slug>` are stored.
- Connection invitations, profile views, job alerts are not messages.

## Approaches
1. Email notice + paste by hand (chosen): zero risk, needs one copy-paste.
2. Claude drives the person's Chrome to read the chat: low detection risk but against LinkedIn's rules; not inside a public app.
3. Scraping with the session or LinkedIn's internal API: real risk of restriction. Rejected.

## Design
- `src/chats.ts`: `linkedinNotice(from, subject, text)` parses a notice; `chatApp(chat, rows)` guesses the application; `parseMessagesCsv(rows)` reads the export; storage in `DATA_DIR/linkedin.json` (pasted text is the person's own and stays on this computer).
- `mail.ts newMail`: LinkedIn message notices are picked too; `look()` takes them out before Claude and stores them as chats, grouped by conversation id (several notices = one chat, newest date, count).
- API: `/api/linkedin/paste {id, text}`, `/api/linkedin/mark {id, done}`, `/api/linkedin/import {csv}`; chats travel in `mailState()`.
- UI (mail view): a highlighted "Mensajes de LinkedIn" card above "Lo importante": name, headline, application, date, "Abrir chat", paste box, "Hecho"; the "?" tooltip; handled chats under "Anteriores" with their summary/text and the export check; upload of messages.csv in the same card.
- Export check: match by conversation id, else by the sender's profile slug; mark each chat "matches" or "N messages you did not paste", and keep the export messages for chats never pasted.

## Left to the builder
Exact wording, styling within the existing look, Claude prompt details.
