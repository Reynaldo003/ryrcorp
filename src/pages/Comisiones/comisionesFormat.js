export const formatCommissionCell = (value, format) => {
  if (value === "" || value === null || value === undefined) return "—";
  if (format === "money") return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(value) || 0);
  if (format === "percent") return `${value}%`;
  return String(value);
};
