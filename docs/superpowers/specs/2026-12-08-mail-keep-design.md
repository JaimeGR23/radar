# Optional encrypted copy of job emails, and hiding very personal data

## Why
Search inside the text of job emails and open conversations at once, without asking the mailbox every time; and keep identity numbers, bank details and access codes out of Radar's files, out of what Claude reads and off the screen.

## Decided with the person
- The copy is fully optional, off by default, only for the job emails Radar already picks. Encrypted so that a copied folder, a backup or a sync cannot be read; the key lives in the system's vault (Windows Credential Manager / macOS Keychain). Honest limit: a program running as the same user could ask the vault too.
- Seven days after an application is rejected, everything about it goes: its email copy and its LinkedIn chats (the email list itself keeps only where each email is and what it meant, as today). Emails tied to no application go after 60 days.
- Hidden everywhere (stored copy, what Claude reads from email and LinkedIn, what the screen shows, also Radar's Claude chat): DNI and NIE (letter checked), IBAN (mod 97), card numbers (Luhn, 13-19 digits), Spanish social security numbers (12 digits, mod 97), a number after "pasaporte/passport", passwords and access codes after their word, secret tokens in links (the parameter is removed, the link still works).
- Shown as a black block with a label on hover ("DNI oculto"). Phones, emails, salaries, addresses and dates are not hidden.
- Explained in the mail tab, unobtrusive but clear: what it is, why, how it works, that it is optional. README too.

## Approaches
1. Encrypted single file, key in the OS vault (chosen): one AES-256-GCM file, Bun.secrets already used for the mail password.
2. Windows DPAPI per file: Windows only, Radar also runs on Mac.
3. A password the person types each time: safer against other programs, but asks every start; rejected as too much friction.

## Design
- `src/redact.js` (plain JS, used by the server and put into the page): `redact(text) -> text` with markers `⟦DNI⟧ ⟦NIE⟧ ⟦IBAN⟧ ⟦CARD⟧ ⟦SSN⟧ ⟦PASSPORT⟧ ⟦PASSWORD⟧ ⟦CODE⟧`; links keep working without their secret parameters.
- `mailText` returns redacted text (covers what Claude reads, the conversation view and the copy); pasted LinkedIn chats and messages.csv are redacted before saving.
- `src/mailcopy.ts`: `radar/mail-copy.enc` (12-byte IV, 16-byte tag, ciphertext of `{ threads: { "<box> <thread>": { appKey, savedAt, last, msgs } } }`), key in vault service "Radar mail copy". `keepOn/keepOff`, fill in the background, `search(q) -> item ids`, `sweep()` with the 7-day / 60-day rules (also removes expired LinkedIn chats).
- Conversations: the copy answers at once and the mailbox refreshes it behind.
- UI: a quiet chip next to "Revisado hace…" in the mail title ("Copia local: no" / "Copia local cifrada") opening a dialog with the explanation and the switch; history search also looks in the copy. Markers render as `█████` with a title.
