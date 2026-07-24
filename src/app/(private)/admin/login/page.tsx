import { redirect } from "next/navigation";
import { LOGIN_ROUTE } from "@/routes/constants";

export default function AdminLoginCompatibilityPage() {
  redirect(LOGIN_ROUTE);
}
