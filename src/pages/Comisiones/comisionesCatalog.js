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
];

// Catálogo frontend de 90 campos de captura. Las tasas y reglas permanecen vacías/configurables.
export const manualColumns = [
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

export const calculatedColumns = [
  column("calcComisionBase", "Comisión base calculada", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcComisionAccesorios", "Comisión por accesorios", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcGarantias", "Comisiones garantías", "Comisiones por concepto", "calculated", { format: "money" }),
  column("calcComisionBruta", "Comisión bruta", "Liquidación y comentarios", "calculated", { format: "money" }),
  column("calcAjustes", "Ajustes totales", "Liquidación y comentarios", "calculated", { format: "money" }),
  column("calcComisionNeta", "Comisión neta", "Liquidación y comentarios", "calculated", { format: "money" }),
];

export const categoryOrder = ["Datos comerciales", "Vehículo", "Fechas y seguimiento", "Facturación y pagos", "Impuestos y utilidad", "Incentivos financieros", "Financiamiento y bonificaciones", "Bases y porcentajes", "Comisiones por concepto", "Garantías y accesorios", "Bonos y tomas", "Liquidación y comentarios"];
export const commissionColumns = [...automaticColumns, ...manualColumns, ...calculatedColumns].sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category));

export const defaultManualValues = {
  base: 3, incentivo: 2500, tipoFin: "Crédito", financiera: "Volkswagen Financial Services", incentivoFin: 1200,
  accesorios: 18500, pctAccesorios: 4, seguro: "Sí", incentivoSeguro: 1600, garantia: 900, longDrive: 650,
  sap: 0, adicionales: 350, bono: 1800, bonificaciones: 0, positivo: 500, negativo: 0, provisiones: 850,
  comentarios: "", comentario2: "", libre: "", vacio: "", observaciones: "",
};
