// Structured data (schema.org JSON-LD) for the homepage and the service pages.
const SITE = 'https://folio-dizajn.hr/';
const BUSINESS_ID = `${SITE}#business`;

const toScript = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

const businessJsonLd = (json) => toScript({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Folio Dizajn',
      alternateName: ['Folio', 'folio-dizajn.hr'],
      url: SITE,
    },
    {
      '@type': 'ProfessionalService',
      '@id': BUSINESS_ID,
      name: 'Folio Dizajn',
      url: SITE,
      logo: `${SITE}assets/images/logo.png`,
      image: `${SITE}assets/images/preview-image.png`,
      description: json.description,
      telephone: json.landing.phoneHref.replace('tel:', ''),
      email: json.landing.email,
      address: [
        {'@type': 'PostalAddress', addressLocality: 'Zagreb', postalCode: '10000', addressCountry: 'HR'},
        {'@type': 'PostalAddress', streetAddress: 'Jelačića 1', addressLocality: 'Đurđevac', postalCode: '48350', addressCountry: 'HR'},
      ],
      areaServed: {'@type': 'Country', name: 'Hrvatska'},
    },
  ],
});

const serviceJsonLd = (json, page) => toScript({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Service',
      name: page.schemaName,
      description: page.pageDescription,
      url: page.canonical,
      areaServed: page.areaCity ? {'@type': 'City', name: page.areaCity} : {'@type': 'Country', name: 'Hrvatska'},
      provider: {'@type': 'ProfessionalService', '@id': BUSINESS_ID, name: 'Folio Dizajn', url: SITE},
      offers: {'@type': 'Offer', priceSpecification: {'@type': 'PriceSpecification', minPrice: page.minPrice, priceCurrency: 'EUR'}},
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {'@type': 'ListItem', position: 1, name: json.home, item: json.canonical},
        {'@type': 'ListItem', position: 2, name: page.schemaName, item: page.canonical},
      ],
    },
  ],
});

module.exports = {SITE, businessJsonLd, serviceJsonLd};
