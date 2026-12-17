import "./env.js";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PGDATA = path.join(ROOT, "data", "pgdata");
const PGLOG = path.join(ROOT, "data", "postgres.log");
const PG_BIN = "/usr/lib/postgresql/16/bin";
const PG_PORT = String(process.env.PGPORT || "5432");

// Ensure local PostgreSQL cluster is running if present
if (fs.existsSync(PGDATA) && fs.existsSync(path.join(PG_BIN, "pg_isready"))) {
  try {
    execFileSync(path.join(PG_BIN, "pg_isready"), ["-h", "127.0.0.1", "-p", PG_PORT], {
      stdio: "ignore",
    });
  } catch {
    console.log("[dev] Starting local PostgreSQL 16 cluster...");
    execFileSync(path.join(PG_BIN, "pg_ctl"), ["-D", PGDATA, "-l", PGLOG, "start"], {
      stdio: "inherit",
    });
  }
}

const procs = [];

function start(name, cmd, args) {
  const child = spawn(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env },
  });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  procs.push(child);
}

start("api", process.execPath, ["server/index.js"]);
start("web", "npx", ["vite", "--host"]);

function shutdown() {
  for (const p of procs) {
    try {
      p.kill("SIGTERM");
    } catch {}
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
