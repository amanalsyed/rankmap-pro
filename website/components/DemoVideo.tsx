'use client';

import { useState } from 'react';
import Reveal from './Reveal';
import SectionHeader from './SectionHeader';
import styles from './DemoVideo.module.css';

const YOUTUBE_VIDEO_ID = 'VKg4Frv4Buk';
const VIDEO_TITLE = 'RankMap Pro step-by-step tutorial';

/**
 * Click-to-play video. The page shows only the thumbnail; YouTube's player
 * (about 1 MB of scripts, styles and ad trackers) loads when someone presses play.
 */
export default function DemoVideo() {
  const [playing, setPlaying] = useState(false);

  return (
    <section id="demo" className={styles.section}>
      <div className="container">
        <Reveal>
          <SectionHeader
            label="Demo"
            title="See RankMap Pro in action"
            subtitle="A two-minute, step-by-step tutorial: find leads, audit a profile, compare competitors, and check local rankings."
          />
        </Reveal>

        <Reveal delay={100}>
          <div className={styles.inner}>
            <div className={styles.player}>
              {playing ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${YOUTUBE_VIDEO_ID}?rel=0&modestbranding=1&autoplay=1`}
                  title={VIDEO_TITLE}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  className={styles.poster}
                  onClick={() => setPlaying(true)}
                  aria-label={`Play video: ${VIDEO_TITLE}`}
                >
                  <img
                    src="/demo-poster.webp"
                    alt="Find clients on Google Maps: the RankMap Pro popup listing leads"
                    width={1280}
                    height={720}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className={styles.playIcon} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
