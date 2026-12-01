import { useState } from "react";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inrToPaise, paiseToInr } from "../catalog/money";
import type { ProductOption, Variant } from "../catalog/types";
import { useUnsavedChanges } from "../shared/use-unsaved-changes";
export function VariantEditor({
  variant,
  options,
  onSave,
  onArchive,
}: {
  variant: Variant;
  options: ProductOption[];
  onSave: (input: {
    sku: string;
    pricePaise: number;
    optionValues: Record<string, string>;
    status: "active" | "disabled";
  }) => Promise<void>;
  onArchive: () => Promise<void>;
}) {
  const initial = () => ({
    sku: variant.sku,
    price: paiseToInr(variant.pricePaise),
    status: variant.status,
    values: Object.fromEntries(
      options.map((option) => [
        option.name,
        variant.optionValues[option.name] ?? "",
      ]),
    ),
  });
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial());
  useUnsavedChanges(dirty);
  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave({
        sku: form.sku.trim(),
        pricePaise: inrToPaise(form.price),
        optionValues: form.values,
        status: form.status,
      });
      setForm(form);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update variant");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="rounded-xl border p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Input
          aria-label="Variant SKU"
          value={form.sku}
          onChange={(e) => setForm((x) => ({ ...x, sku: e.target.value }))}
        />
        <Input
          aria-label="Variant price"
          value={form.price}
          inputMode="decimal"
          onChange={(e) => setForm((x) => ({ ...x, price: e.target.value }))}
        />
        {options.map((option) => (
          <select
            aria-label={`${option.name} value`}
            key={option.name}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
            value={form.values[option.name] ?? ""}
            onChange={(e) =>
              setForm((x) => ({
                ...x,
                values: { ...x.values, [option.name]: e.target.value },
              }))
            }
          >
            <option value="">Select {option.name}</option>
            {option.values.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        ))}
        <select
          aria-label="Variant status"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
          value={form.status}
          onChange={(e) =>
            setForm((x) => ({
              ...x,
              status: e.target.value as "active" | "disabled",
            }))
          }
        >
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          loading={saving}
          disabled={!dirty}
          onClick={() => void save()}
        >
          Save variant
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={!dirty}
          onClick={() => setForm(initial())}
        >
          Discard changes
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={() => confirm("Archive this variant?") && void onArchive()}
        >
          Archive
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Inventory quantities and historical order snapshots are not changed.
      </p>
    </div>
  );
}
