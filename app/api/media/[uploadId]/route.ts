import { apiError, privateHeaders } from "@/lib/api-errors";
import { providerDeliveryUrl } from "@/lib/cloudinary";
import { ActionError } from "@/lib/errors";
import { getSession } from "@/lib/session";
import { getMediaForViewer } from "@/lib/services/media-delivery";
import { recordId } from "@/lib/validations/issue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function deliver(request: Request, params: RouteContext<"/api/media/[uploadId]">["params"]) {
  try {
    const session = await getSession();
    if (!session) throw new ActionError(401, "Sign in to view this attachment.");
    const uploadId = recordId.parse((await params).uploadId);
    const variant = new URL(request.url).searchParams.get("size") === "thumbnail" ? "thumb" : "full";
    const asset = await getMediaForViewer(session.user.id, uploadId);
    const range = asset.type === "VIDEO" && variant === "full" ? request.headers.get("range") : null;
    if (range && !/^bytes=(\d+-\d*|-\d+)$/.test(range)) {
      return new Response(null, { status: 416, headers: privateHeaders });
    }
    const provider = new URL(providerDeliveryUrl(asset.publicId, asset.type, variant, asset.format));
    if (provider.protocol !== "https:" || provider.hostname !== "res.cloudinary.com") {
      throw new Error("Unexpected media provider.");
    }
    const response = await fetch(provider, {
      method: request.method, headers: range ? { Range: range } : undefined,
      cache: "no-store", redirect: "error", signal: request.signal,
    });
    if (!response.ok && response.status !== 416) throw new ActionError(404, "Attachment unavailable.");
    const headers = new Headers(privateHeaders);
    headers.set("X-Content-Type-Options", "nosniff");
    for (const header of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"]) {
      const value = response.headers.get(header);
      if (value) headers.set(header, value);
    }
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    return apiError(error);
  }
}

export async function GET(request: Request, { params }: RouteContext<"/api/media/[uploadId]">) {
  return deliver(request, params);
}

export async function HEAD(request: Request, { params }: RouteContext<"/api/media/[uploadId]">) {
  return deliver(request, params);
}
