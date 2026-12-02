const numberOrNull = value => value === "" || value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value);
const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateVerifiedInvoice(row = {}, manual = {}) {
  const pick = (key, fallbackKey, fallback = null) => numberOrNull(manual[key]) ?? numberOrNull(row[fallbackKey]) ?? fallback;
  const result = {};
  const base = pick("precioBaseComision", "precioBaseExcel");
  const cost = pick("costoComision", "costo");
  if (base !== null) {
    const net = base + pick("notasCreditoComision", "notasCredito", 0) + pick("descuentoComision", "descuentoComisionOrigen", 0) + pick("subvencionComision", "subvencion", 0);
    result.calcTotalVentaNeta = roundMoney(net);
    if (cost !== null) {
      const gross = net - cost;
      result.calcUtilidadBrutaExcel = roundMoney(gross);
      const lessExpenses = gross - pick("gastosPrevias", "gastosPrevias", 0) - pick("gastosTraslados", "gastosTraslados", 0) - pick("costoAccesorios", "costoAccesoriosOrigen", 0);
      result.calcUtilidadMenosGastos = roundMoney(lessExpenses);
      const commissionUtility = lessExpenses - pick("interesesPlanPiso", "interesesPlanPiso", 0);
      result.calcUtilidadParaComision = roundMoney(commissionUtility);
      const percentage = numberOrNull(manual.pctComisionUb);
      if (percentage !== null) result.calcComisionUtilidadBruta = roundMoney(commissionUtility * percentage / 100);
    }
  }
  const financed = numberOrNull(manual.valorFinanciado);
  const financedPercentage = numberOrNull(manual.pctComsValorFinanciado);
  if (financed !== null && financedPercentage !== null) result.calcComsValorFinanciado = roundMoney(financed * financedPercentage / 100);
  const tradeIns = numberOrNull(manual.tomaUnidades);
  if (Number.isInteger(tradeIns) && tradeIns >= 0) result.calcComsTomaUsadas = tradeIns ? 2500 + (tradeIns - 1) * 250 : 0;
  return result;
}
