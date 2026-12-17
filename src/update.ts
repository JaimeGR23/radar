/** Updates: downloads the newest release, checks it is exactly what the publisher signed, and leaves it ready for the next time Radar is opened. */
import { createPublicKey, verify } from "node:crypto";
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import pkg from "../package.json";
import { COMPILED } from "./root";

export const VERSION: string = pkg.version;
export let update: {
  state: "idle" | "checking" | "downloading" | "ready" | "latest" | "private" | "move" | "error";
  version?: string;
  error?: string;
} = { state: "idle" };
export const newer = (a: string, b: string) => {
  const x = a.split(".").map(Number),
    y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
const mac = process.platform === "darwin";
const target = mac ? join(dirname(process.execPath), "..", "..") : process.execPath; // Radar.app or Radar.exe
const old = target + ".old";
/** The publisher's key: releases are signed on the publisher's computer (tools/sign-release.ts), so access to GitHub alone cannot ship an update. */
const PUBLISHER = createPublicKey({
  key: Buffer.from("MCowBQYDK2VwAyEAx1lwR2T8OLs77oDutFCl/GtuH3KrDViTgqnH/F8jcTM=", "base64"),
  format: "der",
  type: "spki",
});
/** What a release's signed manifest says (its version and each file's digest), or null if the publisher did not sign it. */
export function verifyManifest(text: string, key = PUBLISHER): { version: string; files: Record<string, string> } | null {
  try {
    const m = JSON.parse(text);
    if (typeof m?.payload !== "string" || typeof m?.sig !== "string") return null;
    if (!verify(null, Buffer.from(m.payload), key, Buffer.from(m.sig, "base64"))) return null;
    const p = JSON.parse(m.payload);
    return typeof p?.version === "string" && p.files && typeof p.files === "object" ? p : null;
  } catch {
    return null;
  }
}
/** `from` is only changed by the tests. */
export async function checkUpdate(from = process.env.RADAR_TEST_UPDATES || "https://api.github.com/repos/JaimeGR23/radar/releases/latest") {
  if (!COMPILED || ["checking", "downloading", "ready"].includes(update.state) || (mac && !target.endsWith(".app"))) return;
  if (target.includes("/AppTranslocation/") || target.startsWith("/Volumes/")) {
    update = { state: "move" };
    return;
  } // a Mac runs an app that was never moved from a read-only copy
  let dir = "";
  try {
    if (existsSync(old))
      try {
        rmSync(old, { recursive: true });
      } catch {}
    update = { state: "checking" };
    const r = await fetch(from, {
      headers: { accept: "application/vnd.github+json", "user-agent": "Radar" },
      signal: AbortSignal.timeout(20000),
    });
    if (r.status === 404) {
      update = { state: "private" };
      return;
    }
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const rel: any = await r.json(),
      version = String(rel.tag_name ?? "").replace(/^v/, "");
    const asset = (rel.assets ?? []).find((a: any) => a.name === (mac ? "Radar-Mac.zip" : "Radar.exe"));
    if (!newer(version, VERSION)) {
      update = { state: "latest" };
      return;
    }
    const signed = (rel.assets ?? []).find((a: any) => a.name === "release.json");
    if (!asset || !signed) throw new Error("The new version is incomplete");
    update = { state: "downloading", version };
    const s = await fetch(signed.browser_download_url, { signal: AbortSignal.timeout(30000) });
    if (!s.ok) throw new Error(`Download failed (${s.status})`);
    const manifest = verifyManifest(await s.text()),
      digest = manifest?.files[asset.name];
    if (!manifest || manifest.version !== version || !/^sha256:[0-9a-f]{64}$/.test(digest ?? ""))
      throw new Error("The new version is not signed by Radar's publisher");
    const d = await fetch(asset.browser_download_url, { signal: AbortSignal.timeout(15 * 60000) });
    if (!d.ok) throw new Error(`Download failed (${d.status})`);
    const data = Buffer.from(await d.arrayBuffer());
    if ("sha256:" + new Bun.CryptoHasher("sha256").update(data).digest("hex") !== digest) throw new Error("The download is damaged");
    dir = mkdtempSync(join(dirname(target), ".radar-update-")); // same disk, so the change is one quick rename
    let fresh = join(dir, "Radar.exe");
    if (mac) {
      writeFileSync(join(dir, "r.zip"), data);
      for (const cmd of [
        ["ditto", "-x", "-k", join(dir, "r.zip"), dir],
        ["codesign", "--verify", "--deep", "--strict", join(dir, "Radar.app")],
      ])
        if (await Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" }).exited) throw new Error("The new version could not be opened");
      fresh = join(dir, "Radar.app");
    } else writeFileSync(fresh, data);
    renameSync(target, old);
    try {
      renameSync(fresh, target);
    } catch (e) {
      renameSync(old, target);
      throw e;
    }
    update = { state: "ready", version };
  } catch (e: any) {
    update = { state: "error", error: String(e?.message ?? e).slice(0, 200) };
  } finally {
    if (dir)
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {}
  }
}
