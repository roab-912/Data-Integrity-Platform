import cron from "node-cron";
import { config } from "./config";
import { logger } from "./utils/logger";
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
    logger.info({ schedule, comment: config.l2.cron.comment }, "Cron L2 scheduled");
    cron.schedule(schedule, async () => {
      if (anchoringL2) {
        logger.debug("Skipping L2 cron — anchoring already in progress");
        return;
      }
      anchoringL2 = true;
      try {
        logger.info("Cron triggered L2 anchoring");
        const result = await performAnchorL2();
        if (result.anchored) {
          logger.info(
            { entries_count: result.anchor!.entries_count, merkle_root: result.anchor!.merkle_root },
            "L2 anchoring complete",
          );
        } else {
          logger.info("L2: no pending entries to anchor");
        }
      } catch (err) {
        logger.error({ err }, "Cron L2 anchoring failed");
      } finally {
        anchoringL2 = false;
      }
    });
  } else {
    logger.info("Cron L2 disabled — manual trigger only");
  }

  if (config.l1.cron.enabled) {
    const schedule = config.l1.cron.schedule;
    logger.info({ schedule, comment: config.l1.cron.comment }, "Cron L1 scheduled");
    cron.schedule(schedule, async () => {
      if (anchoringL1) {
        logger.debug("Skipping L1 cron — anchoring already in progress");
        return;
      }
      anchoringL1 = true;
      try {
        logger.info("Cron triggered L1 anchoring");
        const result = await performAnchorL1();
        if (result.anchored) {
          logger.info(
            {
              l2_anchors_count: result.anchor!.l2_anchors_count,
              entries_count: result.anchor!.entries_count,
              merkle_root: result.anchor!.merkle_root,
            },
            "L1 anchoring complete",
          );
        } else {
          logger.info("L1: no L2 anchors to anchor");
        }
      } catch (err) {
        logger.error({ err }, "Cron L1 anchoring failed");
      } finally {
        anchoringL1 = false;
      }
    });
  } else {
    logger.info("Cron L1 disabled — manual trigger only");
  }
}
