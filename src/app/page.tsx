import { redirect } from "next/navigation";
import { LANDING_ROUTE } from "@/routes/constants";

export default function HomePage() {
  redirect(LANDING_ROUTE);
}
