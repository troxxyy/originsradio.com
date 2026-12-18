'use client'

import Link from "next/link";
import React, { useEffect, useState, useRef } from "react";
import { useWebHaptics } from "web-haptics/react";
import dynamic from "next/dynamic";
import { Ticket, Users, Radio, Navigation, Info, Youtube, Instagram, Cloud, Heart, ShoppingBag } from "lucide-react";
import { OriginsGlass } from "@/components/OriginsGlass";
import { stationBadge } from "./station-badge";
import styles from "./home.module.css";
import { useCurrentRadioSlot } from "@/hooks/use-radio";
import { useIsMobile } from "../../hooks/use-mobile";
import { useOrbActivation } from "@/contexts/OrbActivationContext";
import { MERCH_ENABLED } from "@/lib/site-features";

const Orb = dynamic(() => import("@/components/three/Orb"), {
  ssr: false,
  loading: () => null,
});

type RouteKey = "events" | "fm" | "artists" | "merch" | "blog" | "about" | "thisWeek";

type RouteItem = {
  key: RouteKey;
  href: string;
  icon: React.ElementType;
  text: string;
  isComingSoon?: boolean;
};

const routes: RouteItem[] = ([
  { key: "events", href: "/events", icon: Ticket, text: "Events" },
  { key: "fm", href: "/radio/schedule", icon: Radio, text: "Radio" },
  { key: "artists", href: "/artists", icon: Users, text: "Artists" },
  { key: "merch", href: "/merch", icon: ShoppingBag, text: "Merch" },
  { key: "about", href: "/about", icon: Info, text: "About" },
  { key: "thisWeek", href: "/thisweek", icon: Navigation, text: "This Week" },
] satisfies RouteItem[]).filter((route) => MERCH_ENABLED || route.href !== "/merch");

const socialLinks = [
  { key: 'youtube', icon: Youtube, url: 'https://www.youtube.com/@originsradiotr', label: 'YouTube' },
  { key: 'instagram', icon: Instagram, url: 'https://www.instagram.com/origins.radio/', label: 'Instagram' },
  { key: 'soundcloud', icon: Cloud, url: 'https://on.soundcloud.com/RAQQfrZ27sD539NXA', label: 'SoundCloud' },
  { key: 'support', icon: Heart, url: 'https://nowpayments.io/payment/?iid=5015396769&source=button', label: 'Support' }
];

const HomeHero: React.FC = () => {
  const { trigger } = useWebHaptics();
  const [videoOpacity, setVideoOpacity] = useState(1.0);
  const { currentSlot, isLoading, isError } = useCurrentRadioSlot(5000);
  const isMobile = useIsMobile();
  const { label, onAir: isLive } = stationBadge(currentSlot, isLoading, isError);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { isOrbActive } = useOrbActivation();

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const syncPlayback = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden || motionPreference.matches || connection?.saveData || videoOpacity === 0) {
        video.pause();
        return;
      }
      // Choose one rendition before loading so phones never fetch the desktop video.
      if (!video.getAttribute('src')) {
        video.src = window.matchMedia('(max-width: 767px)').matches
          ? '/media/home/background-mobile-v1.mp4'
          : '/media/home/background-desktop-v1.mp4';
      }
      video.play().catch(() => { /* Autoplay can be blocked by the browser. */ });
    };
    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    motionPreference.addEventListener('change', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      motionPreference.removeEventListener('change', syncPlayback);
    };
  }, [videoOpacity]);

  // Fade out video after 30 seconds when radio is live
  useEffect(() => {
    if (isLive) {
      const fadeTimer = setTimeout(() => {
        setVideoOpacity(0);
      }, 30000); // 30 seconds

      return () => clearTimeout(fadeTimer);
    } else {
      // Reset opacity when not live
      setVideoOpacity(0.7);
    }
  }, [isLive]);

  return (
    <main className={styles.home} data-origins-home="">
      {/* Video Background */}
      <video
        ref={videoRef}
        loop
        muted
        playsInline
        disablePictureInPicture
        preload="none"
        poster="/media/home/poster-v1.jpg"
        width={1280}
        height={720}
        aria-hidden="true"
        className={styles.scene}
        style={{ opacity: videoOpacity }}
        // Prevent video from claiming audio context
        onLoadedMetadata={(e) => {
          const video = e.currentTarget;
          video.muted = true;
          video.volume = 0;
        }}
      />

      <div aria-hidden="true" className={styles.shade} />

      {/* 3D Orb - using mix-blend-mode to show video through */}
      {/* Activated when play or unmute button is pressed */}
      {!isMobile && isOrbActive && (
        <div data-glass-skip="" className="absolute inset-0 z-10 pointer-events-none mix-blend-screen brightness-[90%] saturate-125">
          <Orb className="w-full h-full" />
        </div>
      )}

      <div className={styles.content}>
        <div className={styles.brand}>
          <p className={styles.tagline}>live everyday at 9pm istanbul time</p>
          <h1 className={styles.wordmark}>originsradio</h1>
          <p className={styles.subtitle}>Radio Collective</p>
          <Link
            href="/radio/schedule"
            prefetch={false}
            className={`or-glass ${styles.station}`}
            data-glass-host=""
            data-onair={isLive}
            onClick={() => trigger('light')}
          >
            <OriginsGlass interactive />
            <span aria-hidden="true" className={styles.dot} />
            {label}
            {label !== 'Radio schedule' && <span className="sr-only"> · View radio schedule</span>}
          </Link>
        </div>

        <nav className={`or-glass ${styles.menu}`} aria-label="Main" data-glass-host="">
          <OriginsGlass home />
          {routes.map(({ key, href, icon: Icon, text }) => (
            <Link key={key} href={href} prefetch={false} onClick={() => trigger('light')}>
              <Icon strokeWidth={1.5} aria-hidden="true" />
              {text}
            </Link>
          ))}
        </nav>

        <div className={styles.social}>
          {socialLinks.map(({ key, icon: Icon, url, label }) => (
            <a key={key} href={url} className="or-glass"
              target="_blank" rel="noopener noreferrer" onClick={() => trigger('light')} aria-label={label}>
              <Icon strokeWidth={1.5} aria-hidden="true" />
            </a>
          ))}
        </div>
        <p className={styles.cities}>Ankara <span>•</span> Istanbul <span>•</span> Bali</p>
      </div>
    </main>
  );
};

export default HomeHero;
