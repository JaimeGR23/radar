/** An optional copy of the job emails on this computer, to search their words and open them at once. Off unless the
 *  person turns it on. Encrypted (AES-256-GCM) with a key kept in the system's vault (Windows Credential Manager,
 *  macOS Keychain): a copied folder, a backup or a synced file cannot be read. Its texts are already without
 *  personal numbers, passwords or codes (redact.js). A week after an application is rejected its emails go; emails
 *  of no application go after 60 days. Turning it off deletes the file and the key. */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { replaceFile } from "./store";

export type CopyMsg = { at: string; from: string; mine: boolean; subject: string; text: string; [k: string]: unknown };
export type Thread = { appKey: string | null; savedAt: string; last: string; msgs: CopyMsg[] };
export type Copy = { threads: Record<string, Thread> }; // by "<mailbox> <thread>"

const MAGIC = Buffer.from("RMC1");
export function seal(key: Buffer, text: string): Buffer {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv),
    body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function unseal(key: Buffer, box: Buffer): string {
  if (!box.subarray(0, 4).equals(MAGIC)) throw new Error("Not a Radar email copy");
  const d = createDecipheriv("aes-256-gcm", key, box.subarray(4, 16));
  d.setAuthTag(box.subarray(16, 32));
  return Buffer.concat([d.update(box.subarray(32)), d.final()]).toString("utf8");
}

const DAY = 864e5;
/** Rejected a week ago or more (or before the copy existed: "old"). A status set by mistake has a week to be undone. */
export function expiredApp(
  appKey: string | null,
  rows: { key: string; status: string }[],
  since: Record<string, string>,
  now = Date.now(),
): boolean {
  if (!appKey) return false;
  const row = rows.find(r => r.key === appKey),
    at = since[appKey];
  return row?.status === "rejected" && !!at && (at === "old" || now - Date.parse(at) >= 7 * DAY);
}
export function expiredThreads(
  copy: Copy,
  rows: { key: string; status: string }[],
  since: Record<string, string>,
  now = Date.now(),
): string[] {
  return Object.entries(copy.threads)
    .filter(([, t]) =>
      t.appKey && rows.some(r => r.key === t.appKey)
        ? expiredApp(t.appKey, rows, since, now)
        : now - Date.parse(t.last || t.savedAt) > 60 * DAY,
    )
    .map(([k]) => k);
}
/** The application of each copied conversation, as the email list says now (an email can be linked to one later). */
export function linkThreads(copy: Copy, items: { box: string; thread: string; appKey: string | null }[]): boolean {
  let changed = false;
  for (const x of items) {
    const t = copy.threads[`${x.box} ${x.thread}`];
    if (t && x.appKey && t.appKey !== x.appKey) {
      t.appKey = x.appKey;
      changed = true;
    }
  }
  return changed;
}
const fold = (s: string) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
export function searchCopy(copy: Copy, q: string): string[] {
  const w = fold(q).trim();
  if (!w) return [];
  return Object.entries(copy.threads)
    .filter(([, t]) => t.msgs.some(m => fold(`${m.from}\n${m.subject}\n${m.text}`).includes(w)))
    .map(([k]) => k);
}

/* ---- on disk ---- */
const VAULT = { service: "Radar mail copy", name: "key" };
let file = "",
  mem: Copy | null = null,
  key: Buffer | null = null,
  timer: ReturnType<typeof setTimeout> | null = null;
export const copyFile = (dataDir: string) => (file = join(dataDir, "mail-copy.enc"));
async function vaultKey(make: boolean): Promise<Buffer | null> {
  const k = await Bun.secrets.get(VAULT); // a vault that fails is not an empty one: a new key would lose the copy
  if (k) return Buffer.from(k, "base64");
  if (!make) return null;
  const fresh = randomBytes(32);
  await Bun.secrets.set({ ...VAULT, value: fresh.toString("base64") });
  return fresh;
}
/** The copy, opened once per run. A key that is gone or does not fit (another computer, a cleaned vault): it starts again. */
export async function openCopy(): Promise<Copy> {
  if (mem) return mem;
  key = await vaultKey(true);
  try {
    mem = existsSync(file) ? JSON.parse(unseal(key!, readFileSync(file))) : { threads: {} };
  } catch {
    mem = { threads: {} };
  }
  return mem!;
}
export const copyOpen = () => mem;
function writeNow() {
  if (!mem || !key || !file) return;
  const tmp = file + ".tmp";
  writeFileSync(tmp, seal(key, JSON.stringify(mem)));
  replaceFile(tmp, file); // tried again while an antivirus holds it
}
export function saveCopy(soon = true) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (soon) timer = setTimeout(writeNow, 1500);
  else writeNow();
}
export async function dropCopy() {
  if (timer) clearTimeout(timer);
  timer = null;
  mem = null;
  key = null;
  rmSync(file, { force: true });
  rmSync(file + ".tmp", { force: true });
  await Bun.secrets.delete(VAULT).catch(() => {});
}
