import Link from "next/link";
import { fullAddress } from "@/lib/address";
import type { SessionUser } from "@/lib/auth-types";
import { pageData } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/money";
import { customerLoginStatus, getCustomer } from "@/lib/services/customers";
import { listDocuments } from "@/lib/services/documents";
import { listCollectors } from "@/lib/services/admin";
import { listLoans } from "@/lib/services/loans";
import { DocumentList } from "./DocumentList";
import { DocumentUploader } from "./forms/DocumentUploader";
import { AssignCollectorForm, RevealButton } from "./forms/AdminLoanForms";
import { KycNumbersForm } from "./forms/KycNumbersForm";
import { MissingDetailsForm } from "./forms/MissingDetailsForm";
import { SetupCodeButton } from "./forms/SetupCodeButton";
import { KycOptionalButton } from "./forms/KycOptionalButton";
import { AskUploadForm, CancelRequestButton } from "./forms/UploadRequestForms";
import { listUploadRequests } from "@/lib/services/upload-requests";
import { requestLabel } from "@/lib/upload-request-label";
import { REQUIRED_KYC, DOC_LABELS, REPAYABLE_STATUSES, type LoanStatus } from "@/lib/constants";
import { Badge, Empty, PageTitle, Row, Section, StatusBadge } from "./ui";
import { L, T } from "./T";
import { Icon } from "./Icon";

const OPEN = ["DRAFT", "KYC_PENDING", "SUBMITTED", "APPROVED", "DISBURSED", "ACTIVE", "OVERDUE"];

export async function CustomerDetailView({ user, customerId, base }: { user: SessionUser; customerId: string; base: "/admin" | "/collector" }) {
  const c = await pageData(getCustomer(user, customerId));
  const isAdmin = user.role === "ADMIN";
  const [docs, loans, collectors, login, requests] = await Promise.all([
    listDocuments(user, { customerId }),
    listLoans(user).then((ls) => ls.filter((l) => l.customer.id === customerId)),
    isAdmin ? listCollectors() : Promise.resolve([]),
    customerLoginStatus(user, customerId),
    listUploadRequests(user, customerId),
  ]);
  const repayableLoans = loans.filter((l) => REPAYABLE_STATUSES.includes(l.status as LoanStatus)).map((l) => ({ id: l.id, loanNo: l.loanNo }));
  const hasOpen = loans.some((l) => OPEN.includes(l.status));
  return (
    <>
      <PageTitle en={c.name} hi={c.name} sub={<span>{c.customerNo} · <T en="Collector" hi="कलेक्टर" />: {c.collector.name}</span>}
        action={!hasOpen ? <Link href={`${base}/loans/new?customerId=${c.id}`} className="btn-primary"><Icon name="plus" className="h-4 w-4" /><T en="New loan application" hi="नया आवेदन" /></Link> : null} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <Section en="Profile" hi="प्रोफ़ाइल">
            <dl>
              <Row k={<T en="Mobile" hi="मोबाइल" />} v={c.mobile ? <a className="link" href={`tel:${c.mobile}`}>{c.mobile}</a> : "—"} />
              <Row k={<T en="Address" hi="पता" />} v={fullAddress(c)} />
              <Row k={<T en="Age" hi="उम्र" />} v={c.age} />
              <Row k={<T en="Business" hi="व्यवसाय" />} v={c.occupation ?? "—"} />
              {c.shopName && <Row k={<T en="Shop name" hi="दुकान का नाम" />} v={c.shopName} />}
              {"nomineeName" in c && c.nomineeName && <Row k={<T en="Nominee" hi="नॉमिनी" />} v={`${c.nomineeName} (${c.nomineeRelation})`} />}
              <Row k={<T en="Registered" hi="पंजीकरण" />} v={fmtDate(c.createdAt)} />
            </dl>
            {isAdmin && (!c.mobile || !c.address || !c.occupation) && <div className="mt-3"><MissingDetailsForm customerId={c.id} need={{ mobile: !c.mobile, address: !c.address, occupation: !c.occupation }} /></div>}
          </Section>
          <Section en="KYC & bank" hi="KYC और बैंक">
            {"aadhaarMasked" in c ? (
              <dl>
                <Row k={<T en="Aadhaar" hi="आधार" />} v={<span className="font-mono">{c.aadhaarMasked} {isAdmin && c.kyc.hasAadhaar && <RevealButton customerId={c.id} field="aadhaar" label="Aadhaar" />}</span>} />
                <Row k={<T en="PAN" hi="पैन" />} v={<span className="font-mono">{c.panMasked} {isAdmin && c.kyc.hasPan && <RevealButton customerId={c.id} field="pan" label="PAN" />}</span>} />
                <Row k={<T en="Bank account" hi="खाता" />} v={<span className="font-mono">{c.bankAccountMasked} {isAdmin && c.kyc.hasBank && <RevealButton customerId={c.id} field="bankAccount" label="bank account" />}</span>} />
                <Row k={<T en="IFSC" hi="बैंक" />} v={`${c.bankIfsc ?? "—"} ${c.bankName ?? ""}`} />
              </dl>
            ) : (
              <dl>
                <Row k={<T en="Aadhaar recorded" hi="आधार दर्ज" />} v={c.kyc.hasAadhaar ? <T en="✓ Yes" hi="✓ हाँ" /> : <T en="✕ No" hi="✕ नहीं" />} />
                <Row k={<T en="PAN recorded" hi="पैन दर्ज" />} v={c.kyc.hasPan ? <T en="✓ Yes" hi="✓ हाँ" /> : "—"} />
                <Row k={<T en="Bank account recorded" hi="बैंक खाता दर्ज" />} v={c.kyc.hasBank ? <T en="✓ Yes" hi="✓ हाँ" /> : <T en="✕ No" hi="✕ नहीं" />} />
              </dl>
            )}
            {(!c.kyc.hasAadhaar || !c.kyc.hasBank || !c.kyc.hasPan) && <div className="mt-3"><KycNumbersForm customerId={c.id} need={c.kyc} /></div>}
          </Section>
          <Section en="Customer app login" hi="ग्राहक ऐप लॉगिन">
            <dl className="mb-3">
              <Row k={<T en="Status" hi="स्थिति" />} v={!login.active ? <Badge tone="red"><T en="Disabled" hi="बंद" /></Badge> : login.locked ? <Badge tone="amber"><T en="Locked (wrong passwords)" hi="लॉक (गलत पासवर्ड)" /></Badge> : login.hasPassword ? <Badge tone="green"><T en="Password set" hi="पासवर्ड बना है" /></Badge> : <Badge tone="gray"><T en="Not set up yet" hi="अभी सेटअप नहीं" /></Badge>} />
              <Row k="Google" v={login.googleLinked ? <Badge tone="green"><T en="Connected" hi="जुड़ा है" /></Badge> : <T en="Not connected" hi="नहीं जुड़ा" />} />
              <Row k={<T en="Last login" hi="पिछला लॉगिन" />} v={login.lastLoginAt ? fmtDateTime(login.lastLoginAt) : "—"} />
            </dl>
            {!login.exists
              ? <p className="text-sm text-zinc-500"><T en="Add the customer's mobile number to set up their login." hi="लॉगिन बनाने के लिए ग्राहक का मोबाइल नंबर जोड़ें।" /></p>
              : login.active && <SetupCodeButton customerId={c.id} hasPassword={login.hasPassword} />}
          </Section>
          {isAdmin && (
            <Section en="Assigned collector" hi="नियुक्त कलेक्टर">
              <AssignCollectorForm customerId={c.id} current={c.collector.id} collectors={collectors.filter((x) => x.status === "ACTIVE")} />
            </Section>
          )}
        </div>
        <div>
          <Section en="Loans" hi="लोन">
            {loans.length === 0 ? <Empty en="No loans yet" hi="अभी कोई लोन नहीं" /> : (
              <ul className="divide-y divide-zinc-100">
                {loans.map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                    <Link className="link" href={`${base}/loans/${l.id}`}>{l.loanNo}</Link>
                    <StatusBadge status={l.status} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section en="KYC documents" hi="KYC दस्तावेज़">
            {/* Required for loan submission: uploaded / missing / made optional by admin. */}
            <ul className="mb-4 divide-y divide-zinc-100 rounded-xl ring-1 ring-zinc-100">
              {REQUIRED_KYC.map((t) => {
                const have = docs.some((d) => d.type === t);
                const backCovered = t === "AADHAAR_BACK" && c.aadhaarBothSides;
                const optional = c.kycOptional.includes(t);
                return (
                  <li key={t} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm">
                    <span className="flex-1 font-medium"><L text={DOC_LABELS[t]} /><span className="text-red-600">{optional || backCovered ? "" : " *"}</span></span>
                    {have ? <Badge tone="green"><T en="Uploaded" hi="अपलोड" /></Badge>
                      : backCovered ? <Badge tone="teal"><T en="In front file" hi="आगे वाली फ़ाइल में" /></Badge>
                      : optional ? <Badge tone="gray"><T en="Optional (admin)" hi="वैकल्पिक (एडमिन)" /></Badge>
                      : <Badge tone="red"><T en="Missing" hi="बाकी" /></Badge>}
                    {isAdmin && !have && !backCovered && <KycOptionalButton customerId={c.id} type={t} optional={optional} />}
                  </li>
                );
              })}
            </ul>
            <DocumentList docs={docs} canDelete={isAdmin} />
            <div className="mt-4 border-t border-zinc-100 pt-4">
              <DocumentUploader customerId={c.id} existing={docs.map((d) => d.type)} />
            </div>
            {!isAdmin && <p className="mt-2 text-xs text-zinc-500"><T en="For privacy, uploaded ID documents can only be viewed by admin." hi="गोपनीयता हेतु पहचान दस्तावेज़ केवल एडमिन देख सकते हैं।" /></p>}
          </Section>
          <Section en="Ask customer to upload" hi="ग्राहक से अपलोड मांगें">
            <p className="mb-3 text-xs text-zinc-500"><T en="The customer sees a popup and a banner in their app and uploads it there." hi="ग्राहक को ऐप में पॉपअप और बैनर दिखेगा, वहीं से अपलोड करेगा।" /></p>
            <AskUploadForm customerId={c.id} loans={repayableLoans} />
            {requests.length > 0 && (
              <ul className="mt-4 divide-y divide-zinc-100 rounded-xl ring-1 ring-zinc-100">
                {requests.map((r) => {
                  const l = requestLabel(r);
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium"><T en={l.en} hi={l.hi} /></div>
                        <div className="text-xs text-zinc-500">{fmtDateTime(r.createdAt)}{r.message ? ` · ${r.message}` : ""}</div>
                      </div>
                      {r.status === "OPEN" ? <><Badge tone="amber"><T en="Waiting" hi="इंतज़ार" /></Badge><CancelRequestButton id={r.id} /></>
                        : r.status === "DONE" ? <Badge tone="green"><T en={r.kind === "PAYMENT_PROOF" ? "Sent, check in Payments" : "Uploaded"} hi={r.kind === "PAYMENT_PROOF" ? "भेजा, भुगतान में जांचें" : "अपलोड"} /></Badge>
                        : <Badge tone="gray"><T en="Cancelled" hi="रद्द" /></Badge>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
