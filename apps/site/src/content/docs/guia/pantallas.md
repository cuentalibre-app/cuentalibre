---
title: "Pantallas de la aplicación"
label: "Pantallas"
description: "Qué hay en cada pantalla de cuentalibre: sus secciones, campos, botones y menús."
section: guide
order: 11
---

<!-- Written by apps/web/scripts/screens.ts from the demo. Don't edit it by hand: run `pnpm --filter @cuentalibre/web screens`. -->

Cada pantalla de cuentalibre, tal y como se ve en el ordenador: su título, sus botones y menús, y sus secciones con los campos que tienen. Los campos marcados como obligatorios llevan un asterisco en la aplicación. En el móvil las pantallas tienen lo mismo, con la acción principal en el botón **+** de arriba a la derecha.

## Inicio

Dirección: /

- «Subir gasto», «Nueva factura», «Avisos».
- Ingresos y gastos: «Mensual», «Beneficio acumulado».
- Beneficio neto estimado: «Cómo se estiman los impuestos».
- Últimas facturas emitidas: «Ver todas».
- Calendario fiscal: «Ver calendario», «Continuar cierre de trimestre».
- Principales clientes: «Ver todos».

## Facturas emitidas

Dirección: /ventas/facturas

- Botones de arriba: «Configurar facturas emitidas»; «Nueva factura».
- Menú de tres puntos de cada fila: «Ver factura», «Ver los datos de la factura», «Crear por copia», «Gestionar el cobro», «Adjuntar documentos», «Gestionar etiquetas», «Descargar PDF», «Exportar Facturae», «Enviar factura», «Generar factura rectificativa», «Eliminar factura».
- «Filtrar por estado», «Filtros», «Descargar en CSV», «Descargar los PDF en un .zip».

## Borradores

Dirección: /ventas/borradores

- Botones de arriba: «Configurar borradores»; «Nueva factura borrador».
- Menú de tres puntos de cada fila: «Ver factura borrador», «Editar factura borrador», «Crear por copia», «Emitir factura», «Adjuntar documentos», «Gestionar etiquetas», «Descargar PDF», «Enviar factura borrador», «Eliminar factura borrador».
- «Filtros», «Descargar en CSV», «Descargar los PDF en un .zip».

## Albaranes

Dirección: /ventas/albaranes

- Botones de arriba: «Configurar albaranes»; «Nuevo albarán».
- Menú de tres puntos de cada fila: «Ver albarán», «Editar albarán», «Crear por copia», «Convertir en factura», «Cambiar estado», «Adjuntar documentos», «Gestionar etiquetas», «Descargar PDF», «Enviar albarán», «Eliminar albarán».
- «Filtrar por estado», «Filtros por defecto», «Filtros», «Descargar en CSV», «Descargar los PDF en un .zip».

## Presupuestos

Dirección: /ventas/presupuestos

- Botones de arriba: «Configurar presupuestos»; «Nuevo presupuesto».
- Menú de tres puntos de cada fila: «Ver presupuesto», «Editar presupuesto», «Crear por copia», «Convertir en factura», «Cambiar estado», «Adjuntar documentos», «Gestionar etiquetas», «Descargar PDF», «Enviar presupuesto», «Eliminar presupuesto».
- «Filtrar por estado», «Filtros por defecto», «Filtros», «Descargar en CSV», «Descargar los PDF en un .zip».

## Facturas recibidas

Dirección: /compras/facturas

- Botones de arriba: «Importar con IA»; «Nueva factura recibida».
- Menú de tres puntos de cada fila: «Editar factura», «Crear por copia», «Gestionar los pagos», «Documentos adjuntos», «Ver justificante», «Registrar un abono de esta factura», «Eliminar factura».
- «Filtrar por estado», «Filtros», «Descargar en CSV».

## Bienes de inversión

Dirección: /compras/bienes-de-inversion

- Botones de arriba: «Nuevo bien de inversión».
- Menú de tres puntos de cada fila: «Editar factura», «Crear por copia», «Gestionar los pagos», «Documentos adjuntos», «Ver justificante», «Registrar un abono de esta factura», «Eliminar factura».
- «Filtrar por estado», «Filtros», «Descargar en CSV».

## Gastos

Dirección: /compras/gastos

- Botones de arriba: «Importar con IA»; «Nuevo gasto».
- Menú de tres puntos de cada fila: «Editar gasto», «Crear por copia», «Gestionar el pago», «Adjuntar documentos», «Sin justificante adjunto», «Eliminar gasto».
- «Filtrar por estado», «Filtros», «Descargar en CSV».

## Impuestos

Dirección: /impuestos

- Botones de arriba: «Calendario fiscal»; «Configurar impuestos».

## Calendario fiscal

Dirección: /impuestos/calendario

- «Mis modelos», «Todos los modelos», «Cuadrícula», «Lista».

## IVA

Dirección: /impuestos/iva

- Botones de arriba: «Calcular datos modelo 303»; «Calcular datos modelo 390».
- Modelo 303: «Cl@ve PIN».
- Modelo 390: «Calendario del Contribuyente de la Agencia Tributaria».

## IRPF

Dirección: /impuestos/irpf

- Botones de arriba: «Calcular datos modelo 130»; «Calcular datos modelo 100».
- Modelo 130: «Cl@ve PIN».
- Modelo 100 - Declaración de la renta anual: «Calendario del Contribuyente de la Agencia Tributaria».

## Retenciones

Dirección: /impuestos/retenciones

- Botones de arriba: «Calcular datos modelo 111»; «Calcular datos modelo 190».
- Modelo 111: «Cl@ve PIN».
- Modelo 190: «Calendario del Contribuyente de la Agencia Tributaria».

## Retenciones de alquileres

Dirección: /impuestos/alquileres

- Botones de arriba: «Calcular datos modelo 115»; «Calcular datos modelo 180».
- Modelo 115: «Cl@ve PIN».
- Modelo 180: «Calendario del Contribuyente de la Agencia Tributaria».

## Operaciones con terceras personas

Dirección: /impuestos/terceras-personas

- Botones de arriba: «Calcular datos modelo 347».
- Modelo 347: «Cl@ve PIN», «Calendario del Contribuyente de la Agencia Tributaria».

## Operaciones intracomunitarias

Dirección: /impuestos/intracomunitarias

- Botones de arriba: «Calcular datos modelo 349».

## Bancos y caja

Dirección: /bancos

- Botones de arriba: «Nuevo cobro / pago manual».
- Menú de tres puntos de cada fila: «Ir al documento», «Se elimina desde su documento».
- Cuentas y formas de pago: «Ingreso/Transferencia», «Cuenta principal», «Tarjeta de empresa», «PayPal», «Efectivo», «Nueva forma de pago».
- Cobros y pagos de los últimos 12 meses: «Tipo de documento vinculado», «Método de cobro / pago», «Descargar en CSV».

## Clientes

Dirección: /contactos/clientes

- Botones de arriba: «Nuevo cliente».
- Menú de tres puntos de cada fila: «Ver ficha», «Editar contacto», «Nueva factura», «Nuevo presupuesto», «Nuevo albarán», «Adjuntar archivos», «Gestionar etiquetas», «Descargar vCard», «Crear por copia», «Copiar como proveedor», «Eliminar contacto».
- «Filtros», «Clasificar clientes», «Descargar en CSV».

## Proveedores

Dirección: /contactos/proveedores

- Botones de arriba: «Nuevo proveedor».
- Menú de tres puntos de cada fila: «Ver ficha», «Editar contacto», «Nueva factura recibida», «Nuevo gasto», «Adjuntar archivos», «Gestionar etiquetas», «Descargar vCard», «Crear por copia», «Copiar como cliente», «Eliminar contacto».
- «Filtros», «Descargar en CSV».

## Catálogo de productos y servicios

Dirección: /catalogo/productos

- Botones de arriba: «Nuevo producto o servicio»; «Opciones del catálogo»: «Importar productos», «Exportar catálogo», «Configuración del catálogo», «Borrar elementos del catálogo».
- Menú de tres puntos de cada fila: «Editar», «Crear por copia», «Regularizar stock», «Ver movimientos de stock», «Desactivar», «Eliminar».
- «Filtros», «Exportar el catálogo».

## Regularización de stock

Dirección: /catalogo/regularizar-stock

- Botones de arriba: «Nueva regularización».
- «Producto», «Filtros».

## Informes

Dirección: /informes

- Botones de arriba: «Pérdidas y ganancias».
- Ingresos por cliente: «Ver todos».

## Pérdidas y ganancias

Dirección: /informes/perdidas-y-ganancias

- Botones de arriba: «Volver a informes»; «Resumida»; «Extendida»; «Exportar PDF».

## Cierre de trimestres

Dirección: /cierre-trimestre

- 1T, 2T, 3T, 4T.

## Configuración

Dirección: /configuracion

- TU USUARIO: «Datos personales», «Credenciales de acceso».
- EMPRESA: «Datos de la empresa», «Impuestos», «Formas de cobro y pago», «Usuarios».
- DOCUMENTOS: «Facturas», «Facturas borrador», «Presupuestos», «Albaranes», «Plantillas de correo».
- FICHAS Y ARCHIVOS: «Clientes y proveedores», «Catálogo», «Etiquetas», «Archivos».
- OTRAS OPCIONES: «Filtros de listados», «Exportaciones», «Importaciones», «API y agentes», «Ayuda».

## Nueva factura

Dirección: /ventas/facturas/nueva

- Botones de arriba: «Volver a facturas emitidas»; «Configurar factura»; «Nuevo cliente»; «Crear factura»; «Más formas de crear»: «Crear e ir a la pantalla de editar», «Crear y enviar».
- Información de la factura: Cliente (obligatorio), Número (ayuda: Se asigna al emitir la factura: el siguiente de la serie, en orden de fecha.), Serie (obligatorio), Fecha (obligatorio), Vencimiento, «30 días», «60 días», «90 días», «Sin fecha», Tipo de ingreso (ayuda: Cuenta del Plan General Contable (grupo 7) en la que se registra el ingreso.), Retención (ayuda: IRPF que el cliente te retiene e ingresa a Hacienda en tu nombre.).
- Conceptos: «Mostrar edición avanzada», «Seleccionar producto del catálogo», Base, Cantidad, «Restar una unidad», «Sumar una unidad», Descuento, «Eliminar concepto», «Más opciones del concepto», «Añadir otro concepto».
- Notas: Notas en la factura (ayuda: Se imprimen en el documento. Guarda las que repites como notas predefinidas.), Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», «Nueva nota», Notas privadas (ayuda: Solo las ves tú: no aparecen en el documento.), Etiquetas, «Añadir etiqueta».
- Opciones avanzadas: Fecha de operación, Tipo de operación (ayuda: Decide cómo se trata el IVA y en qué casillas de los modelos 303, 349 y 390 aparece.), Factura emitida en criterio de caja (ayuda: El IVA se declara cuando cobras, no cuando emites. Solo si estás acogido al régimen especial de criterio de caja.), Operación de arrendamiento de inmuebles (ayuda: Alquiler de un local o vivienda. Se informa en los modelos 115, 180 y 347 con su situación y referencia catastral.), Marcar factura como cobrada.
- Otros: Idioma, Formato numérico.

## Nueva factura recibida

Dirección: /compras/facturas/nueva

- Botones de arriba: «Volver a facturas recibidas»; «Nuevo proveedor»; «Registrar factura»; «Más formas de registrar»: «Registrar e ir a la pantalla de editar», «Registrar y añadir otra».
- «elige un archivo».
- Información de la factura: Proveedor (obligatorio), Número (obligatorio) (ayuda: El número que figura en la factura del proveedor.), Fecha de la factura (obligatorio), Fecha contable (obligatorio) (ayuda: Decide el trimestre en el que se deduce. Si una factura te llega tarde, puedes contabilizarla en un trimestre posterior.), Vencimiento, «30 días», «60 días», «90 días», «Sin fecha», Tipo de gasto (ayuda: Cuenta del Plan General Contable (grupo 6) en la que se registra el gasto.), Imputación (ayuda: Parte de la factura que cuenta como gasto deducible. Por ejemplo, si trabajas en casa y dedicas el 20 % de la vivienda a la actividad, de la luz puedes deducir el 30 % de ese 20 %: un 6 %.), Retención (ayuda: IRPF que retienes al proveedor (un profesional, un alquiler…) e ingresas tú a Hacienda con el modelo 111 o 115.).
- Conceptos: lo mismo que en Nueva factura.
- Pagos: «Marcar como pagada», «Elegir movimiento bancario», «Nuevo método».
- Notas: Notas privadas (ayuda: Solo las ves tú.), Etiquetas, «Añadir etiqueta».

## Nuevo gasto

Dirección: /compras/gastos/nuevo

- Botones de arriba: «Volver a gastos»; «Registrar gasto»; «Más formas de registrar»: «Registrar e ir a la pantalla de editar», «Registrar y añadir otro».
- «elige un archivo».
- Datos del gasto: «Cuota de autónomos», «Comisión bancaria», «Tasa o tributo», «Parking o taxi», Fecha (obligatorio) (ayuda: Decide el trimestre en el que se deduce.), Concepto (obligatorio), Importe (obligatorio) (ayuda: Lo que has pagado, impuestos incluidos. Sin factura no se puede deducir el IVA, así que todo cuenta como gasto.), Tipo de gasto, Imputación (ayuda: Parte del gasto que es deducible. Por ejemplo, si trabajas en casa y dedicas el 20 % de la vivienda a la actividad, de la luz puedes deducir el 30 % de ese 20 %: un 6 %.).
- Proveedor: Pagado a, «Nuevo proveedor», Número (ayuda: Número del recibo o justificante, si tiene. Evita registrar dos veces el mismo.), «Regístrala como factura recibida».
- Pago: Pagado, Fecha de pago (obligatorio), Método de pago (obligatorio), «Nuevo método», «Elegir movimiento bancario».
- Notas: Notas privadas, Etiquetas, «Añadir etiqueta».

## Nuevo bien de inversión

Dirección: /compras/bienes-de-inversion/nuevo

- Botones de arriba: «Volver a bienes de inversión»; «Nuevo proveedor»; «Registrar bien»; «Más formas de registrar»: «Registrar e ir a la pantalla de editar», «Registrar y añadir otro».
- «elige un archivo».
- Información de la factura: Proveedor (obligatorio), Número (obligatorio), Fecha de la factura (obligatorio), Fecha contable (obligatorio), Vencimiento, «30 días», «60 días», «90 días», «Sin fecha», Tipo de gasto, Imputación, Retención.
- Conceptos: lo mismo que en Nueva factura.
- Información sobre la amortización: Tipo de bien (obligatorio) (ayuda: Decide los coeficientes de amortización que permite la tabla simplificada de estimación directa.), Identificador.
- Pagos: lo mismo que en Nueva factura recibida.
- Notas: lo mismo que en Nuevo gasto.

## Nuevo albarán

Dirección: /ventas/albaranes/nuevo

- Botones de arriba: «Volver a albaranes»; «Configurar albarán»; «Nuevo cliente»; «Crear albarán»; «Más formas de crear»: «Crear e ir a la pantalla de editar», «Crear y enviar».
- Información del albarán: Cliente (obligatorio), Número (obligatorio) (ayuda: Número correlativo dentro de la serie. «Obtener número» propone el siguiente libre.), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: Notas en el albarán, Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», «Nueva nota», Notas privadas, Etiquetas, «Añadir etiqueta».
- Otros: Idioma, Formato numérico.

## Nuevo presupuesto

Dirección: /ventas/presupuestos/nuevo

- Botones de arriba: «Volver a presupuestos»; «Configurar presupuesto»; «Nuevo cliente»; «Crear presupuesto»; «Más formas de crear»: «Crear e ir a la pantalla de editar», «Crear y enviar».
- Información del presupuesto: Cliente, Número (obligatorio), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Fecha de validez, «30 días», «60 días», «90 días», «Sin fecha», Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: Notas en el presupuesto, Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», «Nueva nota», Notas privadas, Etiquetas, «Añadir etiqueta».
- Otros: Idioma, Formato numérico.

## Nuevo cliente

Dirección: /contactos/clientes/nuevo

- Botones de arriba: «Volver a clientes»; «Crear cliente»; «Más formas de crear»: «Crear y añadir otro».
- Datos de facturación: NIF (obligatorio) (ayuda: Se comprueba la letra o el dígito de control. Admite NIF, NIE y CIF, con o sin el prefijo ES.), Nombre o razón social (obligatorio), País (ayuda: Decide cómo se valida el NIF y qué tipo de operación se propone en las facturas.), Tipo de cliente (ayuda: Se propone en las nuevas facturas. Puedes cambiarlo en cada operación sin modificar la ficha del cliente.).
- Dirección: Código postal, Población, Provincia (ayuda: Se rellena con el código postal.), «Ver en el mapa».
- Datos de contacto: Email (ayuda: Al que se envían las facturas.), Teléfono, Móvil, Fax, Web.
- Condiciones por defecto: Descuento (ayuda: Se aplica a cada concepto nuevo del documento.), Retención (ayuda: IRPF que te retiene este cliente. Las empresas y autónomos retienen a los profesionales; los particulares no.), Método de cobro, Notas para nuevos documentos, Pago por transferencia, Operación intracomunitaria; Idioma y formato numérico de sus documentos: Idioma, Formato numérico.
- Otros: Personalizado 1, Personalizado 2, Notas, Etiquetas, «Añadir etiqueta».

## Nuevo proveedor

Dirección: /contactos/proveedores/nuevo

- Botones de arriba: «Volver a proveedores»; «Crear proveedor»; «Más formas de crear»: «Crear y añadir otro».
- Datos de facturación: NIF (obligatorio), Nombre o razón social (obligatorio), País.
- Dirección: Código postal, Población, Provincia, «Ver en el mapa».
- Datos de contacto: Email, Teléfono, Móvil, Fax, Web.
- Condiciones por defecto: Descuento, Retención (ayuda: IRPF que retienes a este proveedor, por ejemplo a un profesional como tu gestor.), Método de pago.
- Otros: lo mismo que en Nuevo cliente.

## Nuevo producto o servicio

Dirección: /catalogo/productos/nuevo

- Botones de arriba: «Volver al catálogo»; «Crear producto»; «Más formas de crear»: «Crear y añadir otro».
- Información del producto: «Seleccionar una familia/subfamilia», Nombre (obligatorio), Descripción, Notas privadas (ayuda: No aparecen en la factura.), Tipo de unidad, Etiquetas, «Añadir etiqueta», Producto visible (activo).
- Referencias: Código de producto (SKU) (ayuda: Código para identificar el producto dentro de tu propia empresa. Si lo rellenas, debe ser único: no puede usarlo ningún otro producto.), Referencia proveedor (ayuda: Código de producto de tu proveedor.).
- Precio de venta: «Mostrar edición avanzada», Precio unitario (base imponible) (obligatorio), Porcentaje de descuento (ayuda: Descuento que se propone al añadir el producto a una factura.), Porcentaje de IVA (obligatorio) (ayuda: Valor por defecto en las facturas; se puede cambiar en cada una.).
- Coste de adquisición: Coste unitario (base imponible) (ayuda: Lo que te cuesta adquirir el producto más lo necesario para tenerlo disponible (transporte, aduanas…). Indica la base imponible total de esos costes.) (ayuda: Se propone al añadir el producto a una factura recibida.).
- Control de stock: Habilitar control de stock.

## Facturas emitidas › Detalle

Dirección: /ventas/facturas/:id

- Botones de arriba: «Volver a facturas emitidas»; «Configurar factura»; «Nuevo cliente»; «Guardar cambios».
- Información de la factura: Dirección: Cliente (obligatorio), Tipo de cliente, Número (ayuda: Número que recibió al emitirse.), Serie (obligatorio), Fecha (obligatorio), Vencimiento, «30 días», «60 días», «90 días», «Sin fecha», Tipo de ingreso, Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: Notas en la factura, Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», «Nueva nota», Notas privadas, Etiquetas, «Añadir etiqueta».
- Opciones avanzadas: Fecha de operación, Tipo de operación, Factura emitida en criterio de caja, Operación de arrendamiento de inmuebles.
- Otros: Idioma, Formato numérico.

## Configuración de facturas

Dirección: /configuracion/facturas

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Menú de tres puntos de cada fila: «Establecer por defecto», «Editar serie», «Desactivar serie», «Eliminar serie».
- Sistema de auto-numeración: «Nueva serie».
- Plantilla de factura: Clásica, Clásica Tradicional, Moderna, Moderna Tradicional, Elegante, Elegante Tradicional, Vanguardista, Fuente, Color texto, Color líneas, Color fondo, «Restablecer», Idioma, Formato numérico, Mostrar las unidades de producto (ayuda: Imprime la unidad de medida de cada producto del catálogo junto a la cantidad.), No mostrar los impuestos cuando su importe sea cero (ayuda: Oculta las líneas de IVA, recargo o retención que valen 0 €.), Mostrar fechas de prestación del servicio, Mostrar fecha de operación, Mostrar forma de pago.
- Logotipo de facturas, borradores, presupuestos y albaranes: «Arrastra aquí el logo o haz clic para buscarlo».
- Pie de factura fijo: Texto en todas las facturas.
- Facturas intracomunitarias: Comprobar el NIF-IVA del cliente en el VIES al emitir (ayuda: Si el cliente no se ha comprobado en el trimestre de la factura, se consulta antes de emitirla, y no se emite como intracomunitaria si el VIES dice que su NIF-IVA no es válido. Si el VIES no responde, cuenta la última comprobación.).

## Configuración de facturas borrador

Dirección: /configuracion/facturas-borrador

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Plantilla de factura borrador: Clásica, Clásica Tradicional, Moderna, Moderna Tradicional, Elegante, Elegante Tradicional, Vanguardista, Fuente, Color texto, Color líneas, Color fondo, «Restablecer», Idioma, Formato numérico, Mostrar las unidades de producto, Mostrar fechas de prestación del servicio, Mostrar los precios de los productos/servicios (ayuda: Sin precios, el PDF lista solo los conceptos y cantidades.), Mostrar los impuestos (ayuda: Sin impuestos, el PDF muestra solo la base imponible como total.), Pero esconder los impuestos cuando su importe sea 0.
- Logotipo de facturas borrador: «Configuración de facturas».
- Pie de factura borrador fijo: Texto en todas las facturas borrador.

## Nueva factura borrador

Dirección: /ventas/borradores/nuevo

- Botones de arriba: «Volver a borradores»; «Configurar factura borrador»; «Nuevo cliente»; «Emitir factura»; «Crear factura borrador»; «Más formas de crear»: «Crear e ir a la pantalla de editar», «Crear y enviar».
- Información de la factura borrador: Cliente, Número (obligatorio), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Fecha de validez, «30 días», «60 días», «90 días», «Sin fecha», Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: Notas en la factura borrador, Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», «Nueva nota», Notas privadas, Etiquetas, «Añadir etiqueta».
- Otros: Idioma, Formato numérico.

## Borradores › Detalle

Dirección: /ventas/borradores/:id

- Botones de arriba: «Volver a borradores»; «Configurar factura borrador»; «Nuevo cliente»; «Emitir factura»; «Guardar cambios».
- Información de la factura borrador: Dirección: Cliente, Tipo de cliente (ayuda: Elige cómo actúa el cliente en esta operación. Por ejemplo, un autónomo puede comprar como particular.), Número (obligatorio), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Fecha de validez, «30 días», «60 días», «90 días», «Sin fecha», Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: Notas en la factura borrador, Pago por transferencia, «Gestionar información de la nota · Pago por transferencia», Operación intracomunitaria, «Gestionar información de la nota · Operación intracomunitaria», Añadir cláusula de demora, «Nueva nota», Notas privadas, Etiquetas, «Añadir etiqueta».
- Otros: Idioma, Formato numérico.

## Configuración de albaranes

Dirección: /configuracion/albaranes

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Plantilla de albarán: Clásica, Clásica Tradicional, Moderna, Moderna Tradicional, Elegante, Elegante Tradicional, Vanguardista, Fuente, Color texto, Color líneas, Color fondo, «Restablecer», Idioma, Formato numérico, Mostrar las unidades de producto, Mostrar fechas de prestación del servicio, Mostrar los precios de los productos/servicios.
- Logotipo de albaranes: «Configuración de facturas».
- Pie de albarán fijo: Texto en todos los albaranes.
- Facturar albaranes: Convertir albaranes en facturas conservando todas sus líneas.

## Filtros de listados

Dirección: /configuracion/filtros-de-listados

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Filtro por defecto de los listados de albaranes: Por estado, No filtrar (ayuda: No se aplica ningún filtro de estado por defecto.), Mostrar inicialmente solo albaranes pendientes (ayuda: Se muestran todos los albaranes salvo los facturados y rechazados. Puedes quitar el filtro en el listado.), Por fecha, Mostrar inicialmente solo albaranes del mes en curso (ayuda: Puedes quitar el filtro en el listado o elegir otro periodo.).
- Filtro por defecto de los listados de presupuestos: Mostrar inicialmente solo presupuestos pendientes (ayuda: Se muestran todos los presupuestos salvo los facturados y rechazados. Puedes quitar el filtro en el listado.), Mostrar inicialmente solo presupuestos del mes en curso.

## Albaranes › Detalle

Dirección: /ventas/albaranes/:id

- Botones de arriba: «Volver a albaranes»; «Configurar albarán»; «Nuevo cliente»; «Guardar cambios».
- Información del albarán: Dirección: Cliente (obligatorio), Número (obligatorio), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: lo mismo que en Nuevo albarán.
- Otros: Idioma, Formato numérico.

## Configuración de presupuestos

Dirección: /configuracion/presupuestos

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Plantilla de presupuesto: Clásica, Clásica Tradicional, Moderna, Moderna Tradicional, Elegante, Elegante Tradicional, Vanguardista, Fuente, Color texto, Color líneas, Color fondo, «Restablecer», Idioma, Formato numérico, Mostrar las unidades de producto, Mostrar fechas de prestación del servicio, Mostrar los precios de los productos/servicios, Mostrar los impuestos, Pero esconder los impuestos cuando su importe sea 0.
- Logotipo de presupuestos: «Configuración de facturas».
- Pie de presupuesto fijo: Texto en todos los presupuestos.

## Presupuestos › Detalle

Dirección: /ventas/presupuestos/:id

- Botones de arriba: «Volver a presupuestos»; «Configurar presupuesto»; «Nuevo cliente»; «Guardar cambios».
- Información del presupuesto: Dirección: Cliente, Número (obligatorio), «Obtener número», Serie (obligatorio), Fecha (obligatorio), Fecha de validez, «30 días», «60 días», «90 días», «Sin fecha», Retención.
- Conceptos: lo mismo que en Nueva factura.
- Notas: lo mismo que en Nuevo presupuesto.
- Otros: Idioma, Formato numérico.

## Importar facturas con IA

Dirección: /compras/facturas/importar

- Botones de arriba: «Volver a facturas recibidas».
- «Crear cuenta», «Elegir archivos».

## Facturas recibidas › Detalle

Dirección: /compras/facturas/:id

- Botones de arriba: «Volver a facturas recibidas»; «Nuevo proveedor»; «Guardar cambios».
- «elige un archivo».
- Información de la factura: lo mismo que en Nuevo bien de inversión.
- Conceptos: lo mismo que en Nueva factura.
- Pagos: lo mismo que en Nueva factura recibida.
- Notas: lo mismo que en Nuevo gasto.
- Opciones avanzadas: Fecha de operación, Tipo de operación, Imputación a IVA (ayuda: Parte del IVA que se deduce en los modelos de IVA, si es distinta de la del gasto. Por ejemplo, un coche: 0 % como gasto (se amortiza) y 50 % del IVA.), Proveedor acogido al régimen de criterio de caja (ayuda: El proveedor no ingresa el IVA hasta cobrarlo, y tú no puedes deducirlo hasta pagarlo.), Operación de arrendamiento de inmuebles (ayuda: Alquiler de un local u oficina. Se informa en los modelos 115, 180 y 347 con su situación y referencia catastral.).

## Bienes de inversión › Detalle

Dirección: /compras/bienes-de-inversion/:id

- Botones de arriba: «Volver a bienes de inversión»; «Nuevo proveedor»; «Guardar cambios».
- «Leer Factura TP-26-005318.pdf con IA», «Quitar Factura TP-26-005318.pdf», «elige un archivo».
- Información de la factura: lo mismo que en Nuevo bien de inversión.
- Conceptos: lo mismo que en Nueva factura.
- Información sobre la amortización: Tipo de bien (obligatorio), Método de amortización (ayuda: Un porcentaje del valor cada año, o el valor repartido en un número de años.), Coeficiente anual, Identificador.
- Pagos: lo mismo que en Nueva factura recibida.
- Notas: lo mismo que en Nuevo gasto.

## Importar gastos con IA

Dirección: /compras/gastos/importar

- Botones de arriba: «Volver a gastos».
- «Crear cuenta», «Elegir archivos».

## Gastos › Detalle

Dirección: /compras/gastos/:id

- Botones de arriba: «Volver a gastos»; «Guardar cambios».
- «elige un archivo».
- Datos del gasto: Fecha (obligatorio), Concepto (obligatorio), Importe (obligatorio), Tipo de gasto, Imputación.
- Proveedor: Pagado a, «Nuevo proveedor», Nombre o razón social (obligatorio), NIF, Número, «Regístrala como factura recibida».
- Pago: Pagado.
- Notas: Notas privadas, Etiquetas, «Añadir etiqueta», «Quitar etiqueta».

## Configuración › Impuestos

Dirección: /configuracion/impuestos

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Régimen fiscal: «Cambiar el tipo de empresa», Región fiscal, Método de estimación de IRPF (ayuda: Decide cómo se calcula el rendimiento de tu actividad en los modelos 130 y 100.), Régimen de IVA.
- Actividades económicas: «Añadir actividad».
- Valores por defecto en facturas: IVA de las líneas nuevas, Retención de IRPF (ayuda: Si el cliente tiene una retención en su ficha, se usa la suya.).
- Cuota de autónomos: Cuota mensual (RETA) (ayuda: Se propone al registrar la cuota como gasto y se muestra en el calendario fiscal. Al año: 3.528,00 €.).
- Facturas a clientes sin identificar: Cliente «Clientes varios, «Crear cliente «Clientes varios»».

## Retenciones de alquileres (un trimestre)

Dirección: /impuestos/alquileres?periodo=trimestre

- Botones de arriba: «115 · Trimestral»; «180 · Anual».
- «Fichero para la AEAT», «Presentar el 115».
- Casillas del modelo 115: Mostrar casillas a cero.
- Facturas de alquiler del trimestre: «Cl@ve PIN».

## Retenciones (un trimestre)

Dirección: /impuestos/retenciones?periodo=trimestre

- Botones de arriba: «111 · Trimestral»; «190 · Anual».
- «Fichero para la AEAT», «Presentar el 111».
- Casillas del modelo 111: Mostrar casillas a cero.
- Perceptores del trimestre: «Cl@ve PIN».

## IVA (un trimestre)

Dirección: /impuestos/iva?periodo=trimestre

- Botones de arriba: «303 · Trimestral»; «390 · Anual».
- «Fichero para la AEAT», «Presentar el 303».
- Casillas del modelo 303: Mostrar casillas a cero.
- Documentos del trimestre: «Cl@ve PIN».

## IRPF (un trimestre)

Dirección: /impuestos/irpf?periodo=trimestre

- Botones de arriba: «130 · Trimestral»; «100 · Anual».
- «Fichero para la AEAT», «Presentar el 130».
- Casillas del modelo 130: Mostrar casillas a cero.
- Documentos desde el 1 de enero: «Cl@ve PIN».

## Operaciones intracomunitarias (un trimestre)

Dirección: /impuestos/intracomunitarias?periodo=trimestre

- Botones de arriba: «Trimestral»; «Bimensual»; «Mensual».
- «Fichero para la AEAT», «Presentar el 349».

## IVA (el año)

Dirección: /impuestos/iva?periodo=año

- Botones de arriba: «303 · Trimestral»; «390 · Anual».
- «Fichero para la AEAT», «Presentar el 390».
- Casillas del modelo 390: Mostrar casillas a cero.
- Documentos del año: «Cl@ve PIN», «Calendario del Contribuyente de la Agencia Tributaria».

## IRPF (el año)

Dirección: /impuestos/irpf?periodo=año

- Botones de arriba: «130 · Trimestral»; «100 · Anual».
- «Libros para Renta WEB», «Ir a Renta WEB».
- Apartado D1 y pagos a cuenta: Mostrar casillas a cero.
- Documentos del año: «Calendario del Contribuyente de la Agencia Tributaria».

## Retenciones (el año)

Dirección: /impuestos/retenciones?periodo=año

- Botones de arriba: «111 · Trimestral»; «190 · Anual».
- «Cumplimentar el 190».
- Perceptores: «Cl@ve PIN», «Calendario del Contribuyente de la Agencia Tributaria».

## Retenciones de alquileres (el año)

Dirección: /impuestos/alquileres?periodo=año

- Botones de arriba: «115 · Trimestral»; «180 · Anual».
- «Cumplimentar el 180».
- Arrendadores e inmuebles: «Cl@ve PIN», «Calendario del Contribuyente de la Agencia Tributaria».

## Operaciones con terceras personas (el año)

Dirección: /impuestos/terceras-personas?periodo=año

- «Cumplimentar el 347».
- Declarados: «Configuración › Impuestos», «Cl@ve PIN», «Calendario del Contribuyente de la Agencia Tributaria».

## Formas de cobro y pago

Dirección: /configuracion/formas-de-cobro-y-pago

- Botones de arriba: «Volver a configuración»; «Nueva forma de pago».
- «Todas», «Activas», «Inactivas», «Editar», «Más opciones de Ingreso/Transferencia», «Más opciones de Cuenta principal», «Más opciones de Tarjeta de empresa», «Más opciones de PayPal», «Más opciones de Efectivo».

## Clientes › Detalle

Dirección: /contactos/clientes/:id

- Botones de arriba: «Volver a clientes»; «Nueva factura»; «Editar»; «Más acciones»: «Ver ficha», «Editar contacto», «Nueva factura», «Nuevo presupuesto», «Nuevo albarán», «Adjuntar archivos», «Gestionar etiquetas», «Descargar vCard», «Crear por copia», «Copiar como proveedor», «Eliminar contacto».
- Información básica, Documentos, Informes de facturación, Documentos adjuntos.
- Dirección: «Ver en el mapa».

## Proveedores › Detalle

Dirección: /contactos/proveedores/:id

- Botones de arriba: «Volver a proveedores»; «Nueva factura recibida»; «Editar»; «Más acciones»: «Ver ficha», «Editar contacto», «Nueva factura recibida», «Nuevo gasto», «Adjuntar archivos», «Gestionar etiquetas», «Descargar vCard», «Crear por copia», «Copiar como cliente», «Eliminar contacto».
- Información básica, Documentos, Informes de facturación, Documentos adjuntos.
- Dirección: «Ver en el mapa».
- Datos de contacto: «915 554 320».

## Catálogo de productos y servicios › Detalle

Dirección: /catalogo/productos/:id

- Botones de arriba: «Volver al catálogo»; «Guardar cambios».
- Información del producto: «Quitar la familia», «Cambiar», Nombre (obligatorio), Descripción, Notas privadas, Tipo de unidad, Etiquetas, «Añadir etiqueta», Producto visible (activo).
- Referencias: Código de producto (SKU), Referencia proveedor.
- Precio de venta: «Mostrar edición avanzada», Precio unitario (base imponible) (obligatorio), Porcentaje de descuento, Porcentaje de IVA (obligatorio).
- Coste de adquisición: Coste unitario (base imponible).
- Control de stock: Habilitar control de stock, «configuración del catálogo», «Regularizar stock», Permitir vender sin stock, Activar alarma de stock (ayuda: Cuando el stock baja de las unidades que indiques, el producto aparece en los avisos del inicio hasta que lo marques como leído.), Avisar cuando queden menos de (obligatorio).

## Datos personales

Dirección: /configuracion/datos-personales

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Datos personales: «Elegir imagen de perfil», Nombre (obligatorio), Apellidos, Fecha de nacimiento, Teléfono, Género.
- Novedades por email: Quiero recibir novedades y ofertas (ayuda: Lo nuevo de cuentalibre y sus ofertas. Te das de baja aquí o con el enlace que trae cada uno de esos emails. Nunca vendemos ni cedemos tu email.).

## Credenciales de acceso

Dirección: /configuracion/credenciales

- Botones de arriba: «Volver a configuración».
- Datos de acceso: «Cambiar contraseña», «Activar».
- Cuentas vinculadas: «Desvincular», «Vincular».

## Datos de la empresa

Dirección: /configuracion/empresa

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Datos fiscales: «Autónomo», «Sociedad», NIF (obligatorio) (ayuda: Se comprueba la letra o el dígito de control. Es el que figura en tu alta censal (modelo 036 o 037).), Nombre (obligatorio), Primer apellido (obligatorio), Segundo apellido, Nombre a mostrar en las facturas.
- Dirección fiscal: Dirección, Código postal, Población, Provincia, «Ver en el mapa».
- Contacto: Email, Teléfono, Web, «Configuración de facturas».

## Gestión de usuarios

Dirección: /configuracion/usuarios

- Botones de arriba: «Volver a configuración»; «Nuevo usuario».
- Menú de tres puntos de cada fila: «Editar usuario», «Reenviar invitación», «Desactivar acceso», «Quitar acceso».

## Plantillas de correo

Dirección: /configuracion/plantillas-correo

- Botones de arriba: «Volver a configuración»; «Nueva plantilla».

## Clientes y proveedores

Dirección: /configuracion/clientes-proveedores

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Campos personalizados: Nombre del campo personalizado 1, Nombre del campo personalizado 2.

## Configuración del catálogo

Dirección: /configuracion/catalogo

- Botones de arriba: «Volver a configuración»; «Guardar cambios».
- Campos personalizados: Nombre del campo personalizado 1, Nombre del campo personalizado 2, Nombre del campo personalizado 3, Nombre del campo personalizado 4.
- Productos en facturas, presupuestos y albaranes: Copiar el nombre del producto, Copiar el código y el nombre del producto (ayuda: Por ejemplo: «WEB-LAND - Landing page».), Copiar la descripción del producto en la descripción detallada del concepto.
- Control de stock: Descontar stock en facturas, Descontar stock en albaranes; Valores por defecto: Activar control de stock.
- Borrar catálogo: Borrar también todas las familias y subfamilias, «Borrar elementos».

## Gestión de etiquetas

Dirección: /configuracion/etiquetas

- Botones de arriba: «Volver a configuración»; «Nueva etiqueta».

## Archivos

Dirección: /configuracion/archivos

- Botones de arriba: «Volver a configuración».

## Exportaciones

Dirección: /configuracion/exportaciones

- Botones de arriba: «Volver a configuración».
- Libros registro: Libros registro de IVA e IRPF (ayuda: Los libros oficiales que pide Hacienda si te inspecciona: ingresos, gastos (facturas recibidas y gastos sin factura) y bienes de inversión con su amortización.), Libros de IVA en formato antiguo (ayuda: Facturas emitidas, facturas recibidas y bienes de inversión, en libros separados como se llevaban antes del formato único.), Libro de ingresos y gastos en formato antiguo (ayuda: El libro del IRPF como se llevaba antes del formato único.), Ejercicio, Formato (ayuda: El Excel se abre en Excel, LibreOffice Calc, Numbers o Google Sheets. Con CSV, cada hoja va en su propio archivo dentro de un .zip, separado por punto y coma y con coma decimal.), «Exportar».
- Exportación avanzada: Listado de facturas (emitidas, recibidas y bienes de inversión), Incluir el detalle de las facturas (ayuda: Una hoja con cada concepto de cada factura.), Incluir el detalle de los pagos y cobros, Listado de amortizaciones de bienes de inversión, Listado de gastos, Presupuestos entre las fechas, Desde, Hasta, Incluir el detalle de los presupuestos, Albaranes entre las fechas, Incluir el detalle de los albaranes, Listado de clientes y proveedores, Periodo (ayuda: Las facturas, amortizaciones y gastos que se exportan.) (ayuda: El Excel se abre en Excel, LibreOffice Calc, Numbers o Google Sheets. Con CSV, cada hoja va en su propio archivo dentro de un .zip, separado por punto y coma y con coma decimal.).

## Importaciones

Dirección: /configuracion/importaciones

- Botones de arriba: «Volver a configuración».
- Elige el tipo de datos a importar, «Descargar Excel de ejemplo», «haz clic para buscarlo», «Continuar».

## API y agentes

Dirección: /configuracion/api

- Botones de arriba: «Volver a configuración».

## Ayuda

Dirección: /configuracion/ayuda

- Botones de arriba: «Volver a configuración».
- cuentalibre: «Changelog», «Guía de uso», «Sitio web», «Código fuente», «Copiar email», «Escríbenos», «Comunidad en Discord», «Informar de un problema», «Aviso legal», «Privacidad», «Cookies», «Términos».

## Editar cliente

Dirección: /contactos/clientes/:id/editar

- Botones de arriba: «Volver a la ficha»; «Guardar cambios».
- Datos de facturación: NIF (obligatorio), Nombre o razón social (obligatorio), País, Tipo de cliente.
- Dirección: lo mismo que en Nuevo proveedor.
- Datos de contacto: lo mismo que en Nuevo proveedor.
- Condiciones por defecto: Descuento, Retención, Método de cobro, Notas para nuevos documentos, Pago por transferencia, Operación intracomunitaria; Idioma y formato numérico de sus documentos: Idioma, Formato numérico.
- Otros: lo mismo que en Nuevo cliente.

## Editar proveedor

Dirección: /contactos/proveedores/:id/editar

- Botones de arriba: «Volver a la ficha»; «Guardar cambios».
- Datos de facturación: lo mismo que en Nuevo proveedor.
- Dirección: lo mismo que en Nuevo proveedor.
- Datos de contacto: lo mismo que en Nuevo proveedor.
- Condiciones por defecto: Descuento, Retención, Método de pago.
- Otros: Personalizado 1, Personalizado 2, Notas, Etiquetas, «Añadir etiqueta», «Quitar etiqueta».
