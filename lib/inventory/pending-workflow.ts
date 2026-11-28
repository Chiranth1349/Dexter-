import type { InventoryInput, InventoryLine, InventoryResult, Workflow } from "./workflows";

type Draft = { operation: Workflow; input: InventoryInput; lines: InventoryLine[] };
type Pending = Draft & { id: string };

export async function submitPendingInventoryWorkflow({
  actor, draft, storage, lock, newId, send,
}: {
  actor: string;
  draft?: Draft;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  lock: (key: string, run: () => Promise<InventoryResult>) => Promise<InventoryResult>;
  newId: () => string;
  send: (pending: Pending) => Promise<InventoryResult>;
}): Promise<InventoryResult> {
  const key = `gridline.inventory.pending.v1:${actor}`;
  return lock(key, async () => {
    const saved = storage.getItem(key);
    if (draft && saved) return { ok: false, message: "Resolve the pending inventory workflow first." };
    if (!draft && !saved) return { ok: false, message: "No inventory workflow is pending in this browser." };
    const pending: Pending = saved ? JSON.parse(saved) : { ...draft!, id: newId() };
    if (!saved) storage.setItem(key, JSON.stringify(pending));
    const result = await send(pending);
    if (result.ok || (!saved && result.rejected)) storage.removeItem(key);
    return result;
  });
}
