import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireUser } from "@/lib/auth";
import { activeCompany } from "@/lib/access";

export async function POST(request: Request) {
  const user = await requireUser();
  const body = (await request.json()) as HandleUploadBody;
  const result = await handleUpload({
    body, request,
    onBeforeGenerateToken: async (pathname) => {
      const [root, companyId] = pathname.split("/");
      if (root !== "media" || !(await activeCompany(user, companyId ?? ""))) throw new Error("Accès refusé");
      return { allowedContentTypes: ["image/jpeg", "video/mp4"], maximumSizeInBytes: 100 * 1024 * 1024, addRandomSuffix: true };
    },
  });
  return Response.json(result);
}
