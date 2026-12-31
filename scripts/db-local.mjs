// Sobe um PostgreSQL só deste projeto em .local/pg (porta 5433), sem mexer em
// nenhuma outra instância da máquina. Uso: node scripts/db-local.mjs [start|stop]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const data = path.join(root, ".local", "pg");
const log = path.join(root, ".local", "pg.log");
const port = "5433";
const db = "videogamelist";

function run(cmd, args, { quiet = false, allowFail = false } = {}) {
  const r = spawnSync(cmd, args, { stdio: quiet ? "ignore" : "inherit" });
  if (r.error?.code === "ENOENT") {
    console.error(`"${cmd}" não encontrado. Instale o PostgreSQL e coloque a pasta bin no PATH, ou use o Neon.`);
    process.exit(1);
  }
  if (r.status !== 0 && !allowFail) process.exit(r.status ?? 1);
  return r.status === 0;
}

if (process.argv[2] === "stop") {
  run("pg_ctl", ["-D", data, "stop", "-m", "fast"]);
  process.exit(0);
}

if (!existsSync(path.join(data, "PG_VERSION"))) {
  mkdirSync(path.dirname(data), { recursive: true });
  // "trust" é aceitável aqui: o servidor só escuta em localhost e guarda dados de desenvolvimento.
  run("initdb", ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C"], { quiet: true });
}
if (!run("pg_ctl", ["-D", data, "status"], { quiet: true, allowFail: true })) {
  run("pg_ctl", ["-D", data, "-l", log, "-o", `-p ${port} -c listen_addresses=localhost`, "-w", "start"], { quiet: true });
}
const conn = ["-h", "localhost", "-p", port, "-U", "postgres"];
if (!run("psql", [...conn, "-d", db, "-c", "select 1"], { quiet: true, allowFail: true })) {
  run("createdb", [...conn, db]);
}
console.log(`PostgreSQL pronto: postgres://postgres@localhost:${port}/${db}`);
