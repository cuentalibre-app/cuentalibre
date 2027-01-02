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
- **Importaciones:** importar facturas y gastos desde el Excel de otro programa. Lo explica [Importar desde otro programa](/docs/guia/bancos-e-informes#importar-desde-otro-programa).

## Ayuda

En **Otras opciones › Ayuda**:

- Arriba ves la versión de cuentalibre que estás usando. Si lo tienes en tu servidor, **Buscar actualización** te dice si hay una más nueva y cómo [actualizar](/docs/instalar#actualizar); cuentalibre también lo comprueba solo una vez al día y te avisa en la campana de **Inicio**.
- **Changelog** abre el [registro de cambios](/changelog) de cada versión, en inglés; **Guía de uso**, esta guía; **Sitio web** y **Código fuente**, la web y el código de cuentalibre.
- **Escríbenos** (en cuentalibre Cloud) abre tu aplicación de correo con la versión en el mensaje. Si no usas una, copia la dirección con el botón de al lado.
- **Informar de un problema** abre un aviso nuevo en el repositorio del código.
- Al final están el aviso legal, la privacidad, las cookies y los términos.

## Tu cuenta

Desde el menú de tu cuenta (tu nombre, abajo en el menú) cambias el tema claro u oscuro y cierras sesión. En **Configuración**, bajo **Tu usuario**:

- **Datos personales:** tu nombre, tu foto y si quieres recibir novedades y ofertas de cuentalibre por email (en cuentalibre Cloud; hace falta tener el email verificado). También te das de baja con el enlace de cada uno de esos emails. Los emails de tu cuenta, como los códigos o los avisos de la prueba, llegan siempre. En **Idioma** eliges el de la aplicación; se aplica al momento y solo en ese dispositivo, como el tema. El gallego y el inglés están a medias: a su lado ves el porcentaje traducido, y lo que falta sale en español. En **Ayuda a traducir** ves cómo va cada idioma, también el catalán, el valenciano y el euskera, y cada uno te lleva a GitHub, donde se explica cómo colaborar. Al final está **Eliminar mi cuenta**: borra tu usuario y las empresas en las que eres el único usuario, con todos sus datos. Exporta antes lo que quieras conservar.
- **Credenciales de acceso:** tu email, tu contraseña, la autenticación por código (un código por email además de la contraseña al entrar) y las cuentas de Google o Apple vinculadas para entrar en un clic.

Si olvidas la contraseña, pulsa **¿La has olvidado?** en la pantalla de entrada y te enviaremos un enlace para elegir otra. Por seguridad, la sesión se cierra tras 8 horas sin actividad.

## Plan y facturación

En cuentalibre Cloud, **Configuración › Plan y facturación** muestra tu plan: los días de prueba que te quedan, tu suscripción, los documentos leídos con IA este mes y las facturas de cuentalibre. **Suscribirte** abre el pago con tarjeta, que pide tu NIF y tu dirección para la factura, y **Gestionar**, junto a «Tu suscripción», te deja cambiar el periodo o la tarjeta, actualizar tus datos de facturación o cancelarla. Solo quien administra la empresa puede cambiar su plan.

Una semana y un día antes de que acabe la prueba te avisamos por email, si aún no te has suscrito. Si la prueba acaba o cancelas la suscripción, tu empresa pasa a solo lectura: tus datos siguen ahí y puedes consultarlos y exportarlos, pero para emitir facturas y registrar gastos tienes que suscribirte. Si sigue en solo lectura 12 meses, la borramos con todos sus datos; antes te avisamos por email seis meses, un mes y una semana antes, para que puedas suscribirte o exportarlos.

Si usas cuentalibre en tu propio servidor, no hay planes de pago: lo usas gratis.

## VERI*FACTU

Con VERI*FACTU, cuentalibre envía a la AEAT el registro de cada factura al emitirla. Se configura en **Datos de la empresa**, en el apartado VERI*FACTU, y solo pueden hacerlo los propietarios y administradores. En una instalación propia, si no ves el apartado, [falta configurarlo](/docs/instalar#verifactu).

Cada negocio usa su propio certificado. No hacen falta apoderamientos ni trámites previos en la sede de la AEAT.

### Antes de activarlo

- Comprueba qué facturas emites. Con VERI*FACTU activo, cuentalibre aún no permite emitir facturas a clientes varios ni con recargo de equivalencia: puedes guardarlas en borrador, pero no emitirlas. Tampoco admite otros regímenes especiales de IVA, salvo el criterio de caja.
- Solo está disponible para negocios de la Península y Baleares.
- Si este año ya has emitido facturas con otro programa, crea antes una serie nueva en **Configuración › Facturas** y márcala por defecto. Así no repites números que ya has usado. Haz lo mismo si vas a seguir facturando con los dos.

### Instalar el certificado

VERI*FACTU no es obligatorio hasta el 6 de octubre de 2028. Hasta entonces puedes seguir facturando sin activarlo y sin certificado.

1. Guarda el NIF y el nombre fiscal de la empresa.
2. En **Certificado**, pulsa **Añadir certificado**, elige el archivo .p12 o .pfx y escribe su contraseña.
3. Pulsa **Instalar**.

¿Aún no tienes certificado? En **No tengo certificado** tienes los pasos, el enlace a la web de la FNMT y el vídeo **Ver cómo se hace**, que enseña a pedirlo desde casa, con el móvil y el DNI en vigor. Cuesta 2,99 € más impuestos y tarda unas 48 horas hábiles. Usa el mismo ordenador y el mismo usuario de principio a fin, apunta la contraseña que crees y guarda la copia de seguridad al descargarlo: es el archivo que se instala aquí. Si ya tienes uno de la FNMT, expórtalo en lugar de pedir otro: al emitirse el nuevo, el anterior deja de valer.

Una sociedad necesita un certificado de representante: el enlace lleva a la página de la FNMT que explica cuál pedir.

¿Lo tienes instalado en el ordenador y no encuentras el archivo? En **Ya lo tengo en el ordenador**, elige **Mac** o **Windows** para ver un vídeo que enseña a sacarlo. En Windows, marca «Exportar la clave privada»: sin ella, el archivo no sirve.

El NIF del titular, o el de la empresa representada si es un certificado de representante, debe coincidir con el de la ficha. Verás el titular, el NIF y la fecha de caducidad. Instalarlo no activa los envíos.

El certificado se guarda cifrado en el servidor de cuentalibre Cloud o, si usas tu propia instalación, en el tuyo. Solo se usa para enviar y consultar tus registros y para comprobar datos en el censo de la AEAT. La contraseña no se guarda.

### Activar los envíos

Comprueba el emisor y pulsa **Activar VERI*FACTU**. Tras confirmarlo, se envía el registro de cada factura nueva. Las anteriores no cambian.

Al activar, cuentalibre comprueba en el censo de la AEAT el NIF y el nombre del emisor. Si no coinciden, corrige los datos de la empresa. En un entorno de pruebas no se hace esta comprobación.

Desde entonces, una factura emitida no se puede modificar ni eliminar, solo rectificar. En [Estado del registro VERI*FACTU](/docs/guia/facturas#estado-del-registro-verifactu) tienes qué significa cada estado y cómo corregir un registro.

La declaración responsable del programa está en **Declaración responsable**, en la misma página. En cuentalibre Cloud la suscribe quien presta el servicio. En una instalación propia, [la suscribe quien la administra](/docs/instalar#verifactu).

### Renovar o retirar el certificado

La aplicación avisa cuando quedan 30 y 7 días para que caduque. Si la instalación tiene correo configurado, también avisa a los propietarios por correo. Pulsa **Sustituir** para instalar el nuevo: si falla, se conserva el anterior y no hace falta activar otra vez.

**Retirar** borra el certificado y pausa la emisión y los envíos. Los registros pendientes se conservan.

### Si aparece «Suspendido»

No puedes emitir facturas ni se envían los registros pendientes, que se conservan. El apartado indica qué falta:

- **Falta un certificado vigente:** ha caducado, se ha retirado o su NIF no es el del negocio. Instala uno válido.
- **La AEAT ha rechazado el certificado** (error 4112): la AEAT no indica siempre la causa. Comprueba que el certificado está vigente, no está revocado y es del negocio o de su representante, y sustitúyelo. El mismo certificado no reanuda los envíos.
- **Ha cambiado el nombre fiscal, la región o el productor:** comprueba los datos y vuelve a pulsar **Activar VERI*FACTU**.
- **El NIF no es el mismo:** vuelve a poner el NIF con el que activaste VERI*FACTU.
- **Falta la declaración responsable de esta versión:** la suscribe quien administra la instalación.
- VERI*FACTU **no está disponible ahora mismo** (solo en cuentalibre Cloud): no tienes que hacer nada. Vuelve a intentarlo más tarde.

Al resolverlo, los registros pendientes se envían solos y en orden. No vuelvas a emitir las facturas.

### Dejar de usarlo

Pulsa **Solicitar baja**. Hasta el 5 de octubre de 2028 se aplica al momento, pero antes tienen que haberse enviado los registros pendientes. Desde el 6 de octubre de 2028, sigues enviando registros hasta el 31 de diciembre y la baja se comunica en el siguiente envío del año. Si no hay ninguno, no tiene efecto.
