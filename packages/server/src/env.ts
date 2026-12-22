import type { Store } from "./store.js";

export interface Env {
  STORE: DurableObjectNamespace<Store>;
  SCREENSHOTS: R2Bucket;
  /** Logs in the first machine. Each code works once; set a new one if you lose every machine. */
  THISONE_SETUP_CODE?: string;
}
