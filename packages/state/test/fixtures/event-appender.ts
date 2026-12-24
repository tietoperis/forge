// Child process for the interrupted-append test: appends large events forever until killed.
import { EventLog } from "../../src/event-log.ts";

const path = process.argv[2];
if (path === undefined) throw new Error("usage: event-appender.ts <events.jsonl>");
const log = await EventLog.open(path);
const padding = "x".repeat(64 * 1024);

for (let i = 0; ; i++) {
  await log.append({ type: "test.appended", payload: { i, padding } });
  if (i === 0) process.stdout.write("ready\n");
}
