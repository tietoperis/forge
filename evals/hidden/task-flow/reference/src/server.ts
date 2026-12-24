import { createServer } from "node:http";
import { createHandler, openDb } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);
const db = openDb(process.env.DATABASE_PATH ?? "taskflow.db");
createServer(createHandler(db)).listen(port, () => console.log(`TaskFlow listening on ${port}`));
