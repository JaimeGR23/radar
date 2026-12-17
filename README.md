<div align="center">

<img src="assets/logo.svg" width="96" alt="">

# Radar

**Your whole job search in one window.**<br>
Tell Claude what job you want. Radar finds the postings that fit you, writes your CV for each one, reads the answers and gets you ready for the interviews.

[![Windows](https://img.shields.io/badge/Download-Windows-0969da?style=for-the-badge)](../../releases/latest)
[![Mac](https://img.shields.io/badge/Download-Mac-1f2328?style=for-the-badge)](../../releases/latest)

[Install](#install) · [How it works](#how-it-works) · [Your data](#your-data)

<img src="assets/readme/postings.webp" width="900" alt="Job postings sorted by how well they fit you, with the reasons for each one">

</div>

## What it does

| | |
|---|---|
| **Searches for you** | On LinkedIn, on EURES (the European public job service, every trade) and on software and games sites, and for remote work on Remote OK, Remotive, We Work Remotely and Working Nomads, keeping only the jobs you can take from where you live (in Spain, also companies that hire remotely on a Spanish contract). It can also search while it is closed and tell you. |
| **Watches the companies you like** | Paste a company's careers page and Radar finds the job board behind it (Greenhouse, Lever, Ashby, Workable, Teamtailor, Recruitee, Personio, Breezy, SmartRecruiters or Workday) and looks at its openings on every search. |
| **Shows who you know** | Upload LinkedIn's export of your contacts: postings at a company where someone you know works say so, with a message to ask them for a referral that you send yourself. |
| **Keeps your LinkedIn messages** | When someone writes to you on LinkedIn, the email LinkedIn sends shows in Radar, highlighted and tied to the application it is about. You open the chat, select the messages you want to keep and paste them: Radar keeps only the messages and shows them as a chat, also in the application. It says whose turn it is ("Your turn to reply", "Waiting for Ana", "Closed") and, when it is yours, Claude suggests an answer with your free times, says which times it left out and why, and rewrites it when you tell it something ("not this Wednesday"); you copy it and send it yourself. When the chat settles a date for an interview, Radar offers to put it in your calendar. A conversation Radar has not seen in your email can be added by hand. Radar never opens LinkedIn itself; once a month, LinkedIn's own export (messages.csv) checks nothing is missing. |
| **Says which ones are worth it** | Claude reads each posting, scores it and explains why it fits you and what you are missing. |
| **Spends your plan carefully** | The same job seen again (another site, an agency, a repost) keeps its verdict without being read again; a cheap first look sets aside only what is surely not for you, and the rest gets the close reading. Titles the word filter left out get a quick second look, so nothing good slips through. Insights shows what the search costs and which searches bring nothing, and pauses those with one click. On LinkedIn it reads the next page only when the first one was full of new postings that fit. |
| **Learns from you** | Every dropped posting shows its reason. Rescue one and Claude tells you what seems to have changed in what you want, and changes your criteria only if you accept. It also learns from your results: which applications got interviews, which got rejections and which got silence, and what that says about where to look. |
| **Writes the CV and the letter** | For each posting, using only what is in your profile. Edit them in Radar and save them as PDF. |
| **Tells you what it pays** | The pay in the posting or, if there is none, an estimate with its sources. |
| **Reads the answers** | Connect your mailbox if you want. Interviews, rejections and confirmations update your applications on their own, and only what needs you stands out. |
| **Keeps your data out of sight** | ID, bank and card numbers, passwords and codes are hidden before anything is kept, shown or read by Claude. An optional encrypted copy of your job emails lets you search inside them, and what belongs to a rejected application is deleted a week later. |
| **Helps you reply** | Claude asks you what only you can decide, writes the email and leaves it in your drafts. You send it. |
| **Does it when you ask** | Tell the Claude chat what you need in your own words: it writes a follow-up and leaves it in your mail drafts, inside the conversation with the company; changes your hours, days off and fixed meetings; moves an application, adds a date or a note; checks your email. It shows each change first and does it when you press Apply. It never sends anything. |
| **Gets you ready** | For each interview Claude researches the company, the process and who interviews you, and writes a sheet: what they may ask and how to answer, the CV terms to know, what to ask them. The CV and letter you sent are one click away, next to a private chat that teaches you concepts step by step. Practise the interview with Claude, which corrects every answer, and keep a study list. |
| **Follows up for you** | The applications that went quiet, together: Claude writes a short email for each one and you leave them in your drafts. |
| **Finds anything** | Ctrl+K (⌘K on a Mac) searches applications, events, emails, LinkedIn chats, notes, postings and preparations at once. |
| **Reminds you** | The day before and an hour before each interview, even when Radar is closed. |

**Make it yours.** Seven colour themes or your own colour, light, dark or pitch-black night mode, fourteen styles: Classic and Glass, plus Typewriter, Retro pixel, Print shop, Monochrome, Dot matrix, Candy, Warm paper, Neon, LED screen, Terminal, Starry night and Gothic, with their own type, shapes and texture, each in the colour you choose; the font if you prefer another, text size, corners and motion, all from the palette button. Pip, a little cube with a screen for a face, lives in Claude's panel on top of the message box: it wanders, watches the pointer, thinks while Claude thinks and cheers when it is done. Drag it, throw it (it bounces off the walls) or tap it for a reaction; shake it and it gets dizzy. Dress it with a hat (grad cap, beanie, crown, Santa…) and an extra (glasses, tie, scarf…), change its colour, size or name, or hide it.

You talk to it normally: "I'd rather work from home now", "show me part-time jobs first". The app is in English and Spanish.

<table>
<tr>
<td width="50%"><img src="assets/readme/email.webp" alt="Email tab: what matters on top and the rest in the history"><br><sub>The emails that matter, in a few lines</sub></td>
<td width="50%"><img src="assets/readme/answer.webp" alt="Questions to confirm before an answer is written"><br><sub>You confirm, Claude writes, you send</sub></td>
</tr>
<tr>
<td><img src="assets/readme/cv.webp" alt="A CV written for one posting"><br><sub>One CV for each posting</sub></td>
<td><img src="assets/readme/insights.webp" alt="Charts of applications sent, answers and interviews"><br><sub>What is working and what is not</sub></td>
</tr>
<tr>
<td colspan="2"><img src="assets/readme/applications.webp" alt="Board of applications in dark mode"><br><sub>Two looks, Classic and Glass, in light and dark</sub></td>
</tr>
</table>

<sub>The people, companies and postings in the pictures are invented.</sub>

## Install

Download it from [Releases](../../releases/latest).

**Windows:** open `Radar.exe`. If Windows says it does not know it, press **More info → Run anyway**.

**Mac:** open `Radar-Mac.zip` and drag **Radar** to Applications. The first time, the Mac blocks it: go to **System Settings → Privacy & Security**, scroll down and press **Open Anyway**.

You see these warnings because the app is not signed (signing costs money). After that, Radar updates itself. The version you have is at the top of the window; press it to look for a newer one.

## First steps

1. **Connect Claude.** Press **Sign in**. Radar installs Claude Code, Anthropic's official program, and opens its page so that you can sign in with your account. Radar never sees your password.
2. **Say who you are.** Answer some questions (about 10 minutes), give it your CV, or bring your data from ai-job-search.
3. **Press "Search new postings".**

> [!NOTE]
> Claude needs a paid plan (Pro or higher) or a pay-per-use account, and what you use counts on your account. Without Claude, Radar still searches, but it does not sort the postings for you.

## How it works

```mermaid
flowchart LR
  P[Your profile] --> R((Radar))
  W[Job sites] -->|new postings| R
  M[Your mailbox, optional] -->|answers| R
  R <-->|reads, scores, writes| C[Claude, your account]
  R --> O[Scored postings]
  R --> D[CV, letter, replies]
  R --> E[Applications and interviews]
```

Radar is a small program that runs on your computer, in its own window. It keeps everything in ordinary files; the applications open in Excel.

## Your data

Radar keeps your data only on your computer, in the `Radar` folder of your user. It has no accounts and no servers. The CVs and letters you save as PDF go to `documents/applications/<company>_<role>/` inside it, one folder per application. The text of the postings Radar reads is kept for 45 days in `radar/cache`, so it is not downloaded again.

To start again or remove everything, delete that folder, and also:

- **Saved passwords**: disconnect your mailbox and turn off email alerts inside Radar first, or remove the `Radar mailbox`, `Radar email` and `Radar mail copy` entries from Windows Credential Manager or the macOS Keychain.
- **Scheduled tasks**: turn off alerts and remove upcoming interviews inside Radar first, so Windows Task Scheduler or macOS launchd stops starting it.
- **The window's own data** (chat history and display preferences): `%LOCALAPPDATA%\Radar\window` on Windows, `~/.radar-window` on a Mac that opens Radar in Chrome or Edge.
- **Reply drafts** Radar left in your mailbox.

When you use Claude, your profile, your applications and the text of the postings are sent to Anthropic under your account. Your LinkedIn contacts are not: they stay in `radar/contacts.json`, without their email addresses. The LinkedIn conversations you paste stay in `radar/linkedin.json`; Claude reads one only when you paste it, to sum it up. Job sites only receive the job and the place you search for. Radar reads their public job pages, without your account and slowly, for you alone. LinkedIn's terms do not allow automated tools and EURES's limit reusing its postings, so the search settings let you turn any site off.

When Claude works for you in Radar, it can open and save files only inside Radar's data folder, never elsewhere on your computer. When it prepares an application or fills a form, Radar checks every command it wants to run before it runs (a Claude Code hook, `src/command-guard.ts`): only LaTeX on your documents, copies between them and Radar's own browser session, which may upload only the prepared PDFs. If Claude read a posting or a page in a chat, changes to your profile, your search or the chat's rules wait for your click. The one-off questions Radar asks it (judging postings, reading email, writing a draft) leave no copy on your computer; the chats you have with it are kept by Claude Code, so that they can go on.

**Email is optional.** If you connect a mailbox, Claude reads the emails that look like they are about jobs. Do not connect one that holds anything confidential: a mailbox used only for your job search is best. Radar never deletes email and never writes to anyone for you. It does not keep the text of your emails on your computer unless you turn on the encrypted copy (below). If you ask for help with a reply, it leaves a draft in your mailbox. The only email it sends is the optional alert about new postings, from your address to itself.

**Very personal data is hidden everywhere.** Before Radar keeps, shows or lets Claude read an email or a LinkedIn chat, it covers Spanish ID numbers (DNI and NIE, only when the letter is right), IBANs, card numbers and social security numbers (only when their check digits pass), passport numbers, passwords and access codes, and removes the secret part of links (login tokens). They show as a black block that says what it hides, also in the Claude chat. Phones, email addresses, salaries, addresses and the passcode of an interview call are left as they are. The original stays untouched in your mailbox.

**Encrypted copy of your job emails (optional, off by default).** In the Email tab, the "Local copy" button explains it and turns it on. Radar then keeps the text of the job emails it already finds (never the rest of your mailbox) so you can search words inside them and conversations open at once. The copy is a single file, `radar/mail-copy.enc`, encrypted with AES-256-GCM; its key lives in Windows Credential Manager or the macOS Keychain (`Radar mail copy`), not next to the file, so a copied folder, a backup or a synced file cannot be read. A program already running as you could still ask for the key. Seven days after an application is marked rejected, its emails and its LinkedIn chats are deleted; job emails not linked to any application (a recruiter writing about a new opening, say) go after 60 days. The rest of your mailbox is never kept. Turning the copy off deletes the file and the key.

When an application is marked as rejected, its documents are deleted a week later.

## Development

With [Bun](https://bun.sh):

```sh
bun install
bun start          # run without building
bun test src       # tests
bun run build      # dist/Radar.exe
bash mac/build.sh  # on a Mac
```

Where things are:

- `src/main.ts` opens the window (`app.ts`) or runs one job site's search (`portals.ts`); each site is a command line under `portals/`.
- `src/server.ts` is the local API the window talks to: one line per address in `ROUTES`.
- `src/web/` is the window: `web/page.ts` puts the numbered scripts, in order, and `style.css` into `page.html`.
- The bottom modules import nothing above them: `store` (the data folder's files), `claude` (questions to Claude Code), `seen` (the stored postings and the search settings) and `settings`. `src/modules.test.ts` loads every module first, on its own, so a circle of imports that breaks loading fails there.
- A new job site: its folder under `portals/`, a line in `PORTAL_CLIS` (`portals.ts`) and in `SCRAPE_PORTALS` (`seen.ts`), its searches in `scrapeTasks` (`jobs.ts`) and its name in the window (`PORTAL_NAMES`, `web/04-postings.js`).
- Errors nobody expected go to `radar/errors.log` in the data folder; Radar keeps running.

Releases are signed: Radar installs an update only if its `release.json` carries the publisher's signature. Download the files the `build` workflow made, then `bun tools/sign-release.ts <version> Radar.exe Radar-Mac.zip` and upload `dist/release.json` with them. The key stays outside the repo (`~/.radar-release/release-key.pem`); its public half is in `src/update.ts`.

To use an [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) folder directly, with its templates: `Radar.exe --dir "C:\path\to\ai-job-search"`.

## Credits

The LinkedIn and freehire searchers come from [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) (MIT) and the PDF viewer is [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0). The remote boards were picked from [awesome-remote-job](https://github.com/lukasz-madon/awesome-remote-job) and the Spanish-contract companies come from [remote-es/remotes](https://github.com/remote-es/remotes); each remote posting links to the board it came from. For personal use only: respect the terms of each site. Radar is an independent project, not related to Anthropic.

### Games Jobs Index

Game studio listings from [Games Jobs Index](https://gamesjobsindex.com/). Radar reads the board's data file with its owner's permission (December 2026), on these terms, which apply to every copy and fork of Radar:

- **Personal job search only.** The list is read on your computer to find roles for your own search. Every posting links straight to the studio's own application page.
- **No republishing.** Do not publish, share or sell the list or any part of the compiled index.
- **No training.** Do not use it to train or build any model or product.
- **No rebuilding the index.** Do not use it to recreate Games Jobs Index or another compiled board.
- **Credit with a link**, as above, wherever the listings are shown.

Radar asks for the file at most once a day (after 08:00 UK time, when the board updates), names itself in its User-Agent and downloads the file only when it has changed. The file is the board's own, not a public API: its fields can change and it can be unavailable. If you fork Radar, keep these terms and this credit, and ask the owner before changing how often it is read.

Made by [JaimeGR23](https://github.com/JaimeGR23).
