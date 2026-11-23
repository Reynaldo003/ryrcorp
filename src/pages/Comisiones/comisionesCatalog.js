const column = (key, label, category, source = "automatic", options = {}) => ({ key, label, category, source, ...options });

export const automaticColumns = [
  column("vendedor", "Asesor", "Datos comerciales", "automatic", { locked: true }),
  column("factura", "Factura", "Datos comerciales"), column("cliente", "Cliente", "Datos comerciales"),
  column("agencia", "Agencia", "Datos comerciales"), column("canal", "Canal", "Datos comerciales"),
  column("codigoPago", "Código de pago", "Datos comerciales"), column("numeroInventario", "N.º inventario", "Datos comerciales"),
  column("tipoUnidad", "Tipo de unidad", "Datos comerciales"), column("totalUnidades", "Total unidades", "Datos comerciales"),
  column("modelo", "Modelo", "Vehículo"), column("version", "Versión", "Vehículo"), column("vin", "VIN", "Vehículo"), column("anioModelo", "Año modelo", "Vehículo"),
  column("fechaCompra", "Fecha compra", "Fechas y seguimiento"), column("fechaLlegada", "Fecha llegada", "Fechas y seguimiento"),
  column("fechaVenta", "Fecha venta", "Fechas y seguimiento"), column("fechaFactura", "Fecha factura", "Fechas y seguimiento"),
  column("fechaEntrega", "Fecha entrega", "Fechas y seguimiento"), column("anioFactura", "Año factura", "Fechas y seguimiento"),
  column("mes", "Mes", "Fechas y seguimiento"), column("diasInventario", "Días inventario", "Fechas y seguimiento"),
  column("speedFisica", "Speed of Sales c/unidad", "Fechas y seguimiento"), column("speedSinFisica", "Speed of Sales s/unidad", "Fechas y seguimiento"),
  column("eternizacion", "Eternización", "Fechas y seguimiento"),
  column("valorFactura", "Valor factura", "Facturación y pagos", "automatic", { format: "money" }),
  column("pagos", "Pagos", "Facturación y pagos", "automatic", { format: "money" }),
  column("saldoPendiente", "Saldo pendiente", "Facturación y pagos", "automatic", { format: "money" }),
  column("precioBase", "Precio base", "Facturación y pagos", "automatic", { format: "money" }),
  column("notasCredito", "Notas de crédito", "Facturación y pagos", "automatic", { format: "money" }),
  column("descuento", "Descuento / bonificación", "Facturación y pagos", "automatic", { format: "money" }),
  column("subvencion", "Subvención", "Facturación y pagos", "automatic", { format: "money" }),
  column("totalVentaNeta", "Total venta neta", "Facturación y pagos", "automatic", { format: "money" }),
  column("iva", "IVA", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("isan", "ISAN", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("valorNeto", "Valor neto", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("costo", "Valor compra / costo", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("utilidadBruta", "Utilidad bruta", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("margen", "% margen", "Impuestos y utilidad", "automatic", { format: "percent" }),
  column("pvei", "PVEI factura", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("serieFactura", "Serie factura", "Datos comerciales"), column("folioFactura", "Folio factura", "Datos comerciales"),
  column("claveVehiculo", "Clave vehículo", "Vehículo"), column("nrEstoque", "Nr Estoque", "Vehículo"),
  column("precioBaseExcel", "Precio base Excel", "Facturación y pagos", "automatic", { format: "money" }),
  column("descuentoComisionOrigen", "Descuento origen (con signo)", "Facturación y pagos", "automatic", { format: "money" }),
  column("costoAccesoriosOrigen", "Costo accesorios origen", "Impuestos y utilidad", "automatic", { format: "money" }),
  column("numeroContrato", "Contrato origen", "Datos comerciales"),
];

// Catálogo frontend de 90 campos de captura. Las tasas y reglas permanecen vacías/configurables.
const legacyManualColumns = [
  ...[
    ["incentivo", "Incentivo individual"], ["incentivoFin", "Incentivo financiero"], ["bonoFinanciera", "Bono financiera"],
    ["incentivoSeguro", "Incentivo seguro"], ["incentivoCredito", "Incentivo crédito"], ["incentivoContado", "Incentivo contado"],
    ["incentivoArrendamiento", "Incentivo arrendamiento"], ["incentivoBanco", "Incentivo banco"], ["incentivoMarca", "Incentivo marca"],
    ["incentivoEspecial", "Incentivo especial"],
  ].map(([key, label]) => column(key, label, "Incentivos financieros", "manual", { format: "money" })),
  ...[
    ["tipoFin", "Tipo de financiamiento"], ["financiera", "Financiera"], ["plazoFinanciamiento", "Plazo"], ["tasaFinanciamiento", "Tasa"],
    ["enganche", "Enganche"], ["montoFinanciado", "Monto financiado"], ["bonoFinanciamiento", "Bono financiamiento"],
    ["bonificacionFinanciera", "Bonificación financiera"], ["apoyoTasa", "Apoyo de tasa"], ["subsidioFinanciero", "Subsidio financiero"],
    ["factorFinanciero", "Factor financiero"], ["comisionApertura", "Comisión por apertura"], ["programaFinanciero", "Programa financiero"],
    ["folioAutorizacion", "Folio de autorización"],
  ].map(([key, label]) => column(key, label, "Financiamiento y bonificaciones", "manual")),
  ...[
    ["base", "Porcentaje comisión base"], ["baseComision", "Base de comisión"], ["baseAccesorios", "Base accesorios"],
    ["pctAccesorios", "Porcentaje accesorios"], ["baseSeguro", "Base seguro"], ["porcentajeSeguro", "Porcentaje seguro"],
    ["baseGarantia", "Base garantía"], ["porcentajeGarantia", "Porcentaje garantía"], ["baseLongDrive", "Base Long Drive"],
    ["porcentajeLongDrive", "Porcentaje Long Drive"], ["baseSAP", "Base SAP"], ["porcentajeSAP", "Porcentaje SAP"],
    ["porcentajeRentabilidad", "Porcentaje rentabilidad"], ["porcentajeComs", "% coms"],
  ].map(([key, label]) => column(key, label, "Bases y porcentajes", "manual")),
  ...[
    ["capturaComisionBase", "Comisión base capturada"], ["capturaComisionFin", "Comisión financiamiento capturada"],
    ["capturaComisionAccesorios", "Comisión accesorios capturada"], ["capturaComisionSeguro", "Comisión seguro capturada"],
    ["capturaComisionGarantia", "Comisión garantía capturada"], ["capturaComisionLongDrive", "Comisión Long Drive capturada"],
    ["capturaComisionSAP", "Comisión SAP capturada"], ["capturaComisionToma", "Comisión toma capturada"],
    ["comisionPiso", "Comisión piso"], ["comisionDigital", "Comisión digital"], ["comisionFlotilla", "Comisión flotilla"],
    ["comisionSeminuevo", "Comisión seminuevo"], ["comisionSeguroVida", "Comisión seguro de vida"],
    ["comisionMantenimiento", "Comisión mantenimiento"], ["comisionAdicional1", "Comisión adicional 1"],
    ["comisionAdicional2", "Comisión adicional 2"], ["comisionAdicional3", "Comisión adicional 3"], ["comisionAdicional4", "Comisión adicional 4"],
  ].map(([key, label]) => column(key, label, "Comisiones por concepto", "manual", { format: "money" })),
  ...[
    ["seguro", "Seguro contratado"], ["importeSeguro", "Importe seguro"], ["garantia", "Garantía extendida"],
    ["importeGarantia", "Importe garantía"], ["longDrive", "Long Drive"], ["importeLongDrive", "Importe Long Drive"],
    ["sap", "SAP"], ["importeSAP", "Importe SAP"], ["accesorios", "Importe accesorios"],
    ["importeAccesoriosFacturados", "Accesorios facturados"], ["adicionales", "Accesorios adicionales"],
    ["importeAdicionales", "Importe adicionales"], ["paqueteAccesorios", "Paquete de accesorios"], ["proveedorAccesorios", "Proveedor accesorios"],
  ].map(([key, label]) => column(key, label, "Garantías y accesorios", "manual", { format: key.toLowerCase().includes("importe") || ["garantia", "longDrive", "sap", "accesorios", "adicionales"].includes(key) ? "money" : undefined })),
  ...[
    ["bono", "Bono comercial"], ["bonificaciones", "Bonificaciones adicionales"], ["positivo", "Ajuste positivo"],
    ["negativo", "Ajuste negativo"], ["tomaCuenta", "Toma a cuenta"], ["valorToma", "Valor toma"],
    ["bonoToma", "Bono toma"], ["diferenciaToma", "Diferencia toma"], ["apoyoComercial", "Apoyo comercial"], ["bonoVolumen", "Bono volumen"],
  ].map(([key, label]) => column(key, label, "Bonos y tomas", "manual", { format: "money" })),
  ...[
    ["provisiones", "Provisiones"], ["retencion", "Retención"], ["deduccion", "Deducción"], ["anticipo", "Anticipo"],
    ["fechaLiquidacion", "Fecha liquidación"], ["estatusLiquidacion", "Estatus liquidación"], ["libre", "LIBRE"], ["vacio", "VACIO"],
    ["comentarios", "COMENTARIOS"], ["comentario2", "COMENTARIO 2"],
  ].map(([key, label]) => column(key, label, "Liquidación y comentarios", "manual", { format: ["provisiones", "retencion", "deduccion", "anticipo"].includes(key) ? "money" : undefined })),
];

const excelManualColumns = [
  column("canalSecundario", "CANAL", "Datos comerciales", "manual"),
  ...[
    ["precioBaseComision", "Precio Base", "precioBaseExcel"], ["notasCreditoComision", "Notas de crédito", "notasCredito"],
    ["descuentoComision", "Descuento/Bonificación", "descuentoComisionOrigen"], ["subvencionComision", "Subvención", "subvencion"],
    ["costoComision", "Valor Compra/costo", "costo"], ["gastosPrevias", "Previas o Internas/traslados"],
    ["gastosTraslados", "Gastos de traslados"], ["costoAccesorios", "Costo Accesorios", "costoAccesoriosOrigen"],
    ["incentivoFinancieraExcel", "Incentivo Financiera"], ["incentivoBancomer", "Incentivo Bancomer"],
    ["incentivoBanorte", "Incentivo Banorte"], ["interesesPlanPiso", "Intereses PLAN PISO"],
    ["montoFinanciar", "MONTO A FINANCIAR"], ["precioFacturaLista", "PRECIO FACTURA LISTA"],
    ["importeDescuentoOtorgado", "IMPORTE DESCUENTO OTORGADO CON IVA"], ["precioFinalVenta", "PRECIO FINAL VENTA"],
    ["primerPagoBonif", "1ER PAGO BONIF"], ["segundoPagoBonifPrecioFinanc", "2DO PAGO BONIF PRECIO FINANC"],
    ["otrosBonosExcel", "OTROS BONOS"], ["impulsoTomas", "IMPULSO TOMAS"], ["ventaAccesoriosExcel", "VTA ACC"],
    ["utilidadBrutaAccesorios", "UB ACC"], ["udiSeguro", "UDI SEGURO"], ["comsAfasa", "COMS. AFASA"],
    ["valorFinanciado", "VALOR FINANCIADO"], ["ventaGarantiaExtendida", "VTA GTIA EXT"],
    ["longDriveVenta", "LONG DRIVE"], ["gapVenta", "GAP"], ["acc3800Unidad", "ACC. $3,800 X UD"],
    ["ventaGarantiaExtendida2", "VTA GARANTÍA EXTENDIDA"], ["utilidadBrutaGarantia", "UB GTIA EXT."],
    ["comsVentaGarantia", "COMS. X VTA GTIA EXTENDIDA"], ["comsVentaLongDrive", "COMS. X VTA LONG DRIVE"],
    ["comsVentaGap", "COMS X VTA GAP"], ["bonosUnidades", "BONOS A LAS UNIDADES"],
    ["comsTomasDebajoMedia", "COMS. DE TOMAS POR DEBAJO DE LA MEDIA"], ["libreDescuentoCortesia", "LIBRE DESCUENTO CORTESÍA"],
    ["provisionListaRoja", "Provisión lista Roja"],
  ].map(([key, label, fallbackKey]) => column(key, label, "Excel comisiones", "manual", { format: "money", fallbackKey })),
  ...[
    ["fechaPagoIncentivoFinanciero", "Fecha de pago Incentivo Financiero"], ["fechaPagoIncentivoBancomer", "Fecha de pago incentivo Bancomer"],
    ["fechaPagoIncentivoBanorte", "Fecha de pago incentivo Banorte"],
  ].map(([key, label]) => column(key, label, "Excel comisiones", "manual", { inputType: "date" })),
  ...[
    ["nombreProveedor", "Nombre Proveedor"], ["serieFacturaCompra", "Serie Factura de Compra"], ["numeroFacturaCompra", "Número Factura de Compra"],
    ["folioAmda", "FOLIO AMDA"], ["contratoCapturado", "CONTRATO"], ["tipoBonificacionCobrar", "TIPO DE BONIFICACIÓN A COBRAR"],
    ["statusBonif", "STATUS BONIF"], ["premiumCredit", "PREMIUM CREDIT"], ["libreExcel1", "LIBRE (1)"],
    ["libreExcel2", "LIBRE (2)"], ["libreExcel3", "LIBRE (3)"], ["vacio1", "VACIO 1"], ["vacio2", "VACIO 2"],
    ["vacio3", "VACIO 3"], ["accionVentaComentarios", "Acción de Venta Comentarios"],
  ].map(([key, label]) => column(key, label, "Excel comisiones", "manual")),
  ...[
    ["baseExcel", "BASE"], ["vwfsPct", "VWFS"], ["vwlVwyaPct", "VWL | VWYA"], ["longDrivePct", "LONG DRIVE"],
    ["gtiaExtPct", "GTIA EXT"], ["accTresMilPct", "ACC 3 MIL X AUTO"], ["totalPctComsIndividual", "TOTAL % DE COMS INDIVID"],
    ["totalPctComsAcumulacion", "TOTAL % DE COMS ACUMULACIÓN"], ["pctBaseIndividualAcumDirecto", "% BASE + INDIVIDUAL + ACUMULACIÓN DIRECTO"],
    ["pctBaseIndividualAcumBeneficio", "% BASE + INDIVIDUAL + ACUMULACIÓN CON BENEFICIO"], ["difVsTope", "DIF VS TOPE"],
    ["eternizacionComisionPct", "ETERNIZACIÓN (comisión)"], ["pctComisionUb", "% DE COMISIÓN DE UB"],
    ["porcentajeIntermedio1", "0.00% (intermedio 1)"], ["porcentajeIntermedio2", "0.00% (intermedio 2)"],
    ["porcentajeIntermedio3", "0.00% (intermedio 3)"], ["refExcel1", "Referencia inválida Excel 1 (#REF!)"],
    ["refExcel2", "Referencia inválida Excel 2 (#REF!)"], ["pctComsAccesorios", "% coms (accesorios)"],
    ["pctComsUdi", "% coms (UDI)"], ["pctComsValorFinanciado", "% coms (valor financiado)"],
  ].map(([key, label]) => column(key, label, "Excel comisiones", "manual", { format: "percent" })),
  column("tomaUnidades", "TOMA DE UNIDADES", "Excel comisiones", "manual", { format: "integer", inputType: "number" }),
];

export const manualColumns = [...legacyManualColumns, ...excelManualColumns];

const legacyCalculatedColumns = [
  column("calcComisionBase", "Comisión base calculada", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcComisionAccesorios", "Comisión por accesorios", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcGarantias", "Comisiones garantías", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcComisionBruta", "Comisión bruta", "Liquidación y comentarios", "calculated", { format: "money" }),
  column("calcAjustes", "Ajustes totales", "Liquidación y comentarios", "calculated", { format: "money" }),
  column("calcComisionNeta", "Comisión neta", "Liquidación y comentarios", "calculated", { format: "money" }),
];

const verifiedCalculatedColumns = [
  column("calcTotalVentaNeta", "Total venta neta verificada", "Excel comisiones", "calculated", { format: "money" }),
  column("calcUtilidadBrutaExcel", "Utilidad Bruta verificada", "Excel comisiones", "calculated", { format: "money" }),
  column("calcUtilidadMenosGastos", "Total utilidad menos gastos de ventas", "Excel comisiones", "calculated", { format: "money" }),
  column("calcUtilidadBrutaMasIncentivos", "Utilidad bruta más Incentivos", "Excel comisiones", "calculated", { format: "money" }),
  column("calcUtilidadParaComision", "Utilidad Para Comisión", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComisionUtilidadBruta", "COMISIÓN DE UTILIDAD BRUTA", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComsVentaAccesorios", "COMS. X VTA ACCESORIOS", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComsUdi", "COMS DE LA UDI", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComisionValorFinanciado", "COMS. AGENCIA DE VALOR FINANCIADO", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComsValorFinanciado", "COMS DE VALOR FINANCIADO", "Excel comisiones", "calculated", { format: "money" }),
  column("calcComsTomaUsadas", "COMS TOMA USADAS", "Excel comisiones", "calculated", { format: "money" }),
  column("totalComisionesFinal", "TOTAL DE COMISIONES", "Excel comisiones", "calculated", { format: "money" }),
  column("comisionAsesorDigitalFinal", "Comisión Asesor Digital guardada", "Excel comisiones", "calculated", { format: "money" }),
  column("provisionListaRojaFinal", "Provisión lista Roja guardada", "Excel comisiones", "calculated", { format: "money" }),
  column("netoComisionesFinal", "NETO DE COMISIONES", "Excel comisiones", "calculated", { format: "money" }),
];

export const calculatedColumns = [...legacyCalculatedColumns, ...verifiedCalculatedColumns];

export const categoryOrder = ["Datos comerciales", "Vehículo", "Fechas y seguimiento", "Facturación y pagos", "Impuestos y utilidad", "Incentivos financieros", "Financiamiento y bonificaciones", "Bases y porcentajes", "Comisiones por concepto", "Garantías y accesorios", "Bonos y tomas", "Liquidación y comentarios", "Excel comisiones"];
export const commissionColumns = [...automaticColumns, ...manualColumns, ...calculatedColumns].sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category));

export const invoiceSectionKeys = [
  ["Asesor, cliente y vehículo", ["vendedor", "cliente", "modelo", "version", "vin", "anioModelo", "fechaCompra", "fechaLlegada", "fechaVenta", "anioFactura", "mes", "fechaEntrega", "speedFisica", "speedSinFisica", "diasInventario", "totalUnidades", "tipoUnidad", "nrEstoque", "pvei", "eternizacion", "canal", "canalSecundario", "codigoPago"]],
  ["Facturación y rentabilidad", ["valorFactura", "pagos", "saldoPendiente", "iva", "isan", "valorNeto", "precioBaseComision", "notasCreditoComision", "descuentoComision", "subvencionComision", "calcTotalVentaNeta", "costoComision", "calcUtilidadBrutaExcel", "margen", "gastosPrevias", "gastosTraslados", "costoAccesorios", "calcUtilidadMenosGastos", "incentivoFinancieraExcel", "fechaPagoIncentivoFinanciero", "incentivoBancomer", "fechaPagoIncentivoBancomer", "incentivoBanorte", "fechaPagoIncentivoBanorte", "interesesPlanPiso", "calcUtilidadBrutaMasIncentivos", "calcUtilidadParaComision"]],
  ["Información comercial y bonificaciones", ["claveVehiculo", "nombreProveedor", "serieFacturaCompra", "numeroFacturaCompra", "montoFinanciar", "folioAmda", "contratoCapturado", "precioFacturaLista", "importeDescuentoOtorgado", "precioFinalVenta", "tipoBonificacionCobrar", "statusBonif", "primerPagoBonif", "segundoPagoBonifPrecioFinanc", "premiumCredit"]],
  ["Porcentajes y conceptos de comisión", ["otrosBonosExcel", "baseExcel", "vwfsPct", "vwlVwyaPct", "libreExcel1", "longDrivePct", "gtiaExtPct", "libreExcel2", "accTresMilPct", "libreExcel3", "totalPctComsIndividual", "totalPctComsAcumulacion", "pctBaseIndividualAcumDirecto", "pctBaseIndividualAcumBeneficio", "difVsTope", "eternizacionComisionPct", "impulsoTomas", "pctComisionUb", "porcentajeIntermedio1", "refExcel1", "vacio1", "porcentajeIntermedio2", "refExcel2", "vacio2", "porcentajeIntermedio3", "vacio3"]],
  ["Comisiones individuales y adicionales", ["calcComisionUtilidadBruta", "ventaAccesoriosExcel", "utilidadBrutaAccesorios", "pctComsAccesorios", "calcComsVentaAccesorios", "udiSeguro", "pctComsUdi", "calcComsUdi", "comsAfasa", "valorFinanciado", "calcComisionValorFinanciado", "ventaGarantiaExtendida", "longDriveVenta", "gapVenta", "acc3800Unidad", "pctComsValorFinanciado", "calcComsValorFinanciado", "ventaGarantiaExtendida2", "utilidadBrutaGarantia", "comsVentaGarantia", "comsVentaLongDrive", "comsVentaGap", "bonosUnidades", "tomaUnidades", "calcComsTomaUsadas", "comsTomasDebajoMedia", "libreDescuentoCortesia"]],
  ["Resultado final y seguimiento", ["totalComisionesFinal", "comisionDigital", "provisionListaRoja", "netoComisionesFinal", "fechaLiquidacion", "comentarios", "comentario2", "accionVentaComentarios"]],
];

export const invoiceLabelOverrides = {
  modelo: "Nombre Modelo", anioFactura: "AÑO DE FACTURA", tipoUnidad: "TIPO UNIDAD",
  speedFisica: "Speed of sales UNIDAD FÍSICA A LA FACTURACIÓN",
  speedSinFisica: "Speed of sales SIN UNIDAD FÍSICA A LA FACTURACIÓN",
  margen: "% Marg", codigoPago: "Cod Pago", canal: "Canal",
};

export const defaultManualValues = {
  base: 3, incentivo: 2500, tipoFin: "Crédito", financiera: "Volkswagen Financial Services", incentivoFin: 1200,
  accesorios: 18500, pctAccesorios: 4, seguro: "Sí", incentivoSeguro: 1600, garantia: 900, longDrive: 650,
  sap: 0, adicionales: 350, bono: 1800, bonificaciones: 0, positivo: 500, negativo: 0, provisiones: 850,
  comentarios: "", comentario2: "", libre: "", vacio: "", observaciones: "",
};

export function normalizeManualValues(values = {}) {
  const normalized = { ...(values || {}) };
  if (!("plazoFinanciamiento" in normalized) && "plazoFinanciamito" in normalized) {
    normalized.plazoFinanciamiento = normalized.plazoFinanciamito;
  }
  delete normalized.plazoFinanciamito;
  return normalized;
}
