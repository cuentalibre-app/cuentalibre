---
title: "Bancos e informes"
description: "Tus cobros y pagos por cuenta, y cómo va el negocio: el inicio, los informes y la cuenta de pérdidas y ganancias."
section: guide
order: 8
---

## Inicio

**Inicio** resume el periodo elegido: lo facturado, lo gastado y el beneficio, lo que conviene apartar para impuestos, los principales clientes y proveedores, las últimas facturas y los próximos plazos del calendario fiscal.

Los impuestos estimados son una aproximación: el IVA a pagar del periodo y un IRPF calculado con una escala media, sin deducciones ni tu situación familiar. Para que la estimación tenga en cuenta la cuota de autónomos, indícala en **Configuración › Impuestos**.

## Bancos

**Bancos** muestra los cobros y pagos del periodo, por cuenta, tarjeta o caja. Arriba ves cada forma de pago con lo cobrado, lo pagado y el neto; pulsa una para ver solo sus movimientos.

Los cobros y pagos aparecen solos al marcar facturas como cobradas o pagadas y al registrar gastos pagados. Para borrar o cambiar uno de estos, hazlo desde su documento (**Ir al documento**).

Para dinero que entra o sale sin factura ni gasto detrás (un préstamo, un traspaso entre cuentas, un ajuste), usa **Nuevo cobro / pago manual**: positivo para cobros y negativo para pagos.

Las cuentas, tarjetas y demás formas de pago se gestionan en **Configuración › Formas de cobro y pago**.

## Informes

**Informes › Resumen** muestra los ingresos (sin IVA), los gastos deducibles, el resultado y el margen del periodo, comparados con el año anterior, con el detalle por meses y el desglose por cliente, por categoría de gasto y por proveedor.

**Informes › Pérdidas y ganancias** muestra los ingresos menos los gastos desde enero hasta el periodo elegido, comparados con el año anterior, en versión resumida o extendida. **Exportar PDF** lo descarga, por ejemplo para el banco. Cuenta los ingresos por su base imponible y los gastos por su parte deducible, como los modelos 130 y 100.

## Exportar tus datos

Cada listado de facturas y gastos tiene **Descargar en CSV** (y las facturas emitidas, **Descargar los PDF en un .zip**). Para el resto, ve a **Configuración › Exportaciones**:

- **Libros registro:** los libros oficiales de IVA e IRPF de un ejercicio, listos para entregar si Hacienda te los pide, en el formato único o en el antiguo.
- **Exportación avanzada:** elige qué listados descargar del periodo: facturas con su detalle y sus cobros y pagos, amortizaciones, gastos, presupuestos, albaranes y contactos.
- **Catálogo:** todos los productos con sus familias, precios, costes y stock, para editarlo y volver a importarlo.

Todo se descarga en Excel o en CSV. El Excel se abre en Excel, LibreOffice Calc, Numbers o Google Sheets.

## Importar desde otro programa

Si llevabas tus cuentas en otro programa o en una hoja de cálculo, impórtalas en **Configuración › Importaciones**, o desde el botón **Importar** de **Facturas emitidas** y desde **Importar › Excel o CSV de otro programa** en **Facturas recibidas** y **Gastos**, que abren la misma página con el tipo ya elegido. Arriba eliges cómo:

- **Con IA** (en pruebas, marcada como **Beta**: puede equivocarse, así que revisa lo que importa): subes el archivo tal como lo exporta tu programa anterior.
- **Manual con plantilla:** subes un archivo con las columnas de la plantilla de cuentalibre. Es también la forma de importar el catálogo.

### Con IA

1. Sube el Excel (.xlsx) o CSV tal cual y pulsa **Leer con IA**. Si entras desde Configuración no hace falta decir qué contiene: la IA reconoce si son facturas emitidas, facturas recibidas o gastos.
2. En **Columnas del archivo**, la IA propone el **Tipo de datos** y qué columna de tu archivo corresponde a cada una de cuentalibre, a partir del nombre del archivo, la cabecera y unas pocas filas. Revísalo y cambia lo que haga falta; si cambias el tipo, las columnas se vuelven a proponer. Si tu archivo solo trae la base, el IVA y la retención en importe, el tipo se calcula a partir de ellos. Si encima de los nombres de las columnas hay un título o unas fechas, comprueba en **Fila con los nombres de las columnas** que se ha elegido la fila correcta.
3. Revisa la vista previa: te dice qué filas tienen errores (por ejemplo, una cuota de IVA que no es el tipo aplicado a la base) y qué clientes o proveedores se crearán.
4. Confirma la importación.

Cada archivo que lee la IA cuenta como un documento leído del mes. En la demo no se leen archivos con IA.

### Manual con plantilla

1. Elige qué importar: **Facturas emitidas**, **Facturas recibidas**, **Gastos** o los productos y servicios del catálogo.
2. Pulsa **Descargar Excel de ejemplo** para ver las columnas que espera. Una factura con varios conceptos ocupa una fila por concepto, con el mismo número.
3. Prepara tu archivo con esas columnas y súbelo (Excel .xlsx o CSV).
4. Revisa la vista previa: te dice qué filas tienen errores y qué clientes o proveedores se crearán. Corrige el archivo si hace falta y vuelve a subirlo.
5. Confirma la importación.

Las facturas emitidas conservan su número, que tiene que seguir la máscara de su serie. No se puede importar en un trimestre cerrado.
