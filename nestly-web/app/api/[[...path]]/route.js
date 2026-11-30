// Every /api/... request lands here (this replaces the old Express server on Render).
import { handleApi } from "@/server/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;   // AI calls (descriptions, room renders) can take a while

const handler = (request) => handleApi(request);
export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
