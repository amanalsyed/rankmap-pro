import Link from 'next/link';
import Reveal from './Reveal';
import SectionHeader from './SectionHeader';
import styles from './MapsToolkit.module.css';

const RANK_STEPS = [
  'Open any business in Google Maps and click Check Rank. RankMap Pro fills in the business for you.',
  'Enter the keyword your customers search, such as "emergency plumber".',
  'Drop pins where customers search from, or build a 3×3 grid around the business in one click.',
  'Read the rank at every pin, the competitors that beat it there, and the average rank across the area.',
];

const RANK_RESULTS = [
  'Colour-coded rank at each pin: green for the top 3, yellow for 4–10, red for 11 and below',
  'The competitors ranking above you at each pin, with their rating, reviews and address',
  'An average rank across all pins, with each pin\u2019s distance from the business',
  '1 rank-check pin on the free plan, up to 99 pins on Lifetime',
];

const RANK_GUIDES = [
  { href: '/google-maps-rank-checker', label: 'Google Maps rank checker' },
  { href: '/blog/check-google-maps-ranking', label: 'How to check Google Maps ranking' },
  { href: '/blog/google-3-pack', label: 'What the Google 3-pack is' },
  { href: '/blog/geogrid-rank-tracker', label: 'How a geogrid rank tracker works' },
];

const TOOLS = [
  {
    title: 'GMB audit tool',
    text: 'Click GMB Audit on any listing for a 0–100 score and a list of what to fix, from categories and hours to photos, reviews and posts. Export it as a PDF to send to a client.',
    link: { href: '/blog/google-business-profile-audit', label: 'How to run a Google Business Profile audit' },
  },
  {
    title: 'Google Business Profile optimization',
    text: 'Compare the businesses that outrank you in a category with Local Scan, from quick card scans to deep profile scans, then check your progress with the rank checker.',
    link: { href: '/blog/gbp-optimization', label: 'Read the GBP optimization guide' },
  },
  {
    title: 'Businesses without websites',
    text: 'Scan a niche and city for businesses with no website on their Google Business Profile, scored from 0 to 100 so you know who to contact first.',
    link: { href: '/blog/how-to-find-businesses-without-websites', label: 'How to find businesses without websites' },
  },
];

export default function MapsToolkit() {
  return (
    <section id="rank-checker" className={styles.section}>
      <div className="container">
        <Reveal>
          <SectionHeader
            label="Rank checker"
            title="Check Google Maps rankings from any spot on the map"
            subtitle="Google Maps rankings change from street to street, so a ranking check from one place shows you very little. RankMap Pro checks the same search from as many points as you need, right inside Google Maps."
          />
        </Reveal>

        <Reveal>
          <ul className={styles.guides} aria-label="Rank checking guides">
            {RANK_GUIDES.map((guide) => (
              <li key={guide.href}>
                <Link href={guide.href} className={styles.toolLink}>
                  {guide.label} →
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>

        <div className={styles.columns}>
          <Reveal>
            <article className={styles.panel}>
              <h3>How the rank check works</h3>
              <ol className={styles.steps}>
                {RANK_STEPS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </article>
          </Reveal>
          <Reveal delay={100}>
            <article className={styles.panel}>
              <h3>What you see for each search</h3>
              <ul className={styles.list}>
                {RANK_RESULTS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          </Reveal>
        </div>

        <Reveal>
          <div className={styles.toolsHeader}>
            <SectionHeader
              label="GMB tools"
              title="Google My Business tools that live in Google Maps"
              subtitle="The rank checker works alongside the rest of RankMap Pro, so you can audit, compare and prospect from the same map."
            />
          </div>
        </Reveal>

        <div className={styles.tools}>
          {TOOLS.map((tool, i) => (
            <Reveal key={tool.title} delay={i * 100}>
              <article className={styles.tool}>
                <h3>{tool.title}</h3>
                <p>{tool.text}</p>
                <Link href={tool.link.href} className={styles.toolLink}>
                  {tool.link.label} →
                </Link>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
