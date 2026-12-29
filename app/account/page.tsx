import Overview from "@/features/account/Overview";
import { partnerAccess } from "@/features/account/server";

export default async function Page() {
  return <Overview partner={await partnerAccess()} />;
}
