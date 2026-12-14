"use client";
import { T } from "./T";

export function PrintButton() {
  return <button className="btn-secondary" onClick={() => window.print()}><T en="Print / Share" hi="प्रिंट करें" /></button>;
}
