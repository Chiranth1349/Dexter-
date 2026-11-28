export const TENDER_BUCKET = "gridline-tender-documents";
export const TENDER_MAX_BYTES = 900 * 1024;
export const tenderUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TenderDocument = { id: string; file_name: string; size_bytes: number };
