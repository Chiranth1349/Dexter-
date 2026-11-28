"use client";

import { useMoney, useWorkspaceCurrency } from "@/components/settings/workspace-currency";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { ModuleHeader } from "@/components/ui/module-header";
import { runInventoryWorkflow, saveInventoryCatalogue } from "@/app/(workspace)/materials/actions";
import type { AppPermission } from "@/lib/auth/permissions";
import { submitPendingInventoryWorkflow } from "@/lib/inventory/pending-workflow";
import {
  catalogue, workflows, type Catalogue, type InventoryField, type InventoryInput,
  type InventoryLine, type InventoryOptions, type InventoryResult, type Workflow,
} from "@/lib/inventory/workflows";

type Row = Record<string, string | number | boolean | null | Row[]>;
type InventoryData = Record<string, Row[]>;
type Edit = { table: Catalogue; row?: Row } | { workflow: Workflow };
const value = (row: Row, key: string) => String(row[key] ?? "");
const children = (row: Row, key: string) => Array.isArray(row[key]) ? row[key] : [];
const option = (row: Row, label: string, key = "id") => ({ id: value(row, key), label });
const emptyLine = (): InventoryLine => ({ material_id: "", quantity: "", unit_cost: "" });

export function MaterialInventory({ data, errors, schemaErrors, permissions, actorId, finance, balanceNext, balanceHasCursor }: {
  data: InventoryData; errors: string[]; permissions: AppPermission[]; actorId: string; finance: boolean;
  schemaErrors: string[];
  balanceNext: string | null; balanceHasCursor: boolean;
}) {
  const money = useMoney();
  const router = useRouter();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [notice, setNotice] = useState("");
  const [retryMessage, setRetryMessage] = useState("");
  const [retrying, setRetrying] = useState(false);
  async function retryPending() {
    setRetrying(true);
    try {
      const result = await sendInventoryWorkflow(actorId);
      setRetryMessage(result.ok ? "Pending inventory workflow confirmed." : result.message);
      if (result.ok) router.refresh();
    } catch {
      setRetryMessage("The pending workflow could not be confirmed. Retry again before starting another workflow.");
    } finally {
      setRetrying(false);
    }
  }
  const name = (group: string, id: string) => {
    const row = data[group]?.find(item => item.id === id);
    return row ? value(row, "name") : "Unavailable";
  };
  const materials = data.materials ?? [];
  const warehouses = data.warehouses ?? [];
  const purchases = data.purchase ?? [];
  const requests = data.requests ?? [];
  const transfers = data.transfers ?? [];
  const allocations = data.allocations ?? [];
  const returns = data.returns ?? [];
  const totals = new Map((data.totals ?? []).map(row => [row.material_id, row.available_quantity]));
  const purchaseLines = purchases.flatMap(order => children(order, "purchase_order_items").map(line => ({ order, line })));
  const requestLines = requests.flatMap(request => children(request, "material_request_items").map(line => ({ request, line })));
  const transferLines = transfers.flatMap(transfer => children(transfer, "stock_transfer_items").map(line => ({ transfer, line })));
  const requestLabel = ({ request, line }: typeof requestLines[number]) =>
    `${request.request_number} · ${name("materials", value(line, "material_id"))}`;
  const remaining = (line: Row, total: string, completed: string) => Number(line[total]) - Number(line[completed]);
  const allocationLabel = (issueId: string) => {
    const row = allocations.find(item => item.issue_transaction_id === issueId);
    if (!row) return "Original issue outside this view";
    return `${name("materials", value(row, "material_id"))} · ${name("warehouses", value(row, "warehouse_id"))} · ${issueId.slice(0, 8)}`;
  };
  const returnOptions = returns.filter(row => !row.return_transaction_id);
  const options: InventoryOptions = {
    materials: materials.filter(row => row.is_active).map(row => option(row, `${row.material_code} · ${row.name}`)),
    warehouses: warehouses.filter(row => row.is_active).map(row => option(row, `${row.warehouse_code} · ${row.name}`)),
    suppliers: (data.suppliers ?? []).filter(row => row.is_active).map(row => option(row, value(row, "name"))),
    projects: (data.projects ?? []).map(row => option(row, value(row, "name"))),
    profiles: (data.profiles ?? []).map(row => option(row, value(row, "full_name") || "Active profile")),
    draftOrders: purchases.filter(row => row.status === "Draft").map(row => option(row, value(row, "purchase_order_number"))),
    purchaseItems: purchaseLines.filter(({ order, line }) =>
      ["Approved", "Partially Received"].includes(value(order, "status")) && remaining(line, "quantity_ordered", "quantity_received") > 0
    ).map(({ order, line }) => option(line, `${order.purchase_order_number} · ${name("materials", value(line, "material_id"))} · ${remaining(line, "quantity_ordered", "quantity_received")} outstanding`)),
    pendingItems: requestLines.filter(({ request, line }) => request.status !== "Cancelled" && line.approval_status === "Pending")
      .map(row => option(row.line, requestLabel(row))),
    requestItems: requestLines.filter(({ request, line }) => request.status !== "Cancelled" && remaining(line, "quantity_approved", "quantity_issued") > 0)
      .map(row => option(row.line, `${requestLabel(row)} · ${remaining(row.line, "quantity_approved", "quantity_issued")} left to issue`)),
    draftTransfers: transfers.filter(row => row.status === "Draft").map(row => option(row, value(row, "transfer_number"))),
    allocations: allocations.filter(row => Number(row.remaining) > 0).map(row =>
      option(row, `${allocationLabel(value(row, "issue_transaction_id"))} · ${row.remaining} remaining`, "issue_transaction_id")),
    returns: returnOptions.map(row => option(row, `${allocationLabel(value(row, "issue_transaction_id"))} · ${row.quantity}`)),
  };
  const canCancelAll = finance;
  options.cancelableReturns = returnOptions.filter(row => canCancelAll || row.requested_by === actorId)
    .map(row => option(row, `${allocationLabel(value(row, "issue_transaction_id"))} · ${row.quantity}`));

  return <div className="app-page space-y-6">
    <ModuleHeader title="Materials & Inventory" description="Manage warehouse stock, purchasing and project material workflows."
      countLabel="Materials" count={errors.includes("materials") ? "—" : materials.length} icon={Package} />
    {notice && <p className="app-feedback app-feedback-success" role="status">{notice}</p>}
    {schemaErrors.length > 0 && <p role="alert" className="app-feedback app-feedback-warning">
      Inventory database setup is incomplete. Missing or incompatible sources: {schemaErrors.join(", ")}. Available sections can still be used.
    </p>}
    {errors.some(source => !schemaErrors.includes(source)) && <p role="alert" className="app-feedback app-feedback-warning">
      Some inventory sources could not be loaded. {errors.filter(source => !schemaErrors.includes(source)).join(", ")}. Refresh or ask an administrator to check access.
    </p>}
    {Object.entries(catalogue).filter(([key]) => key !== "suppliers" || finance).map(([key, spec]) => {
      const table = key as Catalogue;
      const rows = data[table] ?? [];
      const allowEdit = permissions.includes(table === "materials" ? "materials:update" : spec.permission);
      return <section key={table} className="app-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{spec.title}</h2>
          {permissions.includes(spec.permission) && <button type="button" className="app-button app-button-secondary"
            disabled={errors.includes(table)} onClick={() => setEdit({ table })}>Add record</button>}
        </div>
        <InventoryTable headers={["Code", "Name", "Details", "Status", ...(allowEdit ? ["Actions"] : [])]}
          rows={rows.map(row => [
            value(row, spec.code), value(row, "name"),
            table === "materials"
              ? [value(row, "category"), value(row, "unit"), "Threshold " + value(row, "low_stock_threshold"),
                ...(finance ? [`Unit cost ${money(value(row, "default_unit_cost"))}`] : []),
                ...(finance && row.is_active ? [`Available ${errors.includes("totals") ? "unavailable" : totals.get(row.id) ?? "unavailable"}`] : [])].filter(Boolean).join(" · ")
              : value(row, table === "warehouses" ? "location" : "contact_person"),
            row.is_active ? "Active" : "Inactive",
            ...(allowEdit ? [<button key={value(row, "id")} type="button" className="app-button app-button-secondary"
              onClick={() => setEdit({ table, row })}>Edit</button>] : []),
          ])} />
      </section>;
    })}
    <section className="app-card space-y-3 p-4">
      <h2 className="font-semibold">Inventory operations</h2>
      {Object.values(workflows).some(spec => permissions.includes(spec.permission)) && (
        <button type="button" className="app-button app-button-secondary" disabled={retrying} onClick={retryPending}>Retry pending workflow</button>
      )}
      {retryMessage && <p role="status">{retryMessage}</p>}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(workflows) as Workflow[]).filter(key => permissions.includes(workflows[key].permission)).map(key => {
          const spec = workflows[key];
          const unavailable = spec.fields.some(field => field.kind === "id" && !field.optional && !options[field.source ?? ""]?.length)
            || ("lines" in spec && !options.materials.length);
          return <button key={key} type="button" className="app-button app-button-secondary" disabled={unavailable}
            onClick={() => setEdit({ workflow: key })}>{spec.label}</button>;
        })}
      </div>
    </section>
    {finance && <InventorySection title="Purchase orders and receiving" headers={["Order", "Status", "Warehouse", "Material", "Ordered", "Received", "Unit cost"]}
      rows={purchaseLines.map(({ order, line }) => [value(order, "purchase_order_number"), value(order, "status"),
        name("warehouses", value(order, "warehouse_id")), name("materials", value(line, "material_id")),
        value(line, "quantity_ordered"), value(line, "quantity_received"), money(value(line, "unit_cost"))])} />}
    <InventorySection title="Material requests" headers={["Request", "Status", "Material", "Requested", "Approved", "Issued"]}
      rows={requestLines.map(({ request, line }) => [value(request, "request_number"), value(line, "approval_status"),
        name("materials", value(line, "material_id")), value(line, "quantity_requested"),
        value(line, "quantity_approved"), value(line, "quantity_issued")])} />
    {finance && <InventorySection title="Stock transfers" headers={["Transfer", "Status", "From", "To", "Material", "Quantity"]}
      rows={transferLines.map(({ transfer, line }) => [value(transfer, "transfer_number"), value(transfer, "status"),
        name("warehouses", value(transfer, "source_warehouse_id")), name("warehouses", value(transfer, "destination_warehouse_id")),
        name("materials", value(line, "material_id")), value(line, "quantity")])} />}
    <InventorySection title="Project allocations" headers={["Issue", "Issued", "Consumed", "Returned", "Remaining"]}
      rows={allocations.map(row => [allocationLabel(value(row, "issue_transaction_id")), value(row, "issued"), value(row, "consumed"),
        value(row, "returned"), value(row, "remaining")])} />
    <InventorySection title="Project consumption" headers={["Date", "Material", "Quantity", "Notes"]}
      rows={(data.usage ?? []).map(row => [value(row, "usage_date").slice(0, 10), name("materials", value(row, "material_id")),
        value(row, "quantity_consumed"), value(row, "notes")])} />
    <InventorySection title="Returns" headers={["Issue", "Quantity", "Status"]}
      rows={returns.map(row => [allocationLabel(value(row, "issue_transaction_id")), value(row, "quantity"),
        row.return_transaction_id ? "Confirmed" : "Pending"])} />
    {finance && (errors.includes("balances")
      ? <p role="alert" className="app-feedback app-feedback-warning">Warehouse balances could not be loaded.</p>
      : <InventorySection title="Warehouse balances" headers={["Warehouse", "Material", "On hand"]}
        rows={(data.balances ?? []).map(row => [name("warehouses", value(row, "warehouse_id")),
          name("materials", value(row, "material_id")), value(row, "on_hand")])} />)}
    {finance && (balanceHasCursor || balanceNext) && <nav aria-label="Warehouse balance pages" className="flex gap-2">
      {balanceHasCursor && <Link className="app-button app-button-secondary" href="/materials">First balance page</Link>}
      {balanceNext && <Link className="app-button app-button-secondary" href={`/materials?after=${balanceNext}`}>Next balance page</Link>}
    </nav>}
    <InventorySection title="Recent stock ledger" headers={["Date", "Warehouse", "Material", "Movement", "Quantity change", "Notes"]}
      rows={(data.ledger ?? []).map(row => [value(row, "occurred_at").slice(0, 10), name("warehouses", value(row, "warehouse_id")),
        name("materials", value(row, "material_id")), value(row, "movement_type"), value(row, "quantity_delta"), value(row, "notes")])} />
    {edit && <InventoryEditor edit={edit} options={options} actorId={actorId} onClose={() => setEdit(null)} onSaved={() => {
      setEdit(null);
      setNotice("Inventory change saved.");
      router.refresh();
    }} />}
  </div>;
}

function sendInventoryWorkflow(actor: string, draft?: { operation: Workflow; input: InventoryInput; lines: InventoryLine[] }) {
  if (!navigator.locks) throw new Error("Browser workflow locking is unavailable");
  return submitPendingInventoryWorkflow({
    actor, draft, storage: window.localStorage, newId: () => crypto.randomUUID(),
    lock: async (key, run) => await navigator.locks.request(key, { ifAvailable: true }, lock => lock
      ? run()
      : { ok: false as const, message: "An inventory workflow is already being submitted in this browser." }),
    send: pending => runInventoryWorkflow(pending.operation, pending.id, pending.input, pending.lines, actor),
  });
}

function InventoryEditor({ edit, options, actorId, onClose, onSaved }: { edit: Edit; options: InventoryOptions; actorId: string; onClose: () => void; onSaved: () => void }) {
  const { currency } = useWorkspaceCurrency();
  const workflow = "workflow" in edit ? workflows[edit.workflow] : null;
  const config = "table" in edit ? catalogue[edit.table] : null;
  const fields = workflow?.fields ?? config?.fields.filter(field => !("row" in edit && edit.row && field.name === config.code)) ?? [];
  const [input, setInput] = useState<InventoryInput>(() => "row" in edit && edit.row
    ? Object.fromEntries(fields.map(field => [field.name, value(edit.row!, field.name)]))
    : Object.fromEntries(fields.filter(field => field.kind === "active").map(field => [field.name, "true"])));
  const lineMode = workflow && "lines" in workflow ? workflow.lines : null;
  const pricedLines = "workflow" in edit && edit.workflow === "purchase";
  const [lines, setLines] = useState<InventoryLine[]>([emptyLine()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      let result: InventoryResult;
      if ("workflow" in edit) {
        result = await sendInventoryWorkflow(actorId, { operation: edit.workflow, input, lines: lineMode ? lines : [] });
      } else {
        result = await saveInventoryCatalogue(edit.table, edit.row ? value(edit.row, "id") : null, input);
      }
      if (result.ok) onSaved();
      else setError(result.message);
    } catch {
      setError("The save could not be confirmed. For a workflow, close this form and use Retry pending workflow.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const setLine = (index: number, key: keyof InventoryLine, next: string) =>
    setLines(current => current.map((line, i) => i === index ? { ...line, [key]: next } : line));
  return <Dialog title={workflow?.label ?? ("row" in edit && edit.row ? "Edit catalogue record" : "Add catalogue record")}
    size="large" onClose={() => !sending.current && onClose()}>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(field => <InventoryControl key={field.name}
            field={field.kind === "cost" ? { ...field, label: `${field.label} (${currency})` } : field}
            value={input[field.name] ?? ""}
            options={options["workflow" in edit && edit.workflow === "cancel_return" && field.source === "returns" ? "cancelableReturns" : field.source ?? ""] ?? []}
            onChange={next => setInput(current => ({ ...current, [field.name]: next }))} />)}
        </div>
        {lineMode && <div className="space-y-3">
          {lines.map((line, index) => <div key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
            <InventoryControl field={{ name: "material_id", label: `Material ${index + 1}`, kind: "id" }}
              value={line.material_id} options={options.materials} onChange={v => setLine(index, "material_id", v)} />
            <InventoryControl field={{ name: "quantity", label: "Quantity", kind: "quantity" }}
              value={line.quantity} options={[]} onChange={v => setLine(index, "quantity", v)} />
            {pricedLines && <InventoryControl field={{ name: "unit_cost", label: `Unit cost (${currency})`, kind: "cost" }}
              value={line.unit_cost} options={[]} onChange={v => setLine(index, "unit_cost", v)} />}
            <button type="button" disabled={lines.length === 1} className="app-button app-button-secondary"
              onClick={() => setLines(current => current.filter((_, i) => i !== index))}>Remove line</button>
          </div>)}
          <button type="button" disabled={lines.length >= 50} className="app-button app-button-secondary"
            onClick={() => setLines(current => [...current, emptyLine()])}>Add line</button>
        </div>}
      </fieldset>
      {error && <p role="alert" className="app-feedback app-feedback-error">{error}</p>}
      <div className="app-form-actions">
        <button type="button" disabled={busy} className="app-button app-button-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" disabled={busy} className="app-button app-button-primary">{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  </Dialog>;
}

function InventoryControl({ field, value, options, onChange }: {
  field: InventoryField; value: string; options: InventoryOptions[string]; onChange: (value: string) => void;
}) {
  const numeric = ["quantity", "delta", "cost", "threshold"].includes(field.kind);
  return <label className="block text-sm font-medium">
    {field.label}
    {field.kind === "id" || field.kind === "active"
      ? <select required={!field.optional} className="app-control mt-1 block w-full p-2" value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{field.optional ? "None" : "Select"}</option>
          {(field.kind === "active" ? [{ id: "true", label: "Active" }, { id: "false", label: "Inactive" }] : options)
            .map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      : <input required={!field.optional} className="app-control mt-1 block w-full p-2"
          type={numeric ? "number" : field.kind === "date" ? "date" : "text"}
          step={numeric ? field.kind === "cost" ? "0.01" : "0.001" : undefined}
          min={field.kind === "quantity" ? "0.001" : numeric && field.kind !== "delta" ? "0" : undefined}
          value={value} onChange={e => onChange(e.target.value)} />}
  </label>;
}

function InventorySection({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return <section className="app-card space-y-3 p-4">
    <h2 className="font-semibold">{title}</h2>
    <InventoryTable headers={headers} rows={rows} />
  </section>;
}

function InventoryTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return <p className="text-sm text-slate-600">No records available.</p>;
  return <div className="app-table-scroll" tabIndex={0}>
    <table className="app-data-table w-full text-sm">
      <thead><tr>{headers.map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index} className="border-t">
        {row.map((cell, cellIndex) => <td key={cellIndex} className="p-2">{cell || "—"}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
