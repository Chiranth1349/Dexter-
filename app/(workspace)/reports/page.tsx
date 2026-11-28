import{connection}from"next/server";import{ReportCenter,type ReportRow}from"@/components/reports/report-center";import{hasPermission,isDeferredReleasePermission,isDeferredReleaseRoute}from"@/lib/auth/permissions";import{requireRouteAccess,requireServerPermission}from"@/lib/auth/server";export const instant=false;const absent=(e:unknown)=>Boolean(e&&typeof e==="object"&&"code"in e&&(e.code==="PGRST205"||e.code==="42P01"));export default async function ReportsPage(){await connection();await requireRouteAccess("/reports");const{supabase,roles}=await requireServerPermission("reports:read");
const sales = !isDeferredReleaseRoute("/sales-opportunities") && !isDeferredReleasePermission("sales_opportunities:read") && hasPermission(roles,"sales_opportunities:read");
const quotationsEnabled = !isDeferredReleaseRoute("/sales-quotations") && !isDeferredReleasePermission("quotations:read") && hasPermission(roles,"quotations:read");
const tendersEnabled = !isDeferredReleaseRoute("/tenders") && !isDeferredReleasePermission("tenders:read") && hasPermission(roles,"tenders:read");
const inventory = !isDeferredReleaseRoute("/materials") && !isDeferredReleasePermission("materials:read") && hasPermission(roles,"materials:read");
const skipped = {data:[],error:null};
const reportTypes = ["Projects","Customers","Tasks","Site Visits","Expenses",...(sales?["Sales Opportunities"]:[]),...(quotationsEnabled?["Quotations"]:[]),...(tendersEnabled?["Tenders"]:[]),...(inventory?["Inventory"]:[])];
async function readSource(table: string, columns: string) {
  const rows: Record<string, string>[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = supabase.from(table).select(columns).order("id").limit(250);
    const { data, error } = await (cursor ? page.gt("id", cursor) : page);
    if (error) return { data: rows, error };
    if (!data?.length) return { data: rows, error: null };
    const records = data as unknown as typeof rows;
    const lastId = records.at(-1)?.id;
    if (typeof lastId !== "string" || lastId === cursor) {
      return { data: rows, error: new Error("Report pagination did not advance") };
    }
    rows.push(...records);
    cursor = lastId;
  }
}
const[projects,customers,tasks,visits,expenses,opportunities,quotations,tenders,movements,materials]=await Promise.all([readSource("projects", "id,name,project_code,status,start_date,end_date,estimated_cost,created_at"),readSource("customers", "id,name,company_name,created_at"),readSource("tasks", "id,title,status,due_date,project_id,created_at"),readSource("site_visits", "id,visit_date,project_id,observations,work_completed,issues"),readSource("expenses", "id,expense_date,description,category,amount,project_id"),sales ? readSource("sales_opportunities", "id,opportunity_number,title,stage,estimated_value,expected_close_date,created_at") : skipped,quotationsEnabled ? readSource("quotations", "id,quotation_number,title,status,grand_total,valid_until,created_at") : skipped,tendersEnabled ? readSource("tenders", "id,tender_number,title,status,quoted_amount,submission_deadline,issuing_organization") : skipped,inventory ? readSource("stock_transactions", "id,material_id,movement_type,quantity_delta,unit_cost,occurred_at,notes") : skipped,inventory ? readSource("materials", "id,material_code,name,unit") : skipped]);const rows:ReportRow[]=[];const add=(r:ReportRow)=>rows.push(r);for(const x of projects.data??[])add({id:x.id,report:"Projects",date:x.start_date||x.created_at?.slice(0,10)||"",title:x.name,category:x.project_code||"",status:x.status||"",amount:Number(x.estimated_cost)||0,detail:x.end_date?`Ends ${x.end_date}`:""});for(const x of customers.data??[])add({id:x.id,report:"Customers",date:x.created_at?.slice(0,10)||"",title:x.name,category:x.company_name||"",status:"Active",amount:null,detail:"Customer record"});for(const x of tasks.data??[])add({id:x.id,report:"Tasks",date:x.due_date||x.created_at?.slice(0,10)||"",title:x.title,category:"Task",status:x.status||"",amount:null,detail:x.project_id||""});for(const x of visits.data??[])add({id:x.id,report:"Site Visits",date:x.visit_date?.slice(0,10)||"",title:x.work_completed||"Site visit",category:"Site visit",status:x.issues?"Issues recorded":"Completed",amount:null,detail:x.observations||x.issues||""});for(const x of expenses.data??[])add({id:x.id,report:"Expenses",date:x.expense_date||"",title:x.description,category:x.category||"",status:"Recorded",amount:Number(x.amount)||0,detail:x.project_id||""});for(const x of opportunities.data??[])add({id:x.id,report:"Sales Opportunities",date:x.expected_close_date||x.created_at?.slice(0,10)||"",title:x.title,category:x.opportunity_number,status:x.stage,amount:Number(x.estimated_value)||0,detail:"Sales opportunity"});for(const x of quotations.data??[])add({id:x.id,report:"Quotations",date:x.valid_until||x.created_at?.slice(0,10)||"",title:x.title,category:x.quotation_number,status:x.status,amount:Number(x.grand_total)||0,detail:"Quotation"});for(const x of tenders.data??[])add({id:x.id,report:"Tenders",date:x.submission_deadline?.slice(0,10)||"",title:x.title,category:x.tender_number,status:x.status,amount:Number(x.quoted_amount)||0,detail:x.issuing_organization});const materialNames=new Map((materials.data??[]).map(x=>[x.id,`${x.material_code} — ${x.name} (${x.unit})`]));for(const x of movements.data??[])add({id:x.id,report:"Inventory",date:x.occurred_at?.slice(0,10)||"",title:materialNames.get(x.material_id)||"Material movement",category:x.movement_type,status:"Recorded",amount:Number(x.quantity_delta)*Number(x.unit_cost)||0,detail:[`${x.quantity_delta} units`,x.notes].filter(Boolean).join(" · ")});
const sourceErrors: Record<string, "pending" | "failed"> = {};
function recordError(report: string, ...errors: unknown[]) {
  if (errors.some(error => error && !absent(error))) sourceErrors[report] = "failed";
  else if (errors.some(absent)) sourceErrors[report] = "pending";
}
recordError("Projects", projects.error);
recordError("Customers", customers.error);
recordError("Tasks", tasks.error);
recordError("Site Visits", visits.error);
recordError("Expenses", expenses.error);
recordError("Sales Opportunities", opportunities.error);
recordError("Quotations", quotations.error);
recordError("Tenders", tenders.error);
recordError("Inventory", movements.error, materials.error);
return <ReportCenter rows={rows} sourceErrors={sourceErrors} reportTypes={reportTypes} canExport={!isDeferredReleasePermission("reports:export") && hasPermission(roles,"reports:export")} />;
}
