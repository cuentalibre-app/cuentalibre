---
title: "Contactos y catálogo"
description: "Tus clientes y proveedores, y los productos y servicios que vendes, con su stock."
section: guide
order: 7
---

## Clientes y proveedores

Están en **Contactos › Clientes** y **Contactos › Proveedores**. Crea uno con **Nuevo cliente** o **Nuevo proveedor**, o directamente desde una factura al elegir el contacto.

En **Tipo de cliente** elige **Particular**, **Autónomo o empresa** o **Administración pública**. Si tienes dudas, déjalo **Sin especificar**. Para cambiar varias fichas a la vez, filtra la lista de clientes, pulsa **Clasificar**, marca los clientes y aplica el tipo elegido.

Cada factura propone el tipo de la ficha. Puedes cambiarlo antes de emitirla si, por ejemplo, un autónomo compra como particular. Editar la ficha después no cambia las facturas emitidas.

En **Informes de facturación › Seguimiento de cobros** puedes consultar el saldo vencido y el historial de cobros. El retraso medio se calcula desde el vencimiento hasta el último cobro de cada factura saldada con ambas fechas. Si se pagó a tiempo, cuenta como cero días.

Los intereses y costes son estimaciones al tipo legal para las facturas que cumplen los requisitos del cálculo. Revisa las condiciones de cada operación antes de reclamarlos. En **Preparar recordatorio** elige el tono, revisa el borrador y copia el texto para enviarlo tú. El segundo aviso y el requerimiento proponen siete días de plazo. Puedes cambiar la fecha y el resto del texto. No se envía ni se guarda ningún mensaje.

En la ficha van:

- **Datos de facturación:** el país, el NIF y el nombre o razón social, y la dirección. El NIF se comprueba (la letra o el dígito de control) y la provincia se rellena con el código postal. Para empresas y autónomos de otros países de la UE, escribe el NIF-IVA con el código del país delante (por ejemplo, DE123456789): al escribirlo se comprueba en el VIES, el censo europeo de operadores intracomunitarios, y si está dado de alta se marca **Inscrito en el VIES** y se rellenan el nombre y la dirección que dé el VIES, si están vacíos (algunos países, como Alemania, no los dan). Sus facturas se proponen como operaciones intracomunitarias, sin IVA. **Comprobar en el VIES**, en el formulario y en la ficha, repite la comprobación; la ficha guarda su fecha y el número de consulta, que sirve de justificante ante Hacienda. Si el VIES no responde, puedes marcar la casilla a mano.
- **Datos de contacto:** el email al que se envían las facturas y los teléfonos.
- **Condiciones por defecto:** el descuento, la retención y el método de cobro o pago que se proponen en sus documentos, y el idioma y el formato de los números de sus facturas.
- **Datos bancarios**, notas privadas y documentos adjuntos (contratos, mandatos SEPA…).
- **Factura electrónica:** solo para administraciones públicas, los códigos DIR3 que piden para recibir facturas por FACe.

El país decide cómo se valida el NIF y qué tipo de operación se propone en sus facturas (nacional, intracomunitaria o exportación).

Al abrir un contacto, además de su ficha ves sus **Documentos** (facturas, presupuestos, albaranes o gastos), un informe con lo facturado o gastado por mes y lo pendiente de cobro o pago, y sus **Adjuntos**.

Desde las acciones del listado puedes crear una factura o un presupuesto para ese contacto, descargar su vCard, **Crear por copia** o **Copiar como proveedor** (o como cliente), por ejemplo cuando alguien es las dos cosas.

Un contacto con documentos no se puede eliminar.

## Catálogo de productos y servicios

En **Catálogo › Productos** guardas lo que vendes a menudo, para añadirlo a facturas, presupuestos y albaranes en un clic. Crea uno con **Nuevo producto o servicio**: nombre, descripción, precio de venta, IVA y, si quieres, un código (SKU), una familia, el coste de adquisición o un descuento por defecto.

Al añadir un concepto en una factura, busca el producto desde la línea y se rellenan su nombre, su precio y su IVA. Lo que copia (solo el nombre, o el código y el nombre, y la descripción) se elige en **Configuración › Catálogo**.

Los productos inactivos siguen en el catálogo, pero no se pueden elegir en las facturas. Cambiar o eliminar un producto no cambia las facturas que ya lo usan.

Puedes importar el catálogo desde un Excel o CSV en **Configuración › Importaciones** (si el código de un producto ya existe, se actualiza) y descargarlo en **Configuración › Exportaciones** para editarlo y volver a importarlo.

## Control de stock

Activa el control de stock en **Configuración › Catálogo** y luego en la ficha de cada producto, con su stock inicial (el producto necesita un código). Ahí eliges también si el stock se descuenta al facturar, con los albaranes, o ambos, si se permite vender sin stock y a partir de cuántas unidades avisar.

Las facturas y los albaranes mueven el stock solos. Para ajustarlo a mano (una pérdida, una compra, un recuento), usa **Catálogo › Regularizar stock › Nueva regularización**, con la cantidad (positiva para sumar, negativa para restar) y el motivo. Ahí mismo ves todos los movimientos de stock.

Cuando un producto se agota o queda por debajo del mínimo, te avisa en los **Avisos** de **Inicio**.
