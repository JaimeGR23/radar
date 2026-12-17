/** Signs a release: the version and the SHA-256 of each file, with the key kept outside the repo. Radar only installs an update this key signed.
 *  usage: bun tools/sign-release.ts <version> <file>... -> writes dist/release.json (upload it with the files). Key: RADAR_RELEASE_KEY or ~/.radar-release/release-key.pem */
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { verifyManifest } from "../src/update";

const [version, ...files] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version ?? "") || !files.length) {
  console.error("usage: bun tools/sign-release.ts <version> <file>...");
  process.exit(1);
}
const key = createPrivateKey(readFileSync(process.env.RADAR_RELEASE_KEY || join(homedir(), ".radar-release", "release-key.pem")));
const payload = JSON.stringify({
  version,
  files: Object.fromEntries(
    files.map(f => [basename(f), "sha256:" + new Bun.CryptoHasher("sha256").update(readFileSync(f)).digest("hex")]),
  ),
});
const manifest = JSON.stringify({ payload, sig: sign(null, Buffer.from(payload), key).toString("base64") });
if (!verifyManifest(manifest)) {
  console.error("This key is not the one built into Radar (src/update.ts).");
  process.exit(1);
}
writeFileSync("dist/release.json", manifest);
console.log("dist/release.json", payload);
