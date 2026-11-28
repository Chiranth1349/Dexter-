type Line = { quantity: number; unit_price: number };

export function estimateQuotationTotals(lines: readonly Line[], taxRate: number) {
  // The editor accepts three quantity decimals, two price decimals and four
  // tax-rate decimals. Mirror the database's per-line and tax rounding.
  const scaled = (value: number, factor: number) => {
    const integer = Math.round(value * factor);
    return BigInt(Number.isSafeInteger(integer) && integer >= 0 ? integer : 0);
  };
  const subtotal = lines.reduce((sum, line) => {
    const product = scaled(line.quantity, 1000) * scaled(line.unit_price, 100);
    return sum + (product + BigInt(500)) / BigInt(1000);
  }, BigInt(0));
  const tax = (subtotal * scaled(taxRate, 10000) + BigInt(500000)) / BigInt(1000000);
  return { subtotal: Number(subtotal) / 100, total: Number(subtotal + tax) / 100 };
}
