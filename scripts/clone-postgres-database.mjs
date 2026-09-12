import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const [, , targetDatabase, backupFileArg] = process.argv;
if (!targetDatabase || !/^[a-z][a-z0-9_]*$/u.test(targetDatabase)) {
  throw new Error("Target database must use lowercase letters, numbers, and underscores");
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const source = new URL(process.env.DATABASE_URL);
const sourceDatabase = source.pathname.replace(/^\//u, "");
if (!sourceDatabase || sourceDatabase === targetDatabase) {
  throw new Error("Source and target databases must be different");
}

const backupFile = resolve(backupFileArg || `/root/backup/${sourceDatabase}-to-${targetDatabase}.dump`);
mkdirSync(dirname(backupFile), { recursive: true });
if (existsSync(backupFile)) throw new Error(`Backup already exists: ${backupFile}`);

const pgEnv = {
  ...process.env,
  PGPASSWORD: decodeURIComponent(source.password),
};
const connectionArgs = [
  "--host", source.hostname,
  "--port", source.port || "5432",
  "--username", decodeURIComponent(source.username),
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: pgEnv,
    ...options,
  });
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}`);
}

run("pg_dump", [
  ...connectionArgs,
  "--format", "custom",
  "--file", backupFile,
  sourceDatabase,
]);

run("runuser", [
  "-u", "postgres", "--",
  "createdb", "--owner", decodeURIComponent(source.username), targetDatabase,
]);

run("pg_restore", [
  ...connectionArgs,
  "--dbname", targetDatabase,
  "--no-owner",
  "--no-privileges",
  backupFile,
]);

console.log(`Database cloned: ${sourceDatabase} -> ${targetDatabase}`);
console.log(`Backup created: ${backupFile}`);
