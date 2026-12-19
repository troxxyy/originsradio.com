'use client'

import { Home, Info, Users, Ticket, Radio, Navigation as NavigationIcon, BookOpen, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useWebHaptics } from "web-haptics/react";
import { MERCH_ENABLED } from "@/lib/site-features";

const links = [
  { name: "Events", icon: Ticket, href: "/events" },
  { name: "Radio", icon: Radio, href: "/radio/schedule" },
  { name: "Artists", icon: Users, href: "/artists" },
  { name: "Merch", icon: ShoppingBag, href: "/merch" },
  { name: "Blog", icon: BookOpen, href: "/blog" },
  { name: "About", icon: Info, href: "/about" },
  { name: "This Week", icon: NavigationIcon, href: "/thisweek" },
].filter((link) => MERCH_ENABLED || link.href !== "/merch");

const Navigation = () => {
  const pathname = usePathname();
  const { trigger } = useWebHaptics();

  return (
    <nav aria-label="Main" className={cn(
      "fixed top-2 sm:top-4 left-1/2 -translate-x-1/2 z-[70]",
      "flex items-center gap-0.5 sm:gap-1.5 max-w-[calc(100%-0.5rem)]"
    )}>
      {/* Home button */}
      <Link
        href="/"
        prefetch={false}
        aria-label="Home"
        aria-current={pathname === '/' ? 'page' : undefined}
        onClick={() => trigger('light')}
        className={cn(
          "flex shrink-0 items-center justify-center w-11 h-11 rounded-full",
          "bg-black/[0.65] hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
          "border border-white/15 hover:border-white/30",
          "backdrop-blur-xl",
          "transition-all duration-300",
          "motion-safe:hover:scale-105"
        )}
      >
        <Home className="w-4 h-4 text-white/70" strokeWidth={1.5} />
      </Link>

      {/* Other links */}
      <div className={cn(
        "flex min-w-0 items-center sm:gap-1 sm:px-2 py-1 rounded-full overflow-x-auto scrollbar-hide",
        "bg-black/[0.65] border border-white/15",
        "backdrop-blur-xl"
      )}>
        {links.map((link) => {
          const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);

          return (
            <Link
              key={link.name}
              href={link.href}
              prefetch={false}
              aria-label={link.name}
              title={link.name}
              aria-current={pathname === link.href ? 'page' : isActive ? 'location' : undefined}
              onClick={() => trigger('light')}
              className={cn(
                "flex shrink-0 items-center justify-center gap-1.5 w-11 h-11 sm:w-auto sm:px-2 lg:px-3 rounded-full",
                "transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white",
                "hover:bg-white/[0.06]",
                isActive
                  ? "bg-white/15 text-white"
                  : "text-white/75 hover:text-white"
              )}
            >
              <link.icon className="w-4 h-4" strokeWidth={1.5} />
              <span className="text-xs font-medium tracking-wide whitespace-nowrap hidden sm:inline">
                {link.name}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default Navigation;
