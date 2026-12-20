---
title: "Compras y gastos"
description: "Registra las facturas de tus proveedores, los gastos sin factura y los bienes de inversión, también leyéndolos con IA."
section: guide
order: 4
---

Lo que compras y pagas para tu actividad está en **Compras**, en tres listados:

- **Facturas recibidas:** las facturas de tus proveedores, con su IVA desglosado. Su importe resta de tu beneficio y su IVA se deduce.
- **Gastos:** pagos sin factura, como la cuota de autónomos, tasas, comisiones del banco o tickets. Restan de tu beneficio, pero sin factura no se deduce el IVA.
- **Bienes de inversión:** compras que usas durante años, como un ordenador o una furgoneta. Se deducen poco a poco con la amortización.

Si tienes una factura con tu NIF, regístrala como factura recibida, no como gasto: así deduces también el IVA.

## Registrar una factura recibida

1. Pulsa **Nueva factura recibida** en **Compras › Facturas recibidas**, o **Crear › Factura recibida**.
2. Elige el **Proveedor** o créalo con **Nuevo proveedor**.
3. Escribe el **Número** que figura en la factura del proveedor y la **Fecha de la factura**.
4. Revisa la **Fecha contable**: decide el trimestre en el que se deduce. Si una factura te llega tarde, puedes contabilizarla en un trimestre posterior.
5. Elige el **Tipo de gasto** (alquiler, suministros, servicios profesionales…). Se propone el de la última factura de ese proveedor.
6. Añade los **Conceptos** con su base e IVA, como aparecen en la factura.
7. Si ya la has pagado, pulsa **Marcar como pagada** en **Pagos**.
8. Pulsa **Registrar factura**.

Con **Más formas de registrar** puedes registrarla y empezar otra (**Registrar y añadir otra**).

### Imputación y retención

- **Imputación:** la parte de la factura que es gasto deducible. Por ejemplo, si trabajas en casa y dedicas el 20 % de la vivienda a la actividad, de la luz puedes deducir el 30 % de ese 20 %: un 6 %. En **Opciones avanzadas**, **Imputación a IVA** permite deducir un porcentaje de IVA distinto, como en un coche que se amortiza.
- **Retención:** el IRPF que retienes tú al proveedor (un profesional, el alquiler de un local) y que ingresas a Hacienda con el modelo 111 o el 115.

En **Opciones avanzadas** están también el **Tipo de operación** (compras intracomunitarias, importaciones con su DUA, inversión del sujeto pasivo…), el criterio de caja del proveedor y el alquiler de inmuebles con su referencia catastral.

### Abonos de proveedor

Si un proveedor te devuelve dinero o corrige una factura, te enviará un abono. Regístralo con **Registrar un abono de esta factura**, en las acciones de la factura original: las cantidades se ponen en negativo; añade el número del abono y pulsa **Registrar abono**.

## Registrar un gasto

1. Pulsa **Nuevo gasto** en **Compras › Gastos**, o **Crear › Gasto**.
2. Para los habituales, usa los **Gastos frecuentes**: cuota de autónomos, comisión bancaria, tasa, parking o taxi, desplazamiento. Rellenan el concepto y el tipo de gasto por ti.
3. Indica la **Fecha** (decide el trimestre), el **Concepto** y el **Importe**: lo que has pagado, impuestos incluidos.
4. Revisa el **Tipo de gasto** y la **Imputación**.
5. En **Pagado a** elige el proveedor, escribe uno solo para este gasto o déjalo sin proveedor.
6. Indica si está **Pagado**, con su fecha y su método de pago, y pulsa **Registrar gasto**.

La cuota de autónomos que indicas en **Configuración › Impuestos** se propone al registrarla como gasto.

## Leer una factura o un ticket con IA

En vez de teclearla, puedes arrastrar la factura del proveedor (PDF o foto) al formulario, o pulsar **Importar con IA** en el listado de facturas recibidas o de gastos y subirlo allí (lee uno o varios a la vez; ver abajo). La IA rellena el proveedor, el número, las fechas, los conceptos y el IVA, y marca los campos que conviene revisar. Revísalos y registra la factura como siempre. Los PDF de más de 10 páginas no se leen. El documento queda adjunto como justificante.

Si lo que subes parece un ticket sin IVA desglosado, se te propone registrarlo como gasto; si en gastos subes una factura con IVA, se te propone registrarla como factura recibida.

## Importar muchas facturas o tickets a la vez

Si vienes de otra aplicación con tus facturas en PDF, pulsa **Importar con IA** en **Facturas recibidas** o en **Gastos**: se abre una página donde arrastras los archivos o los eliges, varios a la vez. La IA los lee de tres en tres y en la lista ves cómo queda cada uno:

- **Lista para guardar**: cuadra y no está registrada. Si el proveedor no existe, se crea al guardar.
- **Revisar**: algo no cuadra (el IVA, un NIF no válido, otra moneda, un trimestre cerrado, una factura ya registrada…) y se dice qué. Pulsa **Revisar** para abrirla en el formulario de siempre, ya rellena; al registrarla vuelves a la lista.
- Si un archivo no se ha podido leer, puedes volver a intentarlo o quitarlo.

No se guarda nada hasta que pulsas **Guardar**, que registra las que están listas. Las facturas se registran como pendientes de pago y los tickets como pagados, igual que en el formulario. Cada documento leído cuenta para el límite mensual.

En cuentalibre Cloud hay un número de documentos leídos con IA al mes, que ves en **Configuración › Plan y facturación**. En una instalación propia, la lectura con IA solo está disponible si quien la administra ha configurado un modelo de IA.

## Bienes de inversión

Registra un ordenador, mobiliario o un vehículo en **Compras › Bienes de inversión › Nuevo bien de inversión**. Es como una factura recibida, más los datos de la amortización:

1. El estado de uso: nuevo, de segunda mano, amortización acelerada, bienes de escaso valor (hasta 300 €, que se deducen enteros el año de compra) o libertad de amortización.
2. El **Tipo de bien**, de la tabla de amortizaciones de la estimación directa simplificada.
3. El **Método de amortización**: un porcentaje del valor cada año (coeficiente) o el valor repartido en un número de años.

El listado muestra la amortización de cada bien en el periodo, que cuenta como gasto deducible en el IRPF.

## Pagos, adjuntos y etiquetas

En las acciones de cada factura o gasto puedes **Gestionar los pagos**, **Adjuntar documentos** (la factura, el justificante de pago…), **Gestionar etiquetas**, **Crear por copia** o eliminarlo.

En el ordenador también puedes marcar varias con las casillas de la izquierda y, para todas a la vez, descargar el **CSV**, **Etiquetar** o **Marcar como pagadas** (o **pagados**, en gastos) con un método de pago. La fecha que pongas arriba vale para todos, y en la lista puedes cambiar la de cada uno.

Guarda siempre el justificante: Hacienda puede pedirlo durante cuatro años, y el cierre de trimestre te avisa de las compras que no lo tienen.

Las facturas recibidas y los gastos de un trimestre cerrado no se pueden cambiar ni eliminar, salvo sus pagos, adjuntos, etiquetas y notas privadas. Reabre el trimestre en **Cierre de trimestres** si necesitas corregir algo.
