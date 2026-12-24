// Child process for the interrupted-write test: rewrites the target forever, alternating
// between two 1 MB contents, until the parent kills it.
import { writeFileAtomic } from "../../src/atomic.ts";

const target = process.argv[2];
if (target === undefined) throw new Error("usage: atomic-writer.ts <target>");
const contents = [Buffer.alloc(1 << 20, "a"), Buffer.alloc(1 << 20, "b")] as const;

for (let i = 0; ; i++) {
  await writeFileAtomic(target, contents[i % 2]!);
  if (i === 0) process.stdout.write("ready\n");
}
