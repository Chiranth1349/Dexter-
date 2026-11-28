import { inventoryUuid } from "./workflows";

export const balancePageSize = 100;

export function parseBalanceCursor(raw: string | string[] | undefined) {
  if (typeof raw !== "string") return null;
  const parts = raw.split(".");
  if (parts.length !== 2 || !parts.every(part => inventoryUuid.test(part))) return null;
  return { warehouse: parts[0], material: parts[1] };
}

export function balancePage<T extends { warehouse_id: string; material_id: string }>(rows: T[], count: number | null) {
  const page = rows.slice(0, balancePageSize);
  const last = page.at(-1);
  return {
    rows: page,
    next: last && (rows.length > page.length || (count !== null && count > page.length))
      ? `${last.warehouse_id}.${last.material_id}` : null,
  };
}

export async function readAllInventoryRows<T, E>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null; count: number | null }>,
): Promise<{ data: T[] | null; error: E | null }> {
  const rows: T[] = [];
  for (;;) {
    const result = await read(rows.length, rows.length + 249);
    if (result.error) return { data: null, error: result.error };
    if (!result.data?.length) return { data: rows, error: null };
    rows.push(...result.data);
    if (result.count !== null && rows.length >= result.count) return { data: rows, error: null };
  }
}
