import { redirect } from "next/navigation"

export default function CampaignsPage() {
  redirect("/analytics?tab=campaigns")
}
