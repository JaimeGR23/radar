/** Copies of the person's data into a folder they choose (best one synced to the cloud: OneDrive, iCloud Drive),
 *  once a day while Radar runs. Each copy is a dated folder; the newest ones are kept. Nothing leaves the computer
 *  unless that folder is synced by a cloud service the person already uses. */
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { ROOT } from "./root";
import { DATA_DIR, HttpError, SETTINGS, readJson, writeJson } from "./store";

export type BackupState = { on: boolean; dir: string; last?: string; error?: string; files?: number };
const KEEP = 10,
  DAY = 864e5,
  NAME = /^\d{4}-\d{2}-\d{2}_\d{4}$/;

/** What is worth keeping: the person's own data. Not the caches (they come back by themselves), not the old
 *  in-folder backups, not the per-run session key, not the encrypted mail copy (its key stays in this computer's vault). */
const PARTS = [
  "job_search_tracker.csv",
  "CLAUDE.md",
  "job_scraper/seen_jobs.json",
  "radar",
  "documents",
  "company_research",
  ".claude/skills/job-application-assistant/01-candidate-profile.md",
];
const SKIP = new Set(["cache", "backups", "session.token", "mail-copy.enc"].map(x => join(DATA_DIR, x)));

/** A folder synced to the cloud if this computer has one, else Documents. */
export function suggestedDir(home = homedir(), env = process.env): string {
  const icloud = join(home, "Library", "Mobile Documents", "com~apple~CloudDocs");
  const base = env.OneDrive && existsSync(env.OneDrive) ? env.OneDrive : existsSync(icloud) ? icloud : join(home, "Documents");
  return join(base, "Radar - copias");
}
export const backupState = (): BackupState & { suggested: string } => ({
  on: false,
  dir: "",
  ...readJson<any>(SETTINGS, {}).backup,
  suggested: suggestedDir(),
});
const keep = (b: BackupState) => writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), backup: b });

const inside = (parent: string, child: string) => {
  const r = relative(resolve(parent), resolve(child));
  return r === "" || (!r.startsWith("..") && !r.includes(":") && !r.startsWith(sep));
};

/** Turns the daily copy on or off, in a folder outside the data folder. */
export function setBackup(b: { on?: boolean; dir?: string }): BackupState {
  const cur = backupState(),
    dir = String(b.dir ?? cur.dir ?? "").trim() || cur.suggested;
  if (!isAbsolute(dir)) throw new HttpError(400, "Write the whole folder path, for example " + cur.suggested);
  if (inside(ROOT, dir)) throw new HttpError(400, "The copies must go to a folder outside Radar's data folder.");
  const next: BackupState = { on: !!b.on, dir: resolve(dir), last: cur.last, files: cur.files };
  keep(next);
  return next;
}

const stamp = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
const README = `Radar - copia de seguridad / backup

ES: Para recuperar tus datos, cierra Radar y copia todo lo de esta carpeta (menos este archivo) dentro de tu carpeta de datos de Radar
(normalmente "Radar" en tu carpeta de usuario; en el perfil, "Ver la carpeta con mis datos" la abre). Reemplaza los archivos que ya existan.
Las contraseñas de aplicación de correo no van en la copia: vuelve a ponerlas en Radar.

EN: To bring your data back, close Radar and copy everything in this folder (except this file) into Radar's data folder
(usually "Radar" in your user folder; in the profile, "Show the folder with my data" opens it). Replace the files that exist.
Mail app passwords are not in the copy: give them to Radar again.
`;

/** One copy now. Returns how many files went in. Old copies beyond the newest ten are removed. */
export function makeBackup(now = new Date()): BackupState {
  const cur = backupState();
  if (!cur.dir) throw new HttpError(400, "Choose a folder for the copies first.");
  if (inside(ROOT, cur.dir)) throw new HttpError(400, "The copies must go to a folder outside Radar's data folder.");
  const dest = join(cur.dir, stamp(now)),
    tmp = dest + ".partial";
  let files = 0;
  try {
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    for (const part of PARTS) {
      const src = join(ROOT, part);
      if (!existsSync(src)) continue;
      cpSync(src, join(tmp, part), {
        recursive: true,
        filter: s => {
          if (SKIP.has(s)) return false;
          if (statSync(s).isFile()) files++;
          return true;
        },
      });
    }
    writeFileSync(join(tmp, "LEEME - README.txt"), README);
    rmSync(dest, { recursive: true, force: true });
    renameSync(tmp, dest); // a copy that broke half way never looks complete
    const copies = readdirSync(cur.dir)
      .filter(n => NAME.test(n))
      .sort();
    for (const old of copies.slice(0, Math.max(0, copies.length - KEEP))) rmSync(join(cur.dir, old), { recursive: true, force: true });
    const next: BackupState = { on: cur.on, dir: cur.dir, last: now.toISOString(), files };
    keep(next);
    return next;
  } catch (e: any) {
    rmSync(tmp, { recursive: true, force: true });
    if (e instanceof HttpError) throw e;
    const next: BackupState = { on: cur.on, dir: cur.dir, last: cur.last, files: cur.files, error: String(e?.message ?? e).slice(0, 300) };
    keep(next);
    throw new HttpError(500, "The copy could not be made: " + next.error);
  }
}

/** Called every hour: a copy if it is on and the last one is a day old. */
export function backupIfDue(now = new Date()): boolean {
  const b = backupState();
  if (!b.on || !b.dir) return false;
  if (b.last && now.getTime() - Date.parse(b.last) < DAY) return false;
  try {
    makeBackup(now);
    return true;
  } catch {
    return false;
  }
}
