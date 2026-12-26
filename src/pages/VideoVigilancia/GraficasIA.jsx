import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { BarChart3 } from "lucide-react";

const COLOR = "#131E5C";
const COLOR_SECUNDARIO = "#5477B8";
const TEXTO = "#515778";
const BORDE = "#E4E7F0";
const MAXIMA_PAUSA = 15000;
const MINUTO = 60000;

export const formatoNumero = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

export function formatoHora(timestamp, segundos = false) {
    if (timestamp === null || timestamp === undefined) return "—";

    return new Date(timestamp).toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
        ...(segundos ? { second: "2-digit" } : {}),
        hour12: false,
    });
}

function fechaHora(timestamp) {
    return new Date(timestamp).toLocaleString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

function promedio(valores) {
    return valores.length ? valores.reduce((total, valor) => total + valor, 0) / valores.length : null;
}

function redondear(valor) {
    return Math.round(valor * 10) / 10;
}

export function filtrarMuestras(muestras, minutos, ahora = Date.now()) {
    const limite = ahora - minutos * MINUTO;
    return muestras.filter(muestra => muestra.timestamp >= limite && muestra.timestamp <= ahora);
}

export function resumirMuestras(muestras) {
    if (!muestras.length) {
        return { promedio: null, pico: null, timestampPico: null, minimo: null, cantidad: 0 };
    }

    const mayor = muestras.reduce((pico, muestra) => muestra.personas > pico.personas ? muestra : pico);

    return {
        promedio: promedio(muestras.map(muestra => muestra.personas)),
        pico: mayor.personas,
        timestampPico: mayor.timestamp,
        minimo: Math.min(...muestras.map(muestra => muestra.personas)),
        cantidad: muestras.length,
    };
}

// Los porcentajes representan muestras válidas, no tiempo exacto de atención.
export function resumirZonas(muestras) {
    const acumuladas = new Map();
    let anterior = null;

    for (const muestra of muestras) {
        const intervaloValido = anterior && muestra.timestamp - anterior.timestamp <= MAXIMA_PAUSA;
        const zonasAnteriores = new Map((anterior?.zonas || []).map(zona => [zona.nombre, zona]));

        for (const zona of muestra.zonas) {
            if (!acumuladas.has(zona.nombre)) {
                acumuladas.set(zona.nombre, {
                    nombre: zona.nombre,
                    sumaPersonas: 0,
                    observaciones: 0,
                    ocupada: 0,
                    permanencia: 0,
                    intervalosValidos: 0,
                });
            }

            const resumen = acumuladas.get(zona.nombre);

            if (zona.personas !== null) {
                resumen.sumaPersonas += zona.personas;
                resumen.observaciones++;
                if (zona.personas > 0) resumen.ocupada++;
            }

            // Calculamos el incremento del contador acumulado, no la suma de sus totales.
            const zonaAnterior = zonasAnteriores.get(zona.nombre);
            const inicio = zonaAnterior?.permanencia_minutos;
            const final = zona.permanencia_minutos;

            if (intervaloValido && inicio !== null && inicio !== undefined && final !== null && final >= inicio) {
                resumen.permanencia += final - inicio;
                resumen.intervalosValidos++;
            }
        }

        anterior = muestra;
    }

    return [...acumuladas.values()].map(zona => ({
        nombre: zona.nombre,
        promedio: zona.observaciones ? redondear(zona.sumaPersonas / zona.observaciones) : null,
        ocupacion: zona.observaciones ? redondear(zona.ocupada / zona.observaciones * 100) : null,
        permanencia: zona.intervalosValidos ? redondear(zona.permanencia) : null,
        observaciones: zona.observaciones,
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
}

function elegirIntervalo(muestras) {
    const duracion = (muestras.at(-1)?.timestamp || 0) - (muestras[0]?.timestamp || 0);
    const intervalos = [1, 2, 5, 10, 15, 30, 60, 120];

    return (intervalos.find(minutos => duracion / (minutos * MINUTO) <= 23) || 120) * MINUTO;
}

function construirIntervalos(muestras) {
    if (!muestras.length) return { intervalos: [], datos: [], minutos: 1 };

    const intervalo = elegirIntervalo(muestras);
    const inicio = Math.floor(muestras[0].timestamp / intervalo) * intervalo;
    const fin = Math.floor(muestras.at(-1).timestamp / intervalo) * intervalo;
    const agrupados = new Map();

    for (let timestamp = inicio; timestamp <= fin; timestamp += intervalo) {
        agrupados.set(timestamp, []);
    }

    for (const muestra of muestras) {
        const clave = Math.floor(muestra.timestamp / intervalo) * intervalo;
        agrupados.get(clave)?.push(muestra);
    }

    const datos = [...agrupados.entries()].map(([timestamp, observaciones]) => {
        const media = promedio(observaciones.map(muestra => muestra.personas));

        return {
            timestamp,
            observaciones,
            promedio: media === null ? null : redondear(media),
        };
    });

    return { intervalos: datos.map(item => item.timestamp), datos, minutos: intervalo / MINUTO };
}

function opcionesBase() {
    return {
        animation: false,
        color: [COLOR, COLOR_SECUNDARIO, "#8199C7"],
        textStyle: { fontFamily: "Arial, sans-serif", color: TEXTO, fontSize: 11 },
        aria: { enabled: true },
        tooltip: { trigger: "axis", confine: true, backgroundColor: "#FFFFFF", borderColor: BORDE },
    };
}

function ejeValor(nombre = "", extra = {}) {
    return {
        type: "value",
        name: nombre,
        nameTextStyle: { color: TEXTO, fontSize: 11 },
        min: 0,
        axisLabel: { color: TEXTO, fontSize: 11 },
        splitLine: { lineStyle: { color: BORDE, type: "dashed" } },
        ...extra,
    };
}

function ejeCategoria(datos, extra = {}) {
    return {
        type: "category",
        data: datos,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: BORDE } },
        axisLabel: { color: TEXTO, fontSize: 11, hideOverlap: true },
        ...extra,
    };
}

function Grafica({ opciones, disponible, altura = 265, mensaje = "Aún no hay datos suficientes." }) {
    if (!disponible) {
        return (
            <div className="flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-[#515778]" style={{ minHeight: altura }}>
                <BarChart3 className="h-7 w-7 text-[#8891AD]" aria-hidden="true" />
                {mensaje}
            </div>
        );
    }

    return (
        <div className="min-w-0">
            <ReactECharts
                option={opciones}
                notMerge={false}
                lazyUpdate
                style={{ height: altura, width: "100%" }}
            />
        </div>
    );
}

export function GraficaOcupacion({ muestras, zoom = false }) {
    const opciones = useMemo(() => {
        const serie = [];

        muestras.forEach((muestra, indice) => {
            const anterior = muestras[indice - 1];

            // Una interrupción del servicio no equivale a cero personas.
            if (anterior && muestra.timestamp - anterior.timestamp > MAXIMA_PAUSA) {
                serie.push([anterior.timestamp + 1, null]);
            }

            serie.push([muestra.timestamp, muestra.personas]);
        });

        return {
            ...opcionesBase(),
            grid: { top: 30, right: 16, left: 55, bottom: zoom ? 65 : 35 },
            tooltip: { trigger: "axis", confine: true, valueFormatter: valor => valor === null ? "Sin dato" : `${valor} personas` },
            xAxis: {
                type: "time",
                axisLabel: { color: TEXTO, hideOverlap: true, formatter: valor => formatoHora(valor) },
                axisLine: { lineStyle: { color: BORDE } },
                splitLine: { show: false },
            },
            yAxis: ejeValor("Personas", { minInterval: 1 }),
            dataZoom: zoom
                ? [{ type: "inside", filterMode: "none" }, { type: "slider", height: 18, bottom: 8, filterMode: "none" }]
                : [],
            series: [{
                name: "Personas visibles",
                type: "line",
                data: serie,
                showSymbol: muestras.length === 1,
                symbolSize: 7,
                connectNulls: false,
                lineStyle: { width: 2.5 },
                areaStyle: {
                    color: {
                        type: "linear", x: 0, y: 0, x2: 0, y2: 1,
                        colorStops: [{ offset: 0, color: "#131E5C35" }, { offset: 1, color: "#131E5C03" }],
                    },
                },
            }],
        };
    }, [muestras, zoom]);

    return <Grafica opciones={opciones} disponible={muestras.length > 0} altura={zoom ? 315 : 265} />;
}

export function GraficaOcupacionZonas({ zonas }) {
    const opciones = useMemo(() => ({
        ...opcionesBase(),
        grid: { top: 8, right: 30, left: 8, bottom: 35, containLabel: true },
        xAxis: ejeValor("", { minInterval: 1 }),
        yAxis: ejeCategoria(zonas.map(zona => zona.nombre), { inverse: true, axisLabel: { width: 100, overflow: "truncate", color: TEXTO } }),
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: valor => `${valor} personas` },
        series: [{
            name: "Personas visibles",
            type: "bar",
            data: zonas.map(zona => zona.personas),
            barMaxWidth: 18,
            label: { show: true, position: "right", color: COLOR },
            itemStyle: { borderRadius: [0, 4, 4, 0] },
        }],
    }), [zonas]);

    return <Grafica opciones={opciones} disponible={zonas.some(zona => zona.personas !== null)} altura={Math.max(210, zonas.length * 46 + 55)} />;
}

export function GraficaOcupacionIntervalos({ muestras }) {
    const agrupacion = useMemo(() => construirIntervalos(muestras), [muestras]);
    const opciones = useMemo(() => ({
        ...opcionesBase(),
        grid: { top: 30, left: 55, right: 15, bottom: 42 },
        xAxis: ejeCategoria(agrupacion.intervalos.map(timestamp => formatoHora(timestamp))),
        yAxis: ejeValor("Personas"),
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: valor => valor === null ? "Sin dato" : `${valor} personas` },
        series: [{
            type: "bar",
            name: "Ocupación promedio",
            data: agrupacion.datos.map(item => item.promedio),
            barMaxWidth: 32,
            itemStyle: { color: COLOR_SECUNDARIO, borderRadius: [4, 4, 0, 0] },
        }],
    }), [agrupacion]);

    return (
        <>
            <p className="mb-1 text-xs text-[#515778]">Agrupación de {agrupacion.minutos} min · Solo muestras recibidas</p>
            <Grafica opciones={opciones} disponible={muestras.length > 0} />
        </>
    );
}

export function GraficaPermanenciaZonas({ zonas }) {
    const ordenadas = useMemo(
        () => zonas.filter(zona => zona.permanencia !== null).sort((a, b) => b.permanencia - a.permanencia),
        [zonas]
    );

    const opciones = useMemo(() => ({
        ...opcionesBase(),
        grid: { top: 10, left: 8, right: 40, bottom: 40, containLabel: true },
        xAxis: ejeValor(""),
        yAxis: ejeCategoria(ordenadas.map(zona => zona.nombre), { inverse: true, axisLabel: { width: 100, overflow: "truncate", color: TEXTO } }),
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: valor => `${valor} pers-min` },
        series: [{
            type: "bar", name: "Permanencia", data: ordenadas.map(zona => zona.permanencia),
            barMaxWidth: 22,
            label: { show: true, position: "right", color: COLOR },
            itemStyle: { borderRadius: [0, 4, 4, 0] },
        }],
    }), [ordenadas]);

    return <Grafica opciones={opciones} disponible={ordenadas.length > 0} altura={Math.max(260, ordenadas.length * 42 + 60)} />;
}

export function GraficaMapaTemporal({ muestras }) {
    const { opciones, disponible, minutos, totalZonas } = useMemo(() => {
        const agrupacion = construirIntervalos(muestras);
        const nombres = [...new Set(muestras.flatMap(muestra => muestra.zonas.map(zona => zona.nombre)))].sort(
            (a, b) => a.localeCompare(b, "es", { numeric: true })
        );
        const valores = [];

        agrupacion.datos.forEach((intervalo, x) => {
            const porZona = new Map();

            intervalo.observaciones.forEach(muestra => {
                muestra.zonas.forEach(zona => {
                    if (zona.personas === null) return;
                    if (!porZona.has(zona.nombre)) porZona.set(zona.nombre, []);
                    porZona.get(zona.nombre).push(zona.personas);
                });
            });

            nombres.forEach((nombre, y) => {
                const media = promedio(porZona.get(nombre) || []);
                if (media !== null) valores.push([x, y, redondear(media)]);
            });
        });

        const maximo = Math.max(1, ...valores.map(valor => valor[2]));
        const etiquetas = agrupacion.intervalos.map(timestamp => formatoHora(timestamp));

        return {
            disponible: valores.length > 0,
            minutos: agrupacion.minutos,
            totalZonas: nombres.length,
            opciones: {
                ...opcionesBase(),
                grid: { top: 15, right: 15, bottom: 85, left: 105 },
                tooltip: {
                    trigger: "item",
                    confine: true,
                    renderMode: "richText",
                    formatter: ({ value }) => `${nombres[value[1]]}\n${fechaHora(agrupacion.intervalos[value[0]])}\n${value[2]} personas promedio`,
                },
                xAxis: ejeCategoria(etiquetas, { splitArea: { show: true } }),
                yAxis: ejeCategoria(nombres, { splitArea: { show: true } }),
                visualMap: {
                    min: 0,
                    max: maximo,
                    calculable: false,
                    orient: "horizontal",
                    left: "center",
                    bottom: 10,
                    itemWidth: 80,
                    text: ["Mayor", "Menor"],
                    textStyle: { color: TEXTO, fontSize: 10 },
                    inRange: { color: ["#EFF3FA", "#A6BDE9", "#5477B8", "#131E5C"] },
                },
                series: [{
                    name: "Promedio de personas",
                    type: "heatmap",
                    data: valores,
                    label: { show: etiquetas.length <= 12 && nombres.length <= 8, fontSize: 11 },
                    itemStyle: { borderColor: "#FFFFFF", borderWidth: 2 },
                }],
            },
        };
    }, [muestras]);

    return (
        <>
            <p className="mb-1 text-xs text-[#515778]">Intervalos de {minutos} min · Celdas vacías: sin observaciones</p>
            <Grafica opciones={opciones} disponible={disponible} altura={Math.max(285, totalZonas * 35 + 105)} />
        </>
    );
}

export function GraficaDistribucionOcupacion({ muestras }) {
    const opciones = useMemo(() => {
        const rangos = [
            { nombre: "0", desde: 0, hasta: 0 },
            { nombre: "1–2", desde: 1, hasta: 2 },
            { nombre: "3–5", desde: 3, hasta: 5 },
            { nombre: "6–10", desde: 6, hasta: 10 },
            { nombre: "11+", desde: 11, hasta: Infinity },
        ];

        const valores = rangos.map(rango => {
            const cantidad = muestras.filter(muestra => muestra.personas >= rango.desde && muestra.personas <= rango.hasta).length;
            return muestras.length ? redondear(cantidad / muestras.length * 100) : 0;
        });

        return {
            ...opcionesBase(),
            grid: { top: 32, left: 55, right: 22, bottom: 46 },
            xAxis: ejeCategoria(rangos.map(rango => rango.nombre), {
                name: "Personas visibles",
                nameLocation: "middle",
                nameGap: 28,
            }),
            yAxis: ejeValor("% muestras", { max: 100, axisLabel: { formatter: "{value}%", color: TEXTO } }),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, valueFormatter: valor => `${valor}%` },
            series: [{
                name: "Muestras", type: "bar", data: valores, barMaxWidth: 38,
                label: { show: true, position: "top", formatter: "{c}%" },
                itemStyle: { color: COLOR_SECUNDARIO, borderRadius: [4, 4, 0, 0] },
            }],
        };
    }, [muestras]);

    return <Grafica opciones={opciones} disponible={muestras.length > 0} />;
}
