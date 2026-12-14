import { requirePageActor } from "@/lib/auth";
import { listCompanyAccounts } from "@/lib/services/admin";
import { AccountToggle, CompanyAccountForm } from "@/components/forms/AdminForms";
import { Badge, Empty, Notice, PageTitle, Section } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page() {
  await requirePageActor(["ADMIN"]);
  const accounts = await listCompanyAccounts();
  return (
    <>
      <PageTitle en="Company accounts" hi="कंपनी खाते" />
      <Notice tone="warn"><T en="Only company-owned bank/UPI accounts may be used for disbursals and collections. Staff personal accounts are not allowed." hi="केवल कंपनी खाते मान्य हैं।" /></Notice>
      <Section en="Add account" hi="खाता जोड़ें"><CompanyAccountForm /></Section>
      <Section en="Accounts" hi="खाते">
        {accounts.length === 0 ? <Empty en="No accounts" hi="कोई खाता नहीं" /> : (
          <ul className="divide-y divide-zinc-100">
            {accounts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div><b>{a.label}</b> · {a.type} · <span className="font-mono">{a.accountMasked}</span> {a.active ? <Badge tone="green"><T en="Active" hi="सक्रिय" /></Badge> : <Badge><T en="Inactive" hi="निष्क्रिय" /></Badge>}</div>
                <AccountToggle id={a.id} active={a.active} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
