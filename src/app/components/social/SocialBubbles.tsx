'use client'

import { useWebHaptics } from "web-haptics/react";
import { Youtube, Instagram, Cloud, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./SocialBubbles.module.css";

const socialLinks = [
  { key: 'youtube', icon: Youtube, url: 'https://www.youtube.com/@originsradiotr', label: 'YouTube' },
  { key: 'instagram', icon: Instagram, url: 'https://www.instagram.com/origins.radio/', label: 'Instagram' },
  { key: 'soundcloud', icon: Cloud, url: 'https://on.soundcloud.com/RAQQfrZ27sD539NXA', label: 'SoundCloud' },
  { key: 'support', icon: Heart, url: 'https://nowpayments.io/payment/?iid=5015396769&source=button', label: 'Support' }
];

const SocialBubbles = () => {
  const { trigger } = useWebHaptics();

  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+5rem)] left-1/2 -translate-x-1/2 z-[60]">
      <div className={cn("flex items-center gap-1", styles.reveal)}>
        {socialLinks.map((link, index) => {
          const IconComponent = link.icon;

          return (
            <a
              key={link.key}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "flex items-center justify-center w-10 h-10 rounded-full",
                "liquid-glass-pill liquid-glass-bubble",
                "transition-all duration-300",
                "hover:scale-110 hover:-translate-y-1",
                "group",
                styles.bubble
              )}
              style={{
                transitionDelay: `${index * 50}ms`
              }}
              onClick={() => trigger('heavy')}
              aria-label={link.label}
            >
              <IconComponent
                aria-hidden="true"
                className="w-4 h-4 text-white/40 group-hover:text-white/70 group-focus-visible:text-white/70 transition-colors"
                strokeWidth={1.5}
              />
            </a>
          );
        })}
      </div>
    </div>
  );
};

export default SocialBubbles;
