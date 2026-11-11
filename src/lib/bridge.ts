import { db } from "@/db";
import { studioOps } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function dbBatchRunning(ids: string[]) {
  for (const id of ids) {
    await db.update(studioOps).set({ status: "running", updatedAt: new Date() }).where(eq(studioOps.id, id));
  }
  return ids.length;
}
