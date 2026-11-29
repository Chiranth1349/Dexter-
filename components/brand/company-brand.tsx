import Image from "next/image";

export const COMPANY_NAME = "Gridline Technologies";
export const APPLICATION_NAME = "Gridline Technologies — Infra Partner";
export const COMPANY_LOGO_SRC = "/brand/gridline-technologies-symbol.png";

export function CompanySymbol({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <Image src={COMPANY_LOGO_SRC} alt="" width={size} height={size} priority className={`shrink-0 object-contain ${className}`} />;
}

export function CompanyBrand({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return <span className={`flex min-w-0 items-center gap-2 ${className}`} aria-label={`${COMPANY_NAME}, Infra Partner`}>
    <CompanySymbol size={compact ? 42 : 40} />
    {!compact && <span className="min-w-0 leading-tight">
      <span className="block whitespace-nowrap text-sm font-bold tracking-tight text-slate-900">Gridline Technologies</span>
      <span className="block text-right text-[10px] font-semibold italic tracking-wide text-red-600">Infra Partner</span>
    </span>}
  </span>;
}
