import type { APIRoute } from "astro";
import { docMarkdownHref, docPages } from "../docs";
import { appLinks, cloudBilling, docSections, sourceUrl } from "../site";

/**
 * A plain-text map of the site for language models (llmstxt.org): what cuentalibre is,
 * what it doesn't do, and every documentation page with its summary.
 */
export const GET: APIRoute = async ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const pages = await docPages();
  const sections = docSections
    .map((section) => {
      const links = pages
        .filter((page) => page.data.section === section.id)
        .map((page) => `- [${page.data.title}](${url(docMarkdownHref(page))}): ${page.data.description}`);
      return links.length > 0 ? `## ${section.label}\n\n${links.join("\n")}` : "";
    })
    .filter(Boolean);
  const cloudPrices = cloudBilling.map((billing) => billing.charged).join(", ");

  const body = `# cuentalibre

> Aplicación de código abierto (AGPL-3.0) de facturación, gastos e impuestos para autónomos en España. Gratis instalada en tu propio servidor, o alojada como cuentalibre Cloud.

- Qué hace: facturas, presupuestos y albaranes; gastos con escáner de tickets; IVA e IRPF de cada trimestre (modelos 303, 130, 111, 115 y 349) y resúmenes anuales (390, 190, 180 y 347); calendario fiscal; cobros, pagos y bancos; API pública para agentes de IA.
- Para quién: autónomos en estimación directa. No cubre módulos (estimación objetiva), la contabilidad de sociedades ni las nóminas.
- Presentación: calcula los modelos casilla a casilla, pero no los presenta; el autónomo los revisa y presenta en la sede de la AEAT. Al activar VERI*FACTU, envía a la AEAT el registro de cada factura con el certificado del negocio; aún no admite recargo de equivalencia ni facturas a clientes varios.
- Precio: gratis en tu servidor (Docker), con todas las funciones. Tarifas de cuentalibre Cloud (sin IVA): ${cloudPrices}. Incluye 30 días de prueba sin tarjeta.
- Datos: se exportan cuando quieras; en Cloud se guardan en la Unión Europea.
- Código fuente: ${sourceUrl}
- Demo con datos de ejemplo, sin cuenta: ${appLinks.demo}

## Sitio

- [Inicio](${url("/")}): qué es cuentalibre, sus funciones, precio y preguntas frecuentes.
- [API en un solo archivo](${url("/docs/api.md")}): la referencia completa de la API, en Markdown.

Cada página de la documentación está también en Markdown, con \`.md\` al final de su dirección; los enlaces de abajo apuntan a esa versión.

${sections.join("\n\n")}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
};
