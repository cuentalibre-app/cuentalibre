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

Si llevabas tus cuentas en otro programa, trae el Excel o CSV que exporta, tal cual, en **Configuración › Importaciones**. Puede tener varias hojas: cuentalibre lee las facturas emitidas, las recibidas y los gastos, con sus clientes y proveedores.

1. Sube el archivo. La IA reconoce qué es cada hoja y cada columna; solo ve las cabeceras y unas filas con los datos personales ocultos.
2. Repasa los **documentos**, por tipo y por trimestre, y desmarca los que no quieras. Los que ya están en cuentalibre salen como **Ya la tienes** y no se repiten. En **Cómo hemos leído tu archivo** ves en qué se ha convertido cada columna.
3. Los que tienen algo en duda van primero, **Por revisar**, con el motivo: falta el NIF, el proveedor es extranjero y figura como nacional, el total no cuadra… Pulsa uno para abrirlo en su formulario, con sus datos puestos y lo que hay que mirar en rojo. Corrígelo o déjalo como está y pulsa **Guardar y seguir** para pasar al siguiente. Si otros tienen la misma duda, puedes aplicarles lo mismo. Hasta que los importes, puedes volver a abrirlos y cambiarlos.
4. Pulsa el botón de importar, siempre a la vista al final de la pantalla. Lo que esté por revisar se queda esperando. Un archivo de cientos de documentos tarda unos minutos: puedes ir a otras pantallas, pero no cierres la pestaña hasta que termine.
5. Al acabar, **Comprueba los trimestres** compara los ingresos y gastos del archivo con los de cuentalibre. Si ya presentaste los impuestos de esos trimestres, pulsa **Marcar como presentados** para que no te los recuerde.

Puedes dejar la revisión a medias: se guarda en ese navegador, no en tu cuenta, y sigue ahí al volver o recargar. Se borra al pulsar **Cambiar archivo** o al cerrar sesión.

Los bienes de inversión, presupuestos, albaranes y productos del archivo todavía no se importan así. Si el IVA está repartido en una columna por tipo, revisa los totales que no cuadran.

### Con plantilla

Para importar el catálogo, o si tu servidor no tiene IA, usa nuestra plantilla desde el ordenador:

1. En **Con plantilla**, elige qué importar: **Facturas emitidas**, **Facturas recibidas**, **Gastos** o los productos y servicios del catálogo. Sin IA, es lo único que aparece.
2. Pulsa **Descargar Excel de ejemplo** para ver las columnas que espera. Una factura con varios conceptos ocupa una fila por concepto, con el mismo número.
3. Prepara tu archivo con esas columnas y súbelo (Excel .xlsx o CSV).
4. Revisa la vista previa: te dice qué filas tienen errores y qué clientes o proveedores se crearán. Corrige el archivo si hace falta y vuelve a subirlo.
5. Confirma la importación.

Las facturas emitidas conservan su número, que tiene que seguir la máscara de su serie. No se puede importar en un trimestre cerrado.
