import { cloudBilling, discordUrl, redditUrl, sourceUrl } from "./site";

/**
 * Schema.org data for search engines and AI assistants, as JSON-LD. Every value here must
 * be true and visible on the site: no ratings, reviews or claims the pages don't make.
 */
type Node = Record<string, unknown>;

const id = (site: URL, name: string) => new URL(`/#${name}`, site).href;

/** Who publishes cuentalibre, and the site itself: the home page carries both. */
export function siteNodes(site: URL): Node[] {
  return [
    {
      "@type": "Organization",
      "@id": id(site, "organization"),
      name: "cuentalibre",
      url: site.href,
      logo: new URL("/apple-touch-icon.png", site).href,
      // The GitHub organization that holds the repository, and the community's Discord server and subreddit
      sameAs: [sourceUrl.replace(/\/[^/]+$/, ""), discordUrl, redditUrl],
    },
    {
      "@type": "WebSite",
      "@id": id(site, "website"),
      name: "cuentalibre",
      url: site.href,
      inLanguage: "es-ES",
      publisher: { "@id": id(site, "organization") },
    },
  ];
}

const monthly = cloudBilling.find((billing) => billing.id === "monthly")!;

/** The application and its source code, with the two ways to use it and what each costs. */
export function softwareNodes(site: URL, description: string): Node[] {
  return [
    {
      "@type": "SoftwareApplication",
      "@id": id(site, "software"),
      name: "cuentalibre",
      description,
      url: site.href,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Facturación, contabilidad e impuestos para autónomos",
      operatingSystem: "Web",
      inLanguage: "es-ES",
      countriesSupported: "ES",
      isAccessibleForFree: true,
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      image: new URL("/og.png", site).href,
      publisher: { "@id": id(site, "organization") },
      featureList: [
        "Facturas, presupuestos y albaranes ilimitados, con numeración correlativa y PDF",
        "Gastos con su parte deducible y escáner de tickets y facturas",
        "IVA e IRPF de cada trimestre: modelos 303, 130, 111, 115 y 349",
        "Resúmenes anuales: modelos 390, 190, 180 y 347",
        "Calendario fiscal y cierre de trimestre",
        "Cobros, pagos y cuentas bancarias",
        "API pública para agentes de IA y automatizaciones",
        "Instalable en tu propio servidor con Docker",
      ],
      offers: [
        {
          "@type": "Offer",
          name: "Instalación en tu servidor",
          price: "0",
          priceCurrency: "EUR",
          url: new URL("/docs/instalar", site).href,
        },
        {
          "@type": "Offer",
          name: "cuentalibre Cloud",
          price: monthly.perMonth.replace(",", "."),
          priceCurrency: "EUR",
          url: new URL("/#precio", site).href,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: monthly.perMonth.replace(",", "."),
            priceCurrency: "EUR",
            referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "MON" },
            valueAddedTaxIncluded: false,
          },
        },
      ],
    },
    {
      "@type": "SoftwareSourceCode",
      "@id": id(site, "source"),
      name: "cuentalibre",
      codeRepository: sourceUrl,
      programmingLanguage: "TypeScript",
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      targetProduct: { "@id": id(site, "software") },
    },
  ];
}

/** The page's questions and answers, including links. Base escapes the serialized JSON-LD. */
export function faqNode(items: { question: string; answer: string }[]): Node {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

/** The trail from the site to a page, as the page's own breadcrumb shows it. */
export function breadcrumbNode(site: URL, trail: { name: string; path: string }[]): Node {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: new URL(crumb.path, site).href,
    })),
  };
}
