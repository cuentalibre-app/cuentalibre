---
title: "Impuestos"
description: "Cómo calcula cuentalibre tus modelos de IVA, IRPF y retenciones, y cómo los presentas en la sede de la AEAT."
section: guide
order: 5
---

cuentalibre calcula tus impuestos con las facturas y los gastos que registras. Tú revisas cada modelo y lo presentas en la sede electrónica de la AEAT: cuentalibre no presenta nada por ti.

## Resumen y calendario

**Impuestos › Resumen** muestra la próxima presentación, lo que sale a ingresar en cada modelo del año, trimestre a trimestre, y los modelos anuales. Los que no te afectan se marcan con «No te afecta».

**Impuestos › Calendario fiscal** tiene los plazos de cada modelo del año, en cuadrícula o en lista. Con **Mis modelos** ves solo los que te tocan y con **Todos los modelos**, el resto. Si un plazo acaba en fin de semana, pasa al lunes. El calendario también muestra el cargo de la cuota de autónomos.

## Los modelos

Cada apartado de **Impuestos** explica primero qué modelos incluye, quién los presenta y cuándo. **Calcular datos** abre el cálculo del periodo elegido.

| Apartado                   | Trimestral | Anual | Para qué                                                                                                    |
| -------------------------- | ---------- | ----- | ----------------------------------------------------------------------------------------------------------- |
| IVA                        | 303        | 390   | El IVA que cobras menos el que puedes deducir.                                                              |
| IRPF                       | 130        | 100   | El pago a cuenta de lo que llevas ganado en el año, y lo que tu actividad aporta a la renta.       |
| Retenciones                | 111        | 190   | Lo que retienes a los profesionales que te facturan.                                                        |
| Alquileres                 | 115        | 180   | La retención del alquiler de tu local u oficina.                                                            |
| Terceras personas          |            | 347   | Clientes y proveedores con los que superas 3.005,06 € en el año.                                            |
| Intracomunitarias          | 349        |       | Ventas y compras a empresas de otros países de la UE inscritas en el VIES.                                  |

Para ver el anual, elige el año entero en el selector de periodo.

## Pagos a cuenta del IRPF desde 2027

Cada trimestre adelantas parte de tu IRPF con el modelo 130. Hasta 2026 es el 20 % de lo que llevas ganado en el año. Desde 2027 es el **19 %** si dos años antes facturaste menos de 250.000 € o no tenías actividad, y el 20 % en otro caso. cuentalibre lo calcula con tus facturas de ese año. Si no las tiene desde el primer trimestre, o suman 250.000 € o más, te lo pregunta en **Configuración › Impuestos**, en **Pagos a cuenta del IRPF**; si no contestas, usa las facturas que tenga.

Ahí también eliges, para cada año, cómo lo pagas:

- **Lo presento cada trimestre:** el 130 de siempre.
- **No tengo que presentarlo:** el 130 desaparece del calendario, de los avisos y del cierre de trimestre. Compruébalo antes. En 2027 estás exento en cualquiera de estos dos casos:
  - En 2025 facturaste menos de 85.000 € y la cuota diferencial de esa renta salió negativa por al menos lo que pagaste en los 130. Por ejemplo, si pagaste 600 €, tiene que ser de −600 € o menos. Si empezaste ese año, cuenta lo que habrías facturado en el año completo.
  - Eres profesional y al menos el 70 % de los ingresos de tu actividad en 2026 llevaban retención.
- **Me lo cobra Hacienda:** la AEAT calcula el pago con tu renta de dos años antes y lo carga en tu cuenta el último día del plazo. Escribe el importe que publica en su sede los cinco primeros días de cada plazo: cuentalibre lo muestra en el calendario y lo cuenta como pagado en la renta.

El cobro automático se pide a la AEAT con una declaración censal (modelo 036) en la que indicas tu IBAN. Puedes pedirlo si facturaste menos de 250.000 €, pagaste el 130 ese año y la cuota diferencial de la renta salió negativa. Para 2027 el plazo es marzo de 2027; para los años siguientes, diciembre del año anterior. Se renueva solo mientras cumplas los requisitos y no renuncies.

Fuente: [Real Decreto-ley 43/2026, artículo 2](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-24701).

## Revisar y presentar un modelo

La página de cada modelo tiene:

- **El resultado:** a ingresar, a compensar, a devolver o cero, con el plazo para presentarlo.
- Las casillas del modelo, como en el formulario de la AEAT. Haz clic en un importe para copiarlo. Algunas casillas se pueden cambiar a mano; **Volver al valor calculado** deshace el cambio.
- **Qué tiene en cuenta este cálculo:** los supuestos y los casos que cuentalibre no cubre. Léelo la primera vez.
- **Los documentos** que entran en el cálculo, enlazados a cada factura o gasto.

Para presentarlo:

1. Pulsa **Fichero para la AEAT** para descargar el fichero del modelo, si lo tiene.
2. Pulsa **Presentar el 303** (o el modelo que sea): se abre su página en la sede de la AEAT. Entra con certificado digital, DNI electrónico o Cl@ve.
3. Importa el fichero o copia las casillas una a una.
4. Revisa los datos y presenta la declaración. Si sale a ingresar, puedes domiciliar el pago con tu IBAN en la propia sede.

Los modelos 190, 180 y 347 no tienen fichero: se rellenan en la sede (**Cumplimentar el 190**), copiando cada registro desde la página.

Para el modelo 100, **Libros para Renta WEB** descarga tus libros de ingresos y gastos para importarlos, e **Ir a Renta WEB** abre la declaración. cuentalibre solo calcula el apartado de la actividad económica: el resto de la renta (trabajo, ahorro, deducciones…) se completa en Renta WEB.

Después de presentar, cierra el trimestre en **Cierre de trimestres** para que sus cifras no cambien por error. Lo explica [Cerrar un trimestre](/docs/guia/cierre-de-trimestre).

### Si falta algún dato

El fichero necesita algunos datos tuyos. Si faltan, el botón aparece desactivado y te dice qué completar:

- tu NIF, nombre y apellidos, en **Configuración › Datos de la empresa**;
- tu actividad económica, en **Configuración › Impuestos**;
- la provincia de cada proveedor con retención, en su ficha (modelos 111, 190, 115 y 180).

## Configurar tus impuestos

En **Configuración › Impuestos** están:

- **Régimen fiscal:** tipo de empresa, región fiscal, método de estimación del IRPF (directa simplificada o normal) y régimen de IVA. Deciden qué modelos te tocan y cómo se calculan. Si tu régimen no está soportado, cuentalibre te lo indica: puedes llevar tus facturas y gastos igualmente.
- **Pagos a cuenta del IRPF:** desde 2027, si presentas el 130, estás exento o te lo cobra Hacienda. Lo explica [Pagos a cuenta del IRPF desde 2027](#pagos-a-cuenta-del-irpf-desde-2027).
- **Actividades económicas:** tus epígrafes del IAE, de mayor a menor volumen de operaciones. La primera es la principal.
- **Valores por defecto en facturas:** el IVA de las líneas nuevas y la retención de IRPF que se proponen.
- **Cuota de autónomos:** tu cuota mensual, que se propone al registrarla como gasto y se muestra en el calendario.
- **Facturas a clientes sin identificar:** crea un cliente «Clientes varios» para las ventas a particulares sin NIF, que así no se declaran en el 347.

Si no sabes tu régimen o tus epígrafes, están en el modelo 036 o 037 que presentaste al darte de alta en Hacienda.

## Demora en el cobro de facturas

Al guardar el primer cobro o condonación de demora, cuentalibre calcula automáticamente los importes para el IRPF. La estimación por sí sola no genera apuntes. Registra las operaciones antes de cerrar el trimestre al que correspondan.

- El artículo 8 de la Ley 3/2004 reconoce 40 € por operación al incurrir el cliente en mora, sin reclamación previa. Si los incluyes, cuentalibre aplica el [criterio general de devengo de la AEAT](https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c06-rendimientos-actividades-economicas-cuestiones-generales/criterios-imputacion-temporal-componentes-rendimiento-neto/criterio-general-imputacion-fiscal-principio-devengo.html) y los anota una sola vez el día siguiente al vencimiento, aunque se cobren a plazos o se condonen después. Aparecen en el libro de ingresos (SF, I07), en la casilla 01 del 130 y en la 0178 del 100 según el diseño de Renta 2025. La clasificación como otros ingresos de la actividad es una interpretación del criterio general. No hemos localizado una consulta vinculante específica sobre estos 40 €. La condonación no genera automáticamente un gasto deducible.
- Los intereses indemnizatorios se imputan cuando se cuantifican y se acuerda su pago. La aplicación usa la fecha del cobro. La API permite indicar la fecha de un acuerdo anterior. El resumen anual del 100 suma estos intereses para trasladarlos a Renta WEB como otras ganancias patrimoniales de la base general. No entran en el 130. Condonar intereses sin reconocimiento previo no genera una ganancia.
- Este cálculo presupone devengo y derechos ciertos, sin litigio. Si aplicas cobros y pagos, hay una resolución judicial, intereses acordados aún sin cobrar o dudas sobre la recuperación, revisa el caso por separado antes de presentar.
- En operaciones puramente indemnizatorias, ninguno de los dos conceptos modifica la factura, los libros de IVA, los modelos 303 y 390 ni el 347. Si condonas una cantidad ya declarada, revisa su tratamiento antes de modificar períodos anteriores.

Consulta la [Ley 3/2004](https://www.boe.es/buscar/act.php?id=BOE-A-2004-21830), el [criterio de la DGT sobre IVA](https://petete.tributos.hacienda.gob.es/consultas/?num_consulta=V0157-12), la [guía de ganancias patrimoniales de la AEAT](https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c11-ganancias-perdidas-patrimoniales/declaracion-tributacion-ganancias-perdidas-patrimoniales/ganancias-perdidas-patrimoniales-que-integran-general.html) y las [exclusiones del modelo 347](https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/declaraciones-informativas/modelo-347-decla_____racion-anual-operaciones-personas_/operaciones-excluidas-modelo-347.html).

## Qué fecha cuenta

- **Facturas emitidas:** su fecha de emisión.
- **Facturas recibidas:** su fecha contable, que puedes poner en un trimestre posterior si la factura te llega tarde.
- **Gastos:** su fecha.

Si estás en criterio de caja, el IVA cuenta cuando cobras o pagas.
