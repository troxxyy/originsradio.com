'use client'

import { useState, useEffect, useRef, useCallback, type FocusEvent } from 'react';
import dynamic from 'next/dynamic';
import { useWebHaptics } from "web-haptics/react";
import Link from 'next/link';
import PageLayout from '@/components/layout/PageLayout';
import { BLOG_IMAGES, type BlogCard } from './blog-summaries';
import { Swiper, SwiperSlide } from 'swiper/react';
import { FreeMode, Mousewheel, Autoplay } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import 'swiper/css';
import 'swiper/css/free-mode';
import NaturalBackground from '@/components/ui/NaturalBackground';
import { Pause, Play } from 'lucide-react';
import styles from './blog-gallery.module.css';
import BlogImage from './BlogImage';

const ParticlesHeader = dynamic(() => import('@/components/ui/ParticlesHeader'), { ssr: false });

export default function BlogPageClient({ initialBlogs }: { initialBlogs: BlogCard[] }) {
  const blogs = initialBlogs;
  const { trigger } = useWebHaptics();
  const swiperRef = useRef<SwiperType | null>(null);
  const fastSwipeTimer = useRef<NodeJS.Timeout | null>(null);
  const touchStartTime = useRef<number>(0);
  const touchStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [motionPaused, setMotionPaused] = useState(false);
  const [ambientMotion, setAmbientMotion] = useState(false);

  useEffect(() => () => {
    if (fastSwipeTimer.current) clearTimeout(fastSwipeTimer.current);
  }, []);

  const setAutoplay = useCallback((play: boolean) => {
    const swiper = swiperRef.current;
    if (swiper && !swiper.destroyed) {
      if (play) swiper.autoplay.start();
      else {
        swiper.autoplay.stop();
        // stop() cancels future slides, but the current CSS transition would
        // keep moving. Hold its visible position and finish Swiper's transition.
        if (swiper.animating) {
          swiper.translateTo(swiper.getTranslate(), 0, false);
          swiper.wrapperEl.dispatchEvent(new Event('transitionend'));
        }
      }
    }
    setMotionPaused(!play);
  }, []);

  // Stop the drift if the visitor switches on reduced motion while the page is open.
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setAmbientMotion(!query.matches);
      if (query.matches) setAutoplay(false);
    };
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [setAutoplay]);

  // Keyboard focus on an off-screen post brings it to the centre and stops the drift under it.
  const revealFocusedSlide = (event: FocusEvent<HTMLElement>) => {
    const swiper = swiperRef.current;
    const slide = event.currentTarget.closest<HTMLElement>('.swiper-slide');
    if (!swiper || !slide || !event.currentTarget.matches(':focus-visible')) return;
    setAutoplay(false);
    swiper.el.scrollLeft = 0;
    // Using the current DOM order avoids recycling slides under Tab/Shift+Tab.
    swiper.slideTo(swiper.slides.indexOf(slide), 0);
  };

  const handleTouchStart = (swiper: SwiperType, event: MouseEvent | PointerEvent | TouchEvent) => {
    touchStartTime.current = Date.now();
    if ('touches' in event) {
      const touch = event.touches[0];
      touchStartPos.current = { x: touch.clientX, y: touch.clientY };
    } else {
      touchStartPos.current = { x: event.clientX, y: event.clientY };
    }
  };

  const handleTouchEnd = (swiper: SwiperType, event: MouseEvent | PointerEvent | TouchEvent) => {
    const touchEndTime = Date.now();
    let clientX: number, clientY: number;

    if ('changedTouches' in event) {
      const touch = event.changedTouches[0];
      clientX = touch.clientX;
      clientY = touch.clientY;
    } else {
      clientX = event.clientX;
      clientY = event.clientY;
    }

    const deltaTime = touchEndTime - touchStartTime.current;
    const deltaX = Math.abs(clientX - touchStartPos.current.x);
    const deltaY = Math.abs(clientY - touchStartPos.current.y);
    const delta = Math.max(deltaX, deltaY);

    // Determine swipe direction
    const isVertical = deltaY > deltaX;

    // Calculate velocity (pixels per millisecond)
    const velocity = delta / deltaTime;

    // Detect fast swipe (velocity > 1.5 pixels/ms)
    if (velocity > 1.5 && swiper.el) {
      // Remove old classes
      swiper.el.classList.remove('fast-swipe', 'fast-swipe-horizontal', 'fast-swipe-vertical');

      // Add appropriate class based on direction
      if (isVertical) {
        swiper.el.classList.add('fast-swipe', 'fast-swipe-vertical');
      } else {
        swiper.el.classList.add('fast-swipe', 'fast-swipe-horizontal');
      }

      // Remove the classes after animation
      if (fastSwipeTimer.current) {
        clearTimeout(fastSwipeTimer.current);
      }
      fastSwipeTimer.current = setTimeout(() => {
        swiper.el?.classList.remove('fast-swipe', 'fast-swipe-horizontal', 'fast-swipe-vertical');
      }, 500);
    }
  };



  return (
    <>

      <PageLayout showFooter={false}>
        <main className="fixed inset-0 blog-page-bg">
          <NaturalBackground />
          {ambientMotion && !motionPaused && <ParticlesHeader warm />}

          {/* Empty State */}
          {blogs.length === 0 && (
            <div className="flex justify-center items-center h-screen px-4">
              <div className={`${styles.empty} rounded-lg p-8 text-center max-w-md backdrop-blur-sm`}>
                <p className="text-lg">No blog posts published yet. Check back soon!</p>
              </div>
            </div>
          )}

          {/* Blog Content - Swiper Coverflow */}
          {blogs.length > 0 && (
            <div className={`${styles.ourworld} relative z-10`}>
              {/* Background Watermark */}
              <div className="absolute inset-0 flex items-start justify-center pointer-events-none select-none z-0 pt-[145px] sm:pt-[145px]">
                <h1 className={`text-[6rem] sm:text-[15rem] font-bold font-newake whitespace-nowrap ${styles.watermark}`}>
                  <span className="sr-only">Electronic music blog · </span>ORIGINSRADIO
                </h1>
              </div>

              {/* Bottom Tagline */}
              <div className={`absolute bottom-0 left-0 right-0 text-center pointer-events-none z-10 ${styles.caption}`}>
                <p className={`text-base sm:text-xl font-bold leading-relaxed ${styles.tagline}`}>
                  Where the latest music news <br /> meets the culture behind it.
                </p>
              </div>

              <button
                type="button"
                className={styles.motionToggle}
                aria-label="Pause gallery scrolling"
                aria-pressed={motionPaused}
                onClick={() => setAutoplay(motionPaused)}
              >
                {motionPaused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              </button>

              <Swiper
                className={styles.ourworld}
                modules={[FreeMode, Mousewheel, Autoplay]}
                centeredSlides
                slidesPerView="auto"
                spaceBetween={10}
                grabCursor
                loop
                resistance
                resistanceRatio={0.15}
                touchReleaseOnEdges
                speed={1500}
                touchAngle={90}
                touchRatio={1.5}
                autoplay={{
                  delay: 0,
                  disableOnInteraction: false,
                  pauseOnMouseEnter: true,
                  waitForTransition: true,
                }}
                freeMode={{
                  enabled: true,
                  momentum: true,
                  momentumBounce: true,
                  momentumBounceRatio: 4.5,
                  momentumRatio: 3.5,
                  momentumVelocityRatio: 5.0,
                  sticky: false,
                  minimumVelocity: 0.02,
                }}
                mousewheel={{
                  forceToAxis: false,
                  sensitivity: 2.5,
                  thresholdDelta: 1,
                  releaseOnEdges: true,
                  invert: false,
                }}
                onBeforeInit={(swiper) => {
                  // Reduced motion: start still; the toggle can still start the drift on request.
                  if (typeof swiper.params.autoplay === 'object' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    Object.assign(swiper.params.autoplay, { enabled: false });
                    setMotionPaused(true);
                  }
                }}
                onSwiper={(swiper) => { swiperRef.current = swiper; }}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {blogs.flatMap((blog, index) => {
                  const numSpacers = index % 2 === 0 ? 1 : 2;

                  // Calculate starting image index for this blog post
                  const blogImageIndex = index % BLOG_IMAGES.length;

                  const spacers = Array.from({ length: numSpacers }, (_, i) => {
                    // Cycle through images for spacers
                    const spacerImageIndex = (blogImageIndex + i + 1) % BLOG_IMAGES.length;
                    return (
                      <SwiperSlide key={`spacer-${blog.id}-${index}-${i}`}>
                        <div className={`relative w-full h-full ${styles.frame}`} aria-hidden="true">
                          <BlogImage src={BLOG_IMAGES[spacerImageIndex]} fallback={BLOG_IMAGES[blogImageIndex]} />
                          <div className={`absolute inset-0 ${styles.shade}`} />
                        </div>
                      </SwiperSlide>
                    );
                  });

                  return [
                    <SwiperSlide key={blog.id}>
                      <Link
                        href={`/blog/${blog.slug}`}
                        prefetch={false}
                        className={`block h-full ${styles.postLink}`}
                        onClick={() => trigger('light')}
                        onFocus={revealFocusedSlide}
                      >
                        <div className={`relative w-full h-full ${styles.frame}`}>
                          {/* Decorative: the post title below is the link's accessible name. */}
                          <BlogImage src={blog.cover_image_url} fallback={BLOG_IMAGES[blogImageIndex]} eager={index === 0} />
                          <div className={`absolute inset-0 flex items-center justify-center p-6 ${styles.scrim}`}>
                            <h2 className={`text-2xl font-bold font-newake leading-tight text-center ${styles.title}`}>
                              {blog.title}
                            </h2>
                          </div>
                        </div>
                      </Link>
                    </SwiperSlide>,
                    ...spacers
                  ];
                })}
              </Swiper>
            </div>
          )}
        </main>
      </PageLayout>
    </>
  );
}
