import { Page } from "@/components/page-shell";
import { UserRiskTable } from "@/components/user-risk-table";

export function UsersPage() {
  return (
    <Page>
      <UserRiskTable
        title="Users"
        description="Pick a user to open their day-by-day history and evidence. Use the search in the top bar to jump straight to an ID."
        defaultSort={{ by: "user_id", dir: "asc" }}
      />
    </Page>
  );
}
