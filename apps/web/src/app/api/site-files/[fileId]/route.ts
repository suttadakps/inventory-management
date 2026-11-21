import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import {
  canAccessProject,
  readSiteLogFile,
  roleMaySee,
  siteLogFileForRead,
} from "@/lib/site/repository";

/**
 * Serves one site-log attachment.
 *
 * Storage holds these in a public bucket, so the raw URL is readable by
 * anyone who has it — which would quietly undo the audience set on a
 * drawing. Everything therefore goes through here instead: same origin, so
 * a link opens rather than being swallowed by an in-app browser, and the
 * project scope and audience are both checked before a byte is sent.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const { fileId } = await params;
  const file = await siteLogFileForRead(fileId);
  if (!file) return new NextResponse("Not found", { status: 404 });

  if (!(await canAccessProject(user, file.projectId)))
    return new NextResponse("Not found", { status: 404 });
  if (!roleMaySee(user.role, file.visibleRoles))
    return new NextResponse("Not found", { status: 404 });

  const bytes = await readSiteLogFile(file.storagePath);
  if (!bytes) return new NextResponse("Not found", { status: 404 });

  // Thai filenames need the RFC 5987 form; the plain one is the fallback for
  // anything that cannot read it.
  const ascii = file.fileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  const encoded = encodeURIComponent(file.fileName);
  const asAttachment = new URL(request.url).searchParams.has("download");

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${
        asAttachment ? "attachment" : "inline"
      }; filename="${ascii}"; filename*=UTF-8''${encoded}`,
      // Private: the response depends on who asked.
      "Cache-Control": "private, max-age=300",
    },
  });
}
