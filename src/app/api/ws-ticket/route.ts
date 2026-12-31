import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { signWsTicket } from "@/lib/ws-ticket";

export async function POST(req: NextRequest) {
  const me = await getAuthUser(req);
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.WS_INTERNAL_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "WebSocket ticketing is not configured" },
      { status: 503 }
    );
  }

  const { ticket, expiresAt } = signWsTicket(me.id, secret, 60);
  return NextResponse.json({ ticket, expiresAt });
}
