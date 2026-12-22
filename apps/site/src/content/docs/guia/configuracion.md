---
title: "Configuración y cuenta"
label: "Configuración"
description: "Los datos de tu empresa, los usuarios y tu gestoría, las formas de pago, las plantillas, tu plan y tu acceso."
section: guide
order: 9
---

Todo se configura en **Configuración**, al final del menú (en el móvil, en **Más**). En una pantalla ancha, sus opciones quedan en un menú a la izquierda, agrupadas en **Tu usuario**, **Empresa**, **Documentos**, **Fichas y archivos** y **Otras opciones**, y cada una se abre a su lado. En el móvil o en una ventana estrecha ves la misma lista, y cada opción se abre en su propia pantalla.

## Empresa, documentos y fichas

- **Datos de la empresa:** NIF, nombre o razón social, nombre comercial, dirección fiscal y datos de contacto, tal y como salen en tus facturas, con una vista previa.
- **Facturas**, **Facturas borrador**, **Presupuestos** y **Albaranes:** la plantilla del PDF, el logotipo, el pie fijo y qué se muestra en cada documento. En **Facturas** están también las series de numeración y si se comprueba en el VIES al cliente de una factura intracomunitaria al emitirla.
- **Plantillas de correo:** el asunto y el mensaje con los que envías cada tipo de documento. Los datos entre llaves, como `{{numero}}`, se rellenan con los del documento al enviarlo. Puedes marcar una plantilla como la de por defecto.
- **Impuestos:** tu régimen fiscal, tus actividades, los valores por defecto en facturas y tu cuota de autónomos. Lo explica [Impuestos](/docs/guia/impuestos#configurar-tus-impuestos).
- **Formas de cobro y pago:** tus cuentas bancarias, tarjetas, PayPal o efectivo. La que marques **Por defecto** se propone en las facturas nuevas, y el IBAN de tu cuenta sale en ellas. Una forma de pago que ya usas no se puede eliminar, pero sí desactivar.
- **Clientes y proveedores** y **Catálogo:** campos personalizados, cómo pasan los productos a las facturas y el control de stock.
- **Etiquetas:** para clasificar facturas, presupuestos, albaranes, gastos, contactos y productos, y filtrar los listados por ellas. También puedes crearlas al vuelo, al etiquetar un documento.
- **Archivos:** los documentos que has adjuntado, el espacio que ocupan y los que no están adjuntos a nada, para borrarlos.

## Usuarios y gestoría

En **Configuración › Usuarios** das acceso a tu empresa a otras personas:

- **Nuevo usuario:** alguien que trabaja contigo.
- **Invitar a un gestor:** tu gestoría o asesor, que entra con su propio usuario y trabaja con tus datos sin pedirte archivos.

Les llega una invitación por email. Puedes poner una fecha de expiración al acceso, reenviar la invitación, desactivar el acceso o quitarlo. Quien creó la empresa es siempre administrador.

## Otras opciones

- **Filtros de listados:** con qué filtros se abren tus presupuestos y albaranes.
- **API y agentes:** claves para que tus scripts o un asistente de IA trabajen con tus datos. Lo explica [Conectar un agente](/docs/agentes).
- **Exportaciones:** descargar los libros registro, otros listados y el catálogo. Lo explica [Exportar tus datos](/docs/guia/bancos-e-informes#exportar-tus-datos).
- **Importaciones:** importar facturas, gastos y el catálogo desde un Excel. Lo explica [Importar desde otro programa](/docs/guia/bancos-e-informes#importar-desde-otro-programa).

## Ayuda

En **Otras opciones › Ayuda**:

- Arriba ves la versión de cuentalibre que estás usando. Si lo tienes en tu servidor, **Buscar actualización** te dice si hay una más nueva y cómo [actualizar](/docs/instalar#actualizar); cuentalibre también lo comprueba solo una vez al día y te avisa en la campana de **Inicio**.
- **Changelog** abre el [registro de cambios](/changelog) de cada versión, en inglés; **Guía de uso**, esta guía; **Sitio web** y **Código fuente**, la web y el código de cuentalibre.
- **Escríbenos** (en cuentalibre Cloud) abre tu aplicación de correo con la versión en el mensaje. Si no usas una, copia la dirección con el botón de al lado.
- **Informar de un problema** abre un aviso nuevo en el repositorio del código.
- Al final están el aviso legal, la privacidad, las cookies y los términos.

## Tu cuenta

Desde el menú de tu cuenta (tu nombre, abajo en el menú) cambias el tema claro u oscuro y cierras sesión. En **Configuración**, bajo **Tu usuario**:

- **Datos personales:** tu nombre, tu foto y si quieres recibir novedades y ofertas de cuentalibre por email (en cuentalibre Cloud; hace falta tener el email verificado). También te das de baja con el enlace de cada uno de esos emails. Los emails de tu cuenta, como los códigos o los avisos de la prueba, llegan siempre. Cuando la aplicación tiene más de un idioma, eliges el tuyo en **Idioma**; se aplica al momento y solo en ese dispositivo, como el tema. Al final está **Eliminar mi cuenta**: borra tu usuario y las empresas en las que eres el único usuario, con todos sus datos. Exporta antes lo que quieras conservar.
- **Credenciales de acceso:** tu email, tu contraseña, la autenticación por código (un código por email además de la contraseña al entrar) y las cuentas de Google o Apple vinculadas para entrar en un clic.

Si olvidas la contraseña, pulsa **¿La has olvidado?** en la pantalla de entrada y te enviaremos un enlace para elegir otra. Por seguridad, la sesión se cierra tras 8 horas sin actividad.

## Plan y facturación

En cuentalibre Cloud, **Configuración › Plan y facturación** muestra tu plan: los días de prueba que te quedan, tu suscripción, los documentos leídos con IA este mes y las facturas de cuentalibre. **Suscribirte** abre el pago con tarjeta, que pide tu NIF y tu dirección para la factura, y **Gestionar**, junto a «Tu suscripción», te deja cambiar el periodo o la tarjeta, actualizar tus datos de facturación o cancelarla. Solo quien administra la empresa puede cambiar su plan.

Una semana y un día antes de que acabe la prueba te avisamos por email, si aún no te has suscrito. Si la prueba acaba o cancelas la suscripción, tu empresa pasa a solo lectura: tus datos siguen ahí y puedes consultarlos y exportarlos, pero para emitir facturas y registrar gastos tienes que suscribirte. Si sigue en solo lectura 12 meses, la borramos con todos sus datos; antes te avisamos por email seis meses, un mes y una semana antes, para que puedas suscribirte o exportarlos.

Si usas cuentalibre en tu propio servidor, no hay planes de pago: lo usas gratis.

## Certificado de VERI*FACTU

Cada negocio envía sus registros a la AEAT con su propio certificado. Si la función está disponible en tu cuentalibre, los propietarios y administradores pueden abrir **Datos de la empresa** y buscar **Certificado** en el apartado VERI*FACTU, junto al estado de la activación. Guarda primero el NIF de la empresa. Pulsa **Añadir certificado**, selecciona el archivo .p12 o .pfx, escribe su contraseña y pulsa **Instalar**. El NIF del titular o de la empresa representada debe coincidir con el de la ficha. Instalar el certificado por sí solo no activa los envíos.

Antes de activar VERI*FACTU, comprueba qué facturas emites. Mientras esté activo, cuentalibre aún no permite emitir facturas de alquiler de inmuebles, a clientes varios ni con recargo de equivalencia: puedes guardarlas en borrador, pero no emitirlas. Tampoco admite otros regímenes especiales de IVA, salvo el criterio de caja.

Si este año ya has emitido facturas con otro programa, crea antes una serie nueva en **Configuración › Facturas** y márcala por defecto. Así no repites números que ya has usado. Haz lo mismo si vas a seguir facturando con los dos.

Verás el titular, el NIF y la fecha de caducidad. La aplicación avisa cuando quedan 30 y 7 días. Si la instalación tiene correo configurado, también avisa a los propietarios por correo. **Sustituir** conserva el certificado anterior si el nuevo falla. **Retirar** pide confirmación. Si el certificado caduca o se retira, la emisión con VERI*FACTU y los envíos se pausan. Los registros pendientes se conservan para reanudarlos en orden.
