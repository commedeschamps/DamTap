import type { NextRequest } from "next/server";
import { handleAuth } from "@/features/auth/server/gateway";

type Context = { params: Promise<{ path: string[] }> };

export const runtime = "nodejs";

async function dispatch(request: NextRequest, { params }: Context) {
  const { path } = await params;
  return handleAuth(request, path.join("/"));
}

export { dispatch as GET, dispatch as POST };
