// Not a game check: guard that the arcade loads every campaign script the trainer loads (bosses read its quiz bank).
const fs = require("fs"), path = require("path");
const want = [...fs.readFileSync(path.join(__dirname, "../../index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => "../" + m[1]);
const have = [...fs.readFileSync(path.join(__dirname, "../index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const missing = want.filter(s => !have.includes(s));
if (missing.length) { console.log("gamify/index.html is missing campaign scripts:", missing.join(", ")); process.exitCode = 1; }
module.exports = () => ({});
