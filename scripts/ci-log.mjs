// Shows the end of a failed step's output as an annotation, which GitHub shows to people who are not signed in.
import { readFileSync } from "node:fs";
const [file, title] = process.argv.slice(2);
const end = readFileSync(file, "utf8").replace(/\x1b\[[0-9;]*m/g, "").split("\n").slice(-80).join("\n");
console.log(`::error title=${title}::${end.replace(/%/g, "%25").replace(/\r/g, "").replace(/\n/g, "%0A")}`);
