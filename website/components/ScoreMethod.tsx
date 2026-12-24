import Reveal from './Reveal';
import SectionHeader from './SectionHeader';
import styles from './ScoreMethod.module.css';

/** Mirrors the rules in src/audit/scoring.ts (100 points in total). */
const AUDIT_CHECKS = [
  { check: 'Website listed on the profile', points: 15 },
  { check: 'Maps visibility', points: 10 },
  { check: 'Primary category', points: 10 },
  { check: 'Photos', points: 10 },
  { check: 'Reviews (20 or more for full points)', points: 10 },
  { check: 'Secondary categories (2 or more for full points)', points: 8 },
  { check: 'Business hours', points: 8 },
  { check: 'Google Posts', points: 8 },
  { check: 'Phone number', points: 7 },
  { check: 'Address', points: 7 },
  { check: 'Attributes', points: 7 },
];

/** Mirrors src/utils/opportunity-score.ts (capped at 100). */
const OPPORTUNITY_PARTS = [
  {
    part: 'Maps rank',
    max: 30,
    detail:
      '30 in the top 3, 25 in positions 4–10, 18 in 11–20, 10 below that. A business that already gets seen but has no website is losing the most customers.',
  },
  {
    part: 'Profile gaps',
    max: 25,
    detail:
      'A quarter of the points the business misses on its GBP audit score, so a weaker profile scores higher. Unaudited leads get 8.',
  },
  {
    part: 'Contact details',
    max: 37,
    detail:
      'Up to 14 for an email (more when it checks out as verified), 10 for an owner name, 8 for a phone number and 5 for a social or directory profile.',
  },
  {
    part: 'Reputation',
    max: 15,
    detail: 'Up to 10 for review count (50 or more for full points), plus 5 for a rating of 4 stars or higher.',
  },
];

export default function ScoreMethod() {
  return (
    <section id="how-scoring-works" className={styles.section}>
      <div className="container">
        <Reveal>
          <SectionHeader
            label="How scoring works"
            title="How the GMB audit score and Opportunity Score are worked out"
            subtitle="Both scores run from 0 to 100 and come from fixed rules, so you can explain every number to a client."
          />
        </Reveal>

        <div className={styles.columns}>
          <Reveal>
            <article className={styles.panel}>
              <h3>GMB audit score</h3>
              <p>
                The audit checks 11 parts of a Google Business Profile, worth 100 points in total. Each check is
                marked critical, needs improvement or good. A check that can&apos;t be confirmed from the
                profile, such as photos that don&apos;t load, earns part of its points.
              </p>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Check</th>
                    <th scope="col">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {AUDIT_CHECKS.map((row) => (
                    <tr key={row.check}>
                      <td>{row.check}</td>
                      <td>{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          </Reveal>

          <Reveal delay={100}>
            <article className={styles.panel}>
              <h3>Opportunity Score</h3>
              <p>
                Every business with no website on its profile gets an Opportunity Score, made of four parts and
                capped at 100. Leads scoring 75 or more are marked Hot, 55 to 74 Warm, and the rest Cool.
              </p>
              <dl className={styles.parts}>
                {OPPORTUNITY_PARTS.map((row) => (
                  <div key={row.part} className={styles.part}>
                    <dt>
                      {row.part} <span>up to {row.max}</span>
                    </dt>
                    <dd>{row.detail}</dd>
                  </div>
                ))}
              </dl>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
