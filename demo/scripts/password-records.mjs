// Writes the salts and hashes of lyren/credentials.lyr from the passwords of lyren/registry.lyr.
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const registry = readFileSync(new URL("../lyren/registry.lyr", import.meta.url), "utf8");
const file = new URL("../lyren/credentials.lyr", import.meta.url);
let records = readFileSync(file, "utf8");

const replace = (name, value) => {
  const line = new RegExp(`^(let ${name}\\s*: str := )"[^"]*"$`, "m");
  if (!line.test(records)) throw new Error(`no line for ${name}`);
  records = records.replace(line, `$1"${value}"`);
};

for (const user of ["hanako", "taro", "decoy"]) {
  const shown = new RegExp(`${user}_password : str := "([^"]*)"`).exec(registry)?.[1];
  // Nobody is to know a password that matches the decoy.
  const password = user === "decoy" ? randomBytes(32).toString("base64url") : shown;
  if (password === undefined) throw new Error(`no password of ${user}`);
  const salt = randomBytes(16);
  replace(`${user}_salt`, salt.toString("base64url"));
  replace(`${user}_hash`, scryptSync(password, salt, 32, { N: 16384, r: 8, p: 5 }).toString("base64url"));
}
writeFileSync(file, records);
