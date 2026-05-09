import type { LineItem } from "@roof/shared";
import { fmt } from "../lib/format.ts";

const CATEGORY_LABELS: Record<LineItem["category"], string> = {
  materials: "Materials",
  labor: "Labor",
  disposal: "Disposal & permits",
  permits: "Disposal & permits",
  adjustments: "Adjustments",
  margin: "",
};

export function CostBreakdownTable({ lineItems, total }: { lineItems: LineItem[]; total: number }) {
  const grouped = groupByCategory(lineItems);
  return (
    <table className="w-full text-[12.5px] border-collapse">
      <thead>
        <tr>
          <th className="text-left text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Item</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Qty</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Unit cost</th>
          <th className="text-right text-muted text-[10.5px] uppercase tracking-wide py-2 px-1.5 border-b border-line">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(grouped).map(([cat, items]) => (
          <CategoryRows key={cat} cat={cat} items={items} />
        ))}
        <tr>
          <td colSpan={3} className="font-semibold border-t border-line pt-3 px-1.5">Subtotal (before margin)</td>
          <td className="text-right font-semibold border-t border-line pt-3 px-1.5 tabular-nums">{fmt.money(sumNonMargin(lineItems))}</td>
        </tr>
        <tr>
          <td colSpan={3} className="font-extrabold border-t-2 border-brand-navy pt-3 pb-3 px-1.5 text-[14px]">Total estimate</td>
          <td className="text-right font-extrabold border-t-2 border-brand-navy pt-3 pb-3 px-1.5 text-[14px] tabular-nums">{fmt.money(total)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function CategoryRows({ cat, items }: { cat: string; items: LineItem[] }) {
  if (items.length === 0) return null;
  const label = CATEGORY_LABELS[cat as LineItem["category"]];
  return (
    <>
      {label && (
        <tr>
          <td colSpan={4} className="bg-blue-50 text-brand-primary-dark uppercase tracking-wide text-[11px] font-bold py-1.5 px-1.5">
            {label}
          </td>
        </tr>
      )}
      {items.map((li, i) => (
        <tr key={i} className={cat === "adjustments" ? "text-brand-warm" : ""}>
          <td className="py-2 px-1.5 border-b border-dashed border-line" title={li.source}>
            {li.label} <span className="text-muted text-[10px] cursor-help">ⓘ</span>
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">
            {li.qty != null ? `${li.qty} ${li.unit}` : "—"}
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">
            {li.unitCost != null ? `${fmt.money(li.unitCost)} / ${li.unit}` : "—"}
          </td>
          <td className="text-right py-2 px-1.5 border-b border-dashed border-line tabular-nums">{fmt.money(li.subtotal)}</td>
        </tr>
      ))}
    </>
  );
}

function groupByCategory(items: LineItem[]) {
  const order: LineItem["category"][] = ["materials", "labor", "disposal", "permits", "adjustments", "margin"];
  const out: Record<string, LineItem[]> = {};
  for (const o of order) out[o] = [];
  for (const li of items) (out[li.category] ??= []).push(li);
  // merge disposal+permits under one heading
  out.disposal = [...out.disposal, ...out.permits];
  out.permits = [];
  return out;
}

function sumNonMargin(items: LineItem[]) {
  return items.filter((li) => li.category !== "margin").reduce((s, li) => s + li.subtotal, 0);
}
