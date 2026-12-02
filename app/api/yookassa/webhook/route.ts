import { NextResponse } from "next/server"
import { getYookassaPayment } from "@/lib/services/yookassa.service"
import { settlePayment } from "@/lib/services/payment-settlement.service"

export const runtime = "nodejs"

export async function POST(request: Request): Promise<NextResponse> {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 })
  }
  if (body.event !== "payment.succeeded") return NextResponse.json({ ok: true })

  const paymentId = body.object?.id
  if (typeof paymentId !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(paymentId)) {
    return NextResponse.json({ error: "Invalid payment id" }, { status: 400 })
  }
  const realPayment = await getYookassaPayment(paymentId)
  if (realPayment.id !== paymentId) {
    return NextResponse.json({ error: "Payment mismatch" }, { status: 400 })
  }
  const result = await settlePayment(realPayment)
  if (result.status === "unknown_payment") {
    return NextResponse.json({ error: "Unknown payment" }, { status: 503 })
  }
  if (result.status === "mismatch") {
    return NextResponse.json({ error: "Payment mismatch" }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
