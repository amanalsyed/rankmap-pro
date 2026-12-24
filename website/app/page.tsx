import ContactForm from '@/components/ContactForm';
import DemoVideo from '@/components/DemoVideo';
import FAQSection from '@/components/FAQ';
import Features from '@/components/Features';
import Hero from '@/components/Hero';
import HowItWorks from '@/components/HowItWorks';
import InstallCTA from '@/components/InstallCTA';
import MapsToolkit from '@/components/MapsToolkit';
import Pricing from '@/components/Pricing';
import ScoreMethod from '@/components/ScoreMethod';
import WhoIsItFor from '@/components/WhoIsItFor';
import { CHROME_STORE_URL, FAQ, SEO, SITE } from '@/content/site';
import { ORG_ID, WEBSITE_ID, jsonLd, organizationSchema, websiteSchema } from '@/lib/schema';

const schema = jsonLd([
  organizationSchema,
  websiteSchema,
  {
    '@type': 'WebPage',
    '@id': `${SITE.url}/#webpage`,
    url: SITE.url,
    name: SEO.title,
    description: SEO.description,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': `${SITE.url}/#software` },
    primaryImageOfPage: { '@type': 'ImageObject', url: SEO.ogImage },
  },
  {
    '@type': 'SoftwareApplication',
    '@id': `${SITE.url}/#software`,
    name: SITE.name,
    url: SITE.url,
    description: SEO.description,
    image: SEO.ogImage,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Local SEO',
    operatingSystem: 'Chrome',
    browserRequirements: 'Requires Google Chrome',
    installUrl: CHROME_STORE_URL,
    publisher: { '@id': ORG_ID },
    offers: [
      { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD', url: CHROME_STORE_URL },
      { '@type': 'Offer', name: 'Lifetime', price: '9', priceCurrency: 'USD', url: `${SITE.url}/#pricing` },
    ],
  },
  {
    '@type': 'FAQPage',
    '@id': `${SITE.url}/#faq`,
    mainEntity: FAQ.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  },
]);

export default function HomePage() {
  return (
    <>
      <Hero />
      <DemoVideo />
      <MapsToolkit />
      <Features />
      <ScoreMethod />
      <HowItWorks />
      <WhoIsItFor />
      <Pricing />
      <FAQSection />
      <ContactForm />
      <InstallCTA />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: schema }}
      />
    </>
  );
}
