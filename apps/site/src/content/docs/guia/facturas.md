---
title: "Facturas emitidas"
label: "Facturas"
description: "Crea, emite, envía y cobra tus facturas, y corrígelas con una factura rectificativa."
section: guide
order: 2
---

Las facturas que emites a tus clientes están en **Ventas › Facturas emitidas**. Cuentan para el IVA y el IRPF del trimestre de su fecha.

## Crear y emitir una factura

1. Pulsa **Nueva factura** en **Ventas › Facturas emitidas**, o **Crear › Factura emitida**.
2. Elige el **Cliente**. Si aún no lo tienes, créalo desde el mismo desplegable con **Nuevo cliente**.
3. Revisa la **Fecha** y, si quieres, el **Vencimiento**, con los plazos rápidos o una fecha concreta.
4. Añade los **Conceptos**: descripción, cantidad, precio e IVA de cada uno. Para traer un producto del catálogo, búscalo desde el concepto. **Mostrar edición avanzada** deja poner un descuento, el recargo de equivalencia, una descripción detallada o el periodo en el que prestaste el servicio.
5. Si el cliente te retiene IRPF (una empresa o un autónomo que te contrata como profesional), elige la **Retención**.
6. Pulsa **Crear factura**: la factura queda emitida.

Al emitirla, la factura recibe el siguiente número de su serie y ya cuenta para tus impuestos. El número lo pone cuentalibre: las facturas de cada serie van numeradas de forma correlativa y en orden de fecha, así que no puedes emitir una factura con fecha anterior a la última de su serie.

En **Más formas de crear**, junto al botón, puedes emitirla y enviarla por email en un paso (**Crear y enviar**), o crearla y quedarte en ella (**Crear e ir a la pantalla de editar**).

Si ya la has cobrado, marca **Marcar factura como cobrada** antes de crearla, con la fecha y el método de cobro.

### Opciones avanzadas

En **Opciones avanzadas** están los casos menos habituales:

- **Tipo de operación:** nacional (lo normal), nacional exenta o no sujeta, inversión del sujeto pasivo, intracomunitaria o exportación. Decide cómo se trata el IVA y en qué casillas de los modelos 303, 349 y 390 aparece. Si el cliente es de otro país, se propone según su ficha. Al emitir una factura intracomunitaria, si el cliente no se ha comprobado en el VIES en el trimestre de la factura, se comprueba antes; si el VIES dice que su NIF-IVA no es válido, la factura no puede ser intracomunitaria: cambia el tipo de operación a nacional o corrige el NIF del cliente. Si el VIES no responde, se emite con la última comprobación. Se desactiva en **Configuración › Facturas › Facturas intracomunitarias**.
- **Fecha de operación:** solo si es distinta de la fecha de la factura.
- **Factura emitida en criterio de caja:** solo si estás acogido a ese régimen especial de IVA.
- **Operación de arrendamiento de inmuebles:** si alquilas un local o una vivienda, con su situación y referencia catastral. Con VERI*FACTU activo, el alquiler de un local en España va como operación nacional con el 21 % de IVA en todas las líneas; el de una vivienda suele ir como nacional exenta; y el de un inmueble en el extranjero, como nacional no sujeta.

En **Notas guardadas** puedes marcar varias notas o pulsar **Crear nota**. Cada una tiene su propio cuadro de texto. Puedes editarla solo para este documento o quitarla con la cruz. Para cambiar la plantilla para usos futuros, pulsa el lápiz junto a su nombre en el desplegable. En el PDF, cada nota sale con su título encima; si prefieres solo el texto, marca **No mostrar los títulos de las notas** en **Configuración › Facturas**.

En **Predefinidas** tienes siete modelos editables. Para deshacer una personalización, abre el lápiz, pulsa **Restaurar original** y después **Actualizar**. Revisa cada texto antes de usarlo y adáptalo a tu actividad, a los acuerdos con el cliente y a la operación. La nota de entrega intracomunitaria se refiere a bienes.

En **Personalizadas**, la papelera elimina una plantilla que hayas creado. Antes de confirmar verás a cuántos clientes se les quitará de sus preferencias. Los documentos que ya la incluyen conservan el texto.

La factura imprime los párrafos sin sus títulos. Para un texto puntual, crea una nota nueva desde **Notas guardadas**. Con **Nota privada** añades un apunte que solo ves tú. Al duplicar un documento o facturar un presupuesto o albarán, se conservan las copias del original.

Si el cliente tiene **Notas predeterminadas**, se añaden al elegirlo en un documento nuevo. Al cambiar de cliente se sustituyen las predeterminadas sin editar. Se mantienen las que has editado o añadido a mano.

## Borradores

Un borrador es una factura sin número: puedes cambiarlo cuanto quieras y no cuenta en tus impuestos. Están en **Ventas › Borradores**, donde creas uno con **Nueva factura borrador** y lo guardas con **Crear factura borrador**.

Cuando esté listo, ábrelo y pulsa **Emitir factura**, o usa **Emitir factura** en el menú de acciones del listado. Si su fecha es anterior a la última factura de la serie, cámbiala antes de emitirlo.

## Enviar, descargar y otras acciones

Cada fila del listado tiene sus acciones a mano, y el resto en el menú **Más acciones** (los tres puntos):

- **Descargar PDF** o verlo en otra pestaña.
- **Enviar factura:** se envía por email con el PDF adjunto, a nombre de tu negocio. Puedes elegir una plantilla de texto, añadir destinatarios y ver los envíos anteriores. Para enviar desde cuentalibre necesitas tener tu email verificado.
- **Exportar Facturae:** la factura electrónica en formato Facturae, la que piden las administraciones públicas. Si al cliente le faltan datos, se te dice cuáles.
- **Gestionar el cobro**, **Adjuntar documentos** y **Gestionar etiquetas**.
- **Crear por copia:** una factura nueva con los mismos datos.

Para descargar varias a la vez, el listado tiene un botón que baja todos los PDF del periodo filtrado en un .zip.

### Varias facturas a la vez

En el ordenador, marca las casillas de la izquierda (o la de la cabecera, para todas las que se ven). En lugar de la búsqueda aparecen las acciones para lo seleccionado: **CSV**, **PDF (.zip)**, **Etiquetar**, **Enviar** (cada factura a su cliente, con la plantilla predeterminada) y **Marcar como cobradas** (registra lo pendiente de cada una con su fecha de cobro y su método de pago; de entrada, hoy y tu método predeterminado). En **Borradores** puedes además **Emitir** o **Eliminar** los marcados: se emiten por orden de fecha y, si uno no se puede emitir, se paran ahí.

Al cambiar de periodo, de búsqueda o de filtros se quita la selección.

## Registrar los cobros

Con **Gestionar el cobro** apuntas lo que te ha pagado el cliente: todo o una parte, con su fecha y su método de cobro. El estado de la factura sigue a sus cobros: **Pendiente**, **Cobro parcial**, **Cobrada** o **Vencida** si ha pasado el vencimiento sin cobrarse del todo. Si registras demora, a su lado aparece **Demora pendiente** mientras quede algo por cobrar y **Con demora** cuando ya la has cobrado; si la condonas entera, no se marca. Una rectificativa en negativo nunca sale como vencida: es dinero que devuelves tú, así que sigue **Pendiente** hasta que apuntes la devolución. Los cobros aparecen también en **Bancos**.

Para corregir un cobro, quítalo y regístralo de nuevo.

### Intereses de demora

Abre una factura vencida y despliega **Intereses de demora**. En el resumen que se abre al pulsar el número, encontrarás la sección debajo de los cobros. Confirma que el cliente compró para su negocio o actividad profesional y no como particular, que cumpliste lo acordado, que el retraso es culpa del cliente y que hay un único vencimiento. Si la factura no tiene vencimiento, añádelo primero: sin plazo pactado, la ley da 30 días desde la entrega.

Se aplica el tipo legal de cada semestre. Desmarca los 40 € si ya los contabilizaste por esa operación. En **Ver cálculo** puedes comprobar los días y el saldo de cada tramo. La estimación no modifica la factura, los cobros, la contabilidad ni los impuestos.

Pulsa **Cobrar con demora** para repartir lo recibido entre factura, intereses y costes. Si solo te pagan la factura, utiliza el cobro habitual. También puedes abrir la demora después de cobrar la factura fuera de plazo. Si cobras solo una parte de la demora, el resto figura como **Demora pendiente**.

En **Gestión de cobros**, la tabla muestra el total de cada cobro con demora y lo desglosa en factura, intereses y costes de cobro. Si cobras la demora por separado, aparece en otra fila. Las condonaciones registradas por API aparecen en **Intereses de demora**.

Si emites una rectificativa, puedes cobrar la demora que ya habías liquidado. Deja de acumular intereses. Para corregir un cobro que reduce la demora ya liquidada, deshaz primero los movimientos de demora.

La papelera elimina el cobro de inmediato. Si registraste la factura y la demora juntas, se eliminan ambas partes del cobro. Si las registraste por separado, solo se elimina el cobro de la fila que elijas. Para anular una condonación, pulsa **Deshacer** junto a ella.

El cálculo se actualiza al elegir la fecha. Introduce los movimientos por orden de fecha. Al guardar se aplica la [imputación al IRPF](/docs/guia/impuestos#demora-en-el-cobro-de-facturas).

<picture>
  <source media="(max-width: 600px)" srcset="/guia/demora-movil.webp" />
  <img loading="lazy" src="/guia/demora.webp" alt="Cobro con demora desglosado en factura, intereses y costes de cobro" />
</picture>

## Corregir o borrar una factura emitida

Mientras su trimestre esté abierto, puedes abrir la factura (**Ver los datos de la factura**), cambiarla y pulsar **Guardar cambios**. Lo que no cambia es su número ni su serie, y la fecha no puede salir de su año ni quedar fuera de orden en la serie.

También puedes eliminarla si es la última de su serie y no tiene rectificativas; su número queda libre para la siguiente.

Cuando cierras el trimestre, sus facturas quedan bloqueadas: solo puedes cambiar sus cobros, etiquetas, adjuntos y notas privadas. Para corregir otra cosa, emite una factura rectificativa (o reabre el trimestre en **Cierre de trimestres**, si aún no has presentado sus impuestos).

## Rectificar una factura

Una factura rectificativa corrige otra ya emitida: un error, una devolución, un descuento posterior.

1. En el listado, abre **Más acciones** de la factura y elige **Generar factura rectificativa**.
2. Se crea una factura nueva en la serie rectificativa, con las cantidades de la original en negativo.
3. Elige el **Tipo de rectificación**: **Por diferencias** (solo lo que cambia, por ejemplo una devolución parcial) o **Por sustitución** (anula la original y la sustituye entera).
4. Elige el **Motivo** y ajusta los conceptos: para una corrección parcial, deja solo lo que se resta.
5. Pulsa **Crear factura**.

Una factura puede tener varias rectificativas, pero entre todas no pueden dejarla por debajo de cero: como mucho rectificas lo que queda. Si el cliente te devuelve el dinero, apúntalo como un cobro negativo.

Para deshacer una rectificativa, abre **Generar factura rectificativa** desde la propia rectificativa: se crea otra sobre la factura original, con las cantidades al revés.

## Series de numeración

Cada serie numera sus facturas por separado, empezando cada año en 1. Hay series normales y series rectificativas. Las gestionas en **Configuración › Facturas › Configurar series**: puedes crear otra serie, elegir cuál se usa por defecto o desactivar una.

La **máscara** decide el aspecto del número: `AAAA` es el año con cuatro cifras, `AA` con dos y `####` el contador, con tantas cifras como almohadillas. Por ejemplo, `F-AA-###` numera F-26-001, F-26-002… La máscara no se puede cambiar una vez la serie tiene facturas o borradores.

## El aspecto de tus facturas

En **Configuración › Facturas** eliges la plantilla del PDF, la fuente y los colores, subes tu logotipo y escribes el pie fijo que llevan todas las facturas (por ejemplo, los datos del Registro Mercantil). También decides si se muestran las unidades, la forma de pago o las fechas de prestación del servicio. Cada plantilla se ve en miniatura tal como queda el PDF, y **Vista previa** abre una factura de ejemplo con los ajustes que estás cambiando, antes de guardarlos.

El idioma y el formato de los números de cada factura siguen los de la ficha del cliente.

## Estado del registro VERI*FACTU

Si has [activado VERI*FACTU](/docs/guia/configuracion#verifactu), cada factura que emites genera un registro para la AEAT. En las facturas con registro, junto al número se indica si la AEAT lo tiene pendiente, lo ha aceptado, lo ha aceptado con errores («Con errores» en el listado) o lo ha rechazado. El cobro se muestra por separado. Pulsa **Revisar** para ver los registros del periodo con incidencias o pendientes desde hace una hora.

Cada factura con registro lleva arriba, en el PDF, el código QR tributario con la leyenda VERI*FACTU. Tu cliente puede escanearlo para comprobar la factura en la AEAT. El QR se genera al emitir y no espera la respuesta de la AEAT. En la factura lo ves junto al estado, con **Comprobar en la AEAT**.

Abre la factura para leer el motivo de una incidencia. Según el error, verás una de estas opciones. Las que envían un registro necesitan que VERI*FACTU esté activo:

- **Subsanar registro**: la AEAT no reconoce el nombre o el NIF, o el número fiscal de un cliente extranjero. Comprueba los datos y pulsa **Enviar subsanación**. Si corriges el NIF o el nombre del cliente, la factura y su PDF muestran también los datos corregidos. La ficha del cliente no cambia sola: ábrela con **Editar cliente** y corrígela para las próximas facturas.
- **Volver a enviar**: el problema no está en los datos, por ejemplo porque el registro llegó tarde. Se envía un registro nuevo y la factura no cambia.
- **No, emitir con otro número** o **Sí, anular**: la AEAT ya tiene otra factura tuya con el mismo número y la misma fecha. Si es otra venta, elige **No, emitir con otro número**: se anula esta y se abre una factura nueva con los mismos datos, para que la emitas en otra serie. Si es la misma venta, que ya facturaste con otro programa, elige **Sí, anular**. Antes tienes que quitar sus cobros. La factura anulada conserva su número y sigue en la lista como **Anulada**, pero no cuenta en tus ingresos ni en tus impuestos. No se puede deshacer.
- **Contactar con soporte**: el error no se puede corregir desde la factura y el botón abre un correo a soporte@cuentalibre.es con los datos del error. No la vuelvas a emitir.

Si facturas también con otro programa, usa una serie distinta en cada uno. La AEAT rechaza una factura cuando ya tiene otra tuya con el mismo número y la misma fecha. Las demás se siguen enviando.

Si el envío se interrumpe, cuentalibre comprueba qué recibió la AEAT antes de repetirlo. Si aparece **Envío pausado**, abre VERI*FACTU en los datos de la empresa: ahí ves [qué falta para reanudarlo](/docs/guia/configuracion#si-aparece-suspendido). Los registros pendientes se conservan y se envían en cuanto la activación vuelve a estar en orden.

Con el certificado del negocio instalado, **Comprobar NIF en la AEAT** está disponible en la ficha del cliente y al preparar la factura.
