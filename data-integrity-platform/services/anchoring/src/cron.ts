import cron from "node-cron";
import { config } from "./config";
import { performAnchorL2, performAnchorL1 } from "./services/anchor.service";

let anchoringL2 = false;
let anchoringL1 = false;

export function isAnchoringL2(): boolean {
  return anchoringL2;
}

export function isAnchoringL1(): boolean {
  return anchoringL1;
}

export async function runAnchorL2(): Promise<ReturnType<typeof performAnchorL2>> {
  if (anchoringL2) throw new Error("L2 anchoring already in progress");
  anchoringL2 = true;
  try {
    return await performAnchorL2();
  } finally {
    anchoringL2 = false;
  }
}

export async function runAnchorL1(): Promise<ReturnType<typeof performAnchorL1>> {
  if (anchoringL1) throw new Error("L1 anchoring already in progress");
  anchoringL1 = true;
  try {
    return await performAnchorL1();
  } finally {
    anchoringL1 = false;
  }
}

export function setupCronJobs(): void {
  if (config.l2.cron.enabled) {
    const schedule = config.l2.cron.schedule;
    console.log(`Cron L2 scheduled: "${schedule}" (${config.l2.cron.comment})`);
    cron.schedule(schedule, async () => {
      if (anchoringL2) {
        console.log("Skipping L2 cron — anchoring already in progress");
        return;
      }
      anchoringL2 = true;
      try {
        console.log("Cron triggered L2 anchoring...");
        const result = await performAnchorL2();
        if (result.anchored) {
          console.log(
            `L2: Anchored ${result.anchor!.entries_count} entries, root: ${result.anchor!.merkle_root}`,
          );
        } else {
          console.log("L2: No pending entries to anchor");
        }
      } catch (err) {
        console.error("Cron L2 anchoring failed:", err);
      } finally {
        anchoringL2 = false;
      }
    });
  } else {
    console.log("Cron L2 disabled — manual trigger only");
  }

  if (config.l1.cron.enabled) {
    const schedule = config.l1.cron.schedule;
    console.log(`Cron L1 scheduled: "${schedule}" (${config.l1.cron.comment})`);
    cron.schedule(schedule, async () => {
      if (anchoringL1) {
        console.log("Skipping L1 cron — anchoring already in progress");
        return;
      }
      anchoringL1 = true;
      try {
        console.log("Cron triggered L1 anchoring...");
        const result = await performAnchorL1();
        if (result.anchored) {
          console.log(
            `L1: Anchored ${result.anchor!.l2_anchors_count} L2 anchors (${result.anchor!.entries_count} entries), root: ${result.anchor!.merkle_root}`,
          );
        } else {
          console.log("L1: No L2 anchors to anchor");
        }
      } catch (err) {
        console.error("Cron L1 anchoring failed:", err);
      } finally {
        anchoringL1 = false;
      }
    });
  } else {
    console.log("Cron L1 disabled — manual trigger only");
  }
}
