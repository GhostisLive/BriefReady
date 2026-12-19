import { readFileSync } from "node:fs";

const sheet = readFileSync(process.argv[2] ?? new URL("./pilot.md", import.meta.url), "utf8");
const simulated = /^# (Synthetic|Five-Scenario Usability Simulation)/.test(sheet);
if (simulated) console.log("Five-Scenario Usability Simulation — synthetic inputs");
const sessions = new Map();
for (const row of sheet.split(/\r?\n/).filter(line => /^\|\s*P\d+\s*\|/.test(line))) {
  const cells = row.split("|").slice(1, -1).map(cell => cell.trim());
  const [id, , manual, app, result] = cells;
  if (cells.length !== 7 || !/^P[1-5]$/.test(id) || sessions.has(id)) throw Error("Invalid or duplicate row " + id);
  if (!result) continue;
  const validTime = value => !value || (Number.isFinite(Number(value)) && Number(value) > 0);
  if (!validTime(manual) || !validTime(app) || !/^(yes|no)$/i.test(result) || (!app && /^yes$/i.test(result)))
    throw Error("Check times and unaided success for " + id);
  sessions.set(id, { manual:Number(manual), app:Number(app), success:/^yes$/i.test(result) });
}

const runs = [...sessions.values()];
console.log(simulated ? "Scenarios scored:" : "Sessions recorded:", runs.length, "of 5");
if (runs.length < 5) process.exit(0);
const paired = runs.filter(run => run.manual && run.app);
const successes = runs.filter(run => run.success).length;
console.log("Unaided:", successes, "of 5. Target met:", successes >= 4);
console.log("Incomplete manual:", runs.filter(run => !run.manual).length, "Incomplete app:", runs.filter(run => !run.app).length);
console.log("Paired completions:", paired.length);
if (!paired.length) {
  console.log("Time reduction unavailable.");
  process.exit(0);
}
function median(key) {
  const sorted = paired.map(run => run[key]).sort((a,b) => a-b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle-1] + sorted[middle]) / 2;
}
const manual = median("manual"), app = median("app");
const reduction = 100 * (manual - app) / manual;
console.log("Paired medians in seconds. Manual:", manual, "App:", app);
console.log("Time reduction:", reduction.toFixed(2) + "%. Target met:", reduction >= 30);
