export const asesoresDemo = [
  { id: 1, nombre: "Mariana Torres", iniciales: "MT", agencia: "Volkswagen Morelia", operaciones: 8, ventas: 4698000, utilidad: 512400, comision: 68420, estado: "Al corriente" },
  { id: 2, nombre: "Ricardo Salgado", iniciales: "RS", agencia: "Volkswagen Uruapan", operaciones: 6, ventas: 3584000, utilidad: 388900, comision: 49280, estado: "2 pendientes" },
  { id: 3, nombre: "Andrea Medina", iniciales: "AM", agencia: "Volkswagen Morelia", operaciones: 5, ventas: 3021000, utilidad: 341200, comision: 43760, estado: "1 pendiente" },
  { id: 4, nombre: "Luis Herrera", iniciales: "LH", agencia: "Volkswagen Zitácuaro", operaciones: 4, ventas: 2188000, utilidad: 226500, comision: 31520, estado: "Al corriente" },
];

const baseDetalle = {
  vendedor: "Mariana Torres", agencia: "Volkswagen Morelia", anioModelo: "2026", fechaCompra: "04 sep 2026",
  fechaLlegada: "18 sep 2026", fechaVenta: "06 nov 2026", fechaFactura: "08 nov 2026", fechaEntrega: "12 nov 2026",
  numeroInventario: "VN-26-1842", tipoUnidad: "Nueva", canal: "Piso", codigoPago: "CONT-01", pagos: 734990,
  saldoPendiente: 0, iva: 101378, isan: 14320, valorNeto: 619292, precioBase: 689990, notasCredito: 0,
  descuento: 45000, subvencion: 0, totalVentaNeta: 734990, costo: 645220, anioFactura: "2026", mes: "Noviembre",
  diasInventario: 51, speedFisica: "1.4 u/mes", speedSinFisica: "1.8 u/mes", pvei: 779990, eternizacion: "No", totalUnidades: 1,
};

export const operacionesDemo = [
  { id: 101, asesorId: 1, factura: "VW-045821", cliente: "Alejandro Ramos", modelo: "Tiguan", version: "R-Line 2.0 TSI", vin: "3VV4B7AX6TM041287", fecha: "08 nov 2026", valor: 734990, utilidad: 89770, margen: 12.21, estado: "Borrador", detalle: { ...baseDetalle, cliente: "Alejandro Ramos", modelo: "Tiguan", version: "R-Line 2.0 TSI", vin: "3VV4B7AX6TM041287", numeroFactura: "VW-045821", valorFactura: 734990, utilidadBruta: 89770 } },
  { id: 102, asesorId: 1, factura: "VW-045796", cliente: "Constructora Malva", modelo: "Taos", version: "Highline 1.4 TSI", vin: "3VV2B7AX9TM038115", fecha: "05 nov 2026", valor: 639990, utilidad: 71340, margen: 11.15, estado: "Sin calcular", detalle: { ...baseDetalle, cliente: "Constructora Malva", modelo: "Taos", version: "Highline 1.4 TSI", vin: "3VV2B7AX9TM038115", numeroFactura: "VW-045796", valorFactura: 639990, pagos: 500000, saldoPendiente: 139990, totalVentaNeta: 639990, costo: 568650, utilidadBruta: 71340 } },
  { id: 103, asesorId: 1, factura: "VW-045744", cliente: "Lucía Figueroa", modelo: "Jetta", version: "Comfortline", vin: "3VWDP6BU8TM025410", fecha: "29 oct 2026", valor: 489990, utilidad: 52180, margen: 10.65, estado: "Calculada", detalle: { ...baseDetalle, cliente: "Lucía Figueroa", modelo: "Jetta", version: "Comfortline", vin: "3VWDP6BU8TM025410", numeroFactura: "VW-045744", valorFactura: 489990, pagos: 489990, totalVentaNeta: 489990, costo: 437810, utilidadBruta: 52180 } },
  { id: 104, asesorId: 1, factura: "VW-045701", cliente: "Daniel Ortega", modelo: "Virtus", version: "Highline", vin: "MEX5E2607TT018822", fecha: "24 oct 2026", valor: 429990, utilidad: 47800, margen: 11.12, estado: "Guardada", detalle: { ...baseDetalle, cliente: "Daniel Ortega", modelo: "Virtus", version: "Highline", vin: "MEX5E2607TT018822", numeroFactura: "VW-045701", valorFactura: 429990, pagos: 429990, totalVentaNeta: 429990, costo: 382190, utilidadBruta: 47800 } },
  { id: 201, asesorId: 2, factura: "VW-045808", cliente: "Servicios Arce", modelo: "Nivus", version: "Highline", vin: "9BWAL5CH1TP021459", fecha: "06 nov 2026", valor: 524990, utilidad: 64800, margen: 12.34, estado: "Pendiente de revisión", detalle: { ...baseDetalle, vendedor: "Ricardo Salgado", agencia: "Volkswagen Uruapan", cliente: "Servicios Arce", modelo: "Nivus", version: "Highline", vin: "9BWAL5CH1TP021459", numeroFactura: "VW-045808", valorFactura: 524990, pagos: 524990, totalVentaNeta: 524990, costo: 460190, utilidadBruta: 64800 } },
  { id: 301, asesorId: 3, factura: "VW-045790", cliente: "Fernanda Solís", modelo: "T-Cross", version: "Comfortline", vin: "9BWBH6BF7TP012905", fecha: "03 nov 2026", valor: 499990, utilidad: 58300, margen: 11.66, estado: "Sin calcular", detalle: { ...baseDetalle, vendedor: "Andrea Medina", cliente: "Fernanda Solís", modelo: "T-Cross", version: "Comfortline", vin: "9BWBH6BF7TP012905", numeroFactura: "VW-045790", valorFactura: 499990, pagos: 499990, totalVentaNeta: 499990, costo: 441690, utilidadBruta: 58300 } },
];

export const detalleSecciones = [
  ["Información del vehículo", [["Modelo", "modelo"], ["Versión", "version"], ["VIN", "vin"], ["Año modelo", "anioModelo"], ["Tipo de unidad", "tipoUnidad"], ["PVEI factura", "pvei"]]],
  ["Información del cliente y asesor", [["Cliente", "cliente"], ["Vendedor", "vendedor"], ["Agencia", "agencia"], ["Canal", "canal"], ["Código de pago", "codigoPago"]]],
  ["Fechas y tiempos de operación", [["Fecha de compra", "fechaCompra"], ["Fecha de llegada", "fechaLlegada"], ["Fecha de venta", "fechaVenta"], ["Fecha de factura", "fechaFactura"], ["Fecha de entrega", "fechaEntrega"], ["Días de inventario", "diasInventario"], ["Año de factura", "anioFactura"], ["Mes", "mes"]]],
  ["Inventario", [["Número de inventario", "numeroInventario"], ["Speed of Sales con unidad física", "speedFisica"], ["Speed of Sales sin unidad física", "speedSinFisica"], ["Eternización", "eternizacion"], ["Total unidades", "totalUnidades"]]],
  ["Información fiscal", [["Número de factura", "numeroFactura"], ["IVA", "iva"], ["ISAN", "isan"], ["Valor neto", "valorNeto"]]],
  ["Información financiera", [["Valor factura", "valorFactura"], ["Pagos", "pagos"], ["Saldo pendiente", "saldoPendiente"], ["Precio base", "precioBase"], ["Valor compra / costo", "costo"], ["Total venta neta", "totalVentaNeta"]]],
  ["Descuentos y bonificaciones", [["Notas de crédito", "notasCredito"], ["Descuento / bonificación", "descuento"], ["Subvención", "subvencion"]]],
  ["Utilidad y rentabilidad", [["Utilidad bruta", "utilidadBruta"], ["Margen", "margen"]]],
];
