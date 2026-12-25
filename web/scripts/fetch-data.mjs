// Puts the pipeline's JSON into public/data before dev and build.
// 1. Local pipeline output (../data/site) wins. 2. Otherwise download the repo's `data` branch.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const dest = path.resolve("public/data");
const local = path.resolve("../data/site");

if (existsSync(path.join(local, "meta.json"))) {
  rmSync(dest, { recursive: true, force: true });
  cpSync(local, dest, { recursive: true });
  console.log("data: copied from ../data/site");
} else {
  const repo =
    process.env.DATA_REPO ||
    (process.env.VERCEL_GIT_REPO_OWNER && `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`);
  if (!repo) {
    if (existsSync(path.join(dest, "meta.json"))) {
      console.log("data: using existing public/data");
    } else {
      console.error("data: nothing found. Run the pipeline, or set DATA_REPO=owner/name.");
      process.exit(1);
    }
  } else {
    const headers = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
    const res = await fetch(`https://api.github.com/repos/${repo}/tarball/data`, { headers });
    if (!res.ok) {
      console.error(`data: download failed (${res.status}) for ${repo}@data`);
      process.exit(1);
    }
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dest, { recursive: true });
    const tgz = path.resolve("data.tgz");
    writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
    execFileSync("tar", ["-xzf", tgz, "-C", dest, "--strip-components=1"]);
    rmSync(tgz);
    console.log(`data: downloaded from ${repo}@data`);
  }
}
