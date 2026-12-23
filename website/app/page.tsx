import ContactForm from '@/components/ContactForm';
import DemoVideo from '@/components/DemoVideo';
import FAQSection from '@/components/FAQ';
import Features from '@/components/Features';
import Hero from '@/components/Hero';
import HowItWorks from '@/components/HowItWorks';
import InstallCTA from '@/components/InstallCTA';
import MapsToolkit from '@/components/MapsToolkit';
import Pricing from '@/components/Pricing';
import WhoIsItFor from '@/components/WhoIsItFor';
import { CHROME_STORE_URL, FAQ, SEO, SITE } from '@/content/site';

const jsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE.name,
    url: SITE.url,
    description: SEO.description,
    applicationCategory: 'BrowserApplication',
    operatingSystem: 'Chrome',
    installUrl: CHROME_STORE_URL,
    offers: [
      { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Lifetime', price: '9', priceCurrency: 'USD' },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  },
];

export default function HomePage() {
  return (
    <>
      <Hero />
      <DemoVideo />
      <MapsToolkit />
      <Features />
      <HowItWorks />
      <WhoIsItFor />
      <Pricing />
      <FAQSection />
      <ContactForm />
      <InstallCTA />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
