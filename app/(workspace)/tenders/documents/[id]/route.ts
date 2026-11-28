import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";
import { TENDER_BUCKET, tenderUuid } from "@/lib/tenders/documents";

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase } = await requireServerPermission("tenders:read");
    const { id } = await params;
    if (!tenderUuid.test(id)) return new Response(null, { status: 404, headers: privateHeaders });

    const document = await supabase.from("tender_documents").select("file_name,storage_path").eq("id", id).maybeSingle();
    if (document.error || !document.data) return new Response(null, { status: 404, headers: privateHeaders });

    const file = await supabase.storage.from(TENDER_BUCKET).download(document.data.storage_path, {}, { cache: "no-store" });
    if (file.error || !file.data) return new Response(null, { status: 404, headers: privateHeaders });

    const name = encodeURIComponent(document.data.file_name).replace(/['()*]/g,
      char => "%" + char.charCodeAt(0).toString(16));
    return new Response(file.data, {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="tender-document.pdf"; filename*=UTF-8''${name}`,
      },
    });
  } catch (error) {
    return new Response(null, {
      status: error instanceof AuthorizationError ? error.status : 500,
      headers: privateHeaders,
    });
  }
}
