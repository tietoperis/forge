import type { StateStore } from "@forge/state";
import type { RunRecorder } from "./types.ts";

/** Transcripts to .forge/log/runs/, run events to the event log, through the state package. */
export function storeRecorder(store: StateStore): RunRecorder {
  return {
    transcript: (runId, record) => store.appendRunRecord(runId, record),
    event: async (type, payload) => {
      await store.commit({ type, payload });
    },
  };
}
