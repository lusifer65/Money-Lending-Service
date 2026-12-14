import { StatusPage } from "@/components/StatusPage";

// Shown inside the collector layout (menu stays) for unknown URLs and for records that
// don't exist or aren't visible to this user. Same message either way: no data leak.
export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title={{ en: "Not found", hi: "नहीं मिला" }}
      message={{
        en: "This record does not exist, was removed, or is not available to you. Check the link or search again.",
        hi: "यह रिकॉर्ड मौजूद नहीं है, हटा दिया गया है, या आपके लिए उपलब्ध नहीं है। लिंक जांचें या फिर से खोजें।",
      }}
      homeHref="/collector"
    />
  );
}
