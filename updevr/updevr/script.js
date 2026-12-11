// ===== EMAILJS INITIALIZATION =====
if (typeof emailjs !== 'undefined') {
  emailjs.init({ publicKey: "OpYGMGSA0FSgkLTuv" });
}

// ===== DEVICE & MOTION PREFERENCES =====
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasCoarsePointer = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const isMobileViewport = () => window.innerWidth <= 768;

// ===== GSAP & SCROLLTRIGGER REGISTRATION =====
if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

// ===== BUTTER-SMOOTH LENIS SCROLL (DESKTOP FINE POINTER ONLY; ZERO scroll-behavior CONFLICT) =====
let lenis = null;

if (typeof Lenis !== 'undefined' && !hasCoarsePointer && !prefersReducedMotion && window.innerWidth > 991) {
  lenis = new Lenis({
    lerp: 0.12,
    wheelMultiplier: 1.0,
    orientation: 'vertical',
    gestureOrientation: 'vertical',
    smoothWheel: true,
    syncTouch: false
  });

  if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
    lenis.on('scroll', () => {
      ScrollTrigger.update();
      if (typeof scheduleScrollUI === 'function') scheduleScrollUI();
    });
    gsap.ticker.add((time) => {
      if (lenis) lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  } else {
    const lenisRaf = (time) => {
      if (lenis) lenis.raf(time);
      requestAnimationFrame(lenisRaf);
    };
    requestAnimationFrame(lenisRaf);
  }
}

// Smooth anchor navigation (works seamlessly with Lenis on desktop & native on mobile)
document.addEventListener('click', (e) => {
  const anchor = e.target.closest('a[href^="#"]');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href || href === '#') return;
  const target = document.querySelector(href);
  if (!target) return;

  e.preventDefault();
  if (lenis) {
    lenis.scrollTo(target, { offset: -72, duration: 0.85 });
  } else {
    target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
  }
});

// ===== SEAMLESS SECTION-BREAK SCROLL SNAP (DESKTOP LENIS) =====
let sectionBreakStops = [];
let snapIdleTimer = null;
let isProgrammaticSnap = false;
let lastWheelDir = 1;

function computeSectionBreakStops() {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const rawStops = [];

  const mainIds = ['hero', 'about', 'skills', 'projects', 'experience', 'contact'];
  mainIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const stopY = id === 'hero' ? 0 : Math.min(Math.max(0, el.offsetTop - 72), maxScroll);
    rawStops.push(stopY);
  });

  // Add invariant natural docking stops for each stacked project card inside #projects
  const grid = document.querySelector('.project-grid');
  if (grid) {
    const visibleCards = Array.from(grid.querySelectorAll('.project-card:not(.hidden)'));
    const gridStyle = window.getComputedStyle(grid);
    const gap = parseFloat(gridStyle.rowGap || gridStyle.gap) || 64;
    let flowY = grid.getBoundingClientRect().top + window.scrollY;

    visibleCards.forEach((card, idx) => {
      const stickyTop = 88 + idx * 20;
      const dockY = Math.min(Math.max(0, Math.round(flowY - stickyTop)), maxScroll);
      if (idx > 0) rawStops.push(dockY);
      flowY += card.offsetHeight + gap;
    });
  }

  rawStops.sort((a, b) => a - b);

  // Deduplicate stops that are closer than 120px to avoid double-snapping
  sectionBreakStops = [];
  rawStops.forEach(y => {
    if (sectionBreakStops.length === 0 || Math.abs(y - sectionBreakStops[sectionBreakStops.length - 1]) >= 120) {
      sectionBreakStops.push(Math.round(y));
    }
  });
}

function isSnapBlocked() {
  if (!lenis || prefersReducedMotion || window.innerWidth <= 991) return true;
  if (document.body.classList.contains('modal-open')) return true;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return true;
  return false;
}

function runSectionBreakSnap() {
  if (isSnapBlocked() || sectionBreakStops.length === 0) return;
  if (Math.abs(lenis.velocity) > 1.4) {
    snapIdleTimer = setTimeout(runSectionBreakSnap, 110);
    return;
  }

  const currentY = window.scrollY || document.documentElement.scrollTop;
  const captureRadius = Math.min(window.innerHeight * 0.34, 280);

  let bestStop = null;
  let bestScore = Infinity;

  for (let i = 0; i < sectionBreakStops.length; i++) {
    const stop = sectionBreakStops[i];
    const delta = stop - currentY;
    const dist = Math.abs(delta);
    if (dist < 6 || dist > captureRadius) continue;

    // Slightly favor the stop in the direction the user was scrolling
    const sameDirection = (delta > 0 && lastWheelDir > 0) || (delta < 0 && lastWheelDir < 0);
    const score = sameDirection ? dist * 0.72 : dist;

    if (score < bestScore) {
      bestScore = score;
      bestStop = stop;
    }
  }

  if (bestStop !== null) {
    isProgrammaticSnap = true;
    lenis.scrollTo(bestStop, {
      duration: 0.62,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      lock: false,
      onComplete: () => {
        isProgrammaticSnap = false;
      }
    });
  }
}

if (lenis) {
  window.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) < 2) return;
    lastWheelDir = e.deltaY > 0 ? 1 : -1;
    isProgrammaticSnap = false;
    clearTimeout(snapIdleTimer);
    snapIdleTimer = setTimeout(runSectionBreakSnap, 180);
  }, { passive: true });

  window.addEventListener('pointerdown', () => {
    clearTimeout(snapIdleTimer);
    isProgrammaticSnap = false;
  }, { passive: true });

  // Clean PageDown / PageUp section-break stepping on desktop
  window.addEventListener('keydown', (e) => {
    if (isSnapBlocked()) return;
    if (e.key !== 'PageDown' && e.key !== 'PageUp') return;

    computeSectionBreakStops();
    if (sectionBreakStops.length === 0) return;

    const currentY = window.scrollY || document.documentElement.scrollTop;
    let targetStop = null;

    if (e.key === 'PageDown') {
      targetStop = sectionBreakStops.find(y => y > currentY + 40);
    } else {
      for (let i = sectionBreakStops.length - 1; i >= 0; i--) {
        if (sectionBreakStops[i] < currentY - 40) {
          targetStop = sectionBreakStops[i];
          break;
        }
      }
    }

    if (targetStop !== undefined && targetStop !== null) {
      e.preventDefault();
      clearTimeout(snapIdleTimer);
      isProgrammaticSnap = true;
      lenis.scrollTo(targetStop, {
        duration: 0.78,
        easing: (t) => 1 - Math.pow(1 - t, 3),
        lock: false,
        onComplete: () => {
          isProgrammaticSnap = false;
        }
      });
    }
  });

  window.addEventListener('load', () => setTimeout(computeSectionBreakStops, 400));
  window.addEventListener('resize', computeSectionBreakStops, { passive: true });
  document.addEventListener('projects:rendered', () => setTimeout(computeSectionBreakStops, 100));
}

// ===== STAT COUNTERS (ALL VIEWPORTS + REDUCED MOTION + SCROLL FALLBACK) =====
function formatStatValue(val, prefix, suffix, decimals) {
  return `${prefix}${val.toFixed(decimals)}${suffix}`;
}

function animateStatElement(el, immediate) {
  if (!el || el.dataset.animated === '1') return;
  const target = parseFloat(el.dataset.target);
  if (Number.isNaN(target)) return;

  const prefix = el.dataset.prefix || '';
  const suffix = el.dataset.suffix || '';
  const decimals = parseInt(el.dataset.decimals, 10) || 0;

  el.dataset.animated = '1';

  if (immediate || prefersReducedMotion) {
    el.textContent = formatStatValue(target, prefix, suffix, decimals);
    return;
  }

  const duration = 1400;
  const startTime = performance.now();
  el.textContent = formatStatValue(0, prefix, suffix, decimals);

  function tick(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = target * eased;
    el.textContent = formatStatValue(current, prefix, suffix, decimals);

    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      el.textContent = formatStatValue(target, prefix, suffix, decimals);
    }
  }

  requestAnimationFrame(tick);
}

let statCountersInitialized = false;
let checkVisibleStats = () => {};

function initStatCounters() {
  if (statCountersInitialized) return;
  statCountersInitialized = true;

  const statEls = Array.from(document.querySelectorAll('.stat-num[data-target]'));
  if (statEls.length === 0) return;

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    statEls.forEach(el => animateStatElement(el, true));
    return;
  }

  const statObs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateStatElement(entry.target, false);
        statObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -20px 0px' });

  statEls.forEach(el => statObs.observe(el));

  checkVisibleStats = () => {
    const winH = window.innerHeight || document.documentElement.clientHeight;
    statEls.forEach(el => {
      if (el.dataset.animated === '1') return;
      const rect = el.getBoundingClientRect();
      if (rect.bottom < 0) {
        animateStatElement(el, true);
        statObs.unobserve(el);
      } else if (rect.top <= winH - 20 && rect.bottom >= 0) {
        animateStatElement(el, false);
        statObs.unobserve(el);
      }
    });
  };

  window.addEventListener('scroll', checkVisibleStats, { passive: true });
  checkVisibleStats();
}

// ===== PAGE LOADER + 3D SPATIAL ZOOM PORTAL ENTRY =====
let loaderStarted = false;
let loaderFinished = false;
let portalTimeline = null;

function finishLoaderEntry() {
  if (loaderFinished) return;
  loaderFinished = true;

  if (portalTimeline) {
    portalTimeline.kill();
    portalTimeline = null;
  }

  const loader = document.getElementById('page-loader');
  if (loader) {
    loader.classList.add('hidden');
  }

  const mainEl = document.getElementById('main-content');
  if (mainEl && typeof gsap !== 'undefined') {
    gsap.set(mainEl, { clearProps: 'transform,opacity' });
  }

  initHeroAnimations();
  initSectionScrollAnimations();
  initProjectStackAnimations();
  initStatCounters();
  checkVisibleStats();
  cacheSectionOffsets();
  computeSectionBreakStops();
  updateScrollUI();
}

function play3DPortalEntry() {
  if (loaderStarted || loaderFinished) return;
  loaderStarted = true;

  const loader = document.getElementById('page-loader');
  if (!loader || prefersReducedMotion || typeof gsap === 'undefined') {
    finishLoaderEntry();
    return;
  }

  const brandStage = loader.querySelector('.loader-brand-stage');
  const mainEl = document.getElementById('main-content');

  // Allow instant skip by clicking anywhere on the loader
  loader.addEventListener('click', finishLoaderEntry, { once: true });

  portalTimeline = gsap.timeline({
    onComplete: finishLoaderEntry
  });

  if (mainEl) {
    gsap.set(mainEl, { scale: 0.93, opacity: 0.25, transformOrigin: 'center top', force3D: true });
  }

  // Clean 3D spatial zoom of UP.dev straight into the live workspace
  if (brandStage) {
    portalTimeline.to(brandStage, {
      scale: 3.2,
      z: 360,
      opacity: 0,
      duration: 0.58,
      ease: 'power3.in',
      force3D: true
    }, 0);
  }

  if (mainEl) {
    portalTimeline.to(mainEl, {
      scale: 1,
      opacity: 1,
      duration: 0.65,
      ease: 'power3.out',
      force3D: true,
      clearProps: 'transform,opacity'
    }, 0.22);
  }

  portalTimeline.to(loader, {
    opacity: 0,
    duration: 0.38,
    ease: 'power2.out'
  }, 0.34);
}

document.addEventListener('DOMContentLoaded', () => {
  initStatCounters();
});

const loaderWaitMs = prefersReducedMotion ? 0 : 620;
if (document.readyState === 'complete') {
  setTimeout(play3DPortalEntry, loaderWaitMs);
} else {
  window.addEventListener('load', () => {
    setTimeout(play3DPortalEntry, loaderWaitMs);
  });
}

// Hard failsafe so page loader never stays stuck
setTimeout(finishLoaderEntry, 2400);

// ===== HERO ENTRANCE TIMELINE =====
function initHeroAnimations() {
  if (typeof gsap === 'undefined' || prefersReducedMotion) return;

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  if (window.innerWidth >= 992) {
    tl.fromTo('.hero-eyebrow', 
      { y: -20, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.8, delay: 0.1 }
    )
    .fromTo('.hero-title .inner', 
      { y: 60, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.85, stagger: 0.1 }, 
      '-=0.5'
    )
    .fromTo('.hero-sub', 
      { y: 15, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.65 }, 
      '-=0.5'
    )
    .fromTo('.hero-actions .btn-fill, .hero-actions .btn-ghost', 
      { y: 15, opacity: 0, scale: 0.96 }, 
      { y: 0, opacity: 1, scale: 1, duration: 0.55, stagger: 0.1 }, 
      '-=0.4'
    )
    .fromTo('.hero-graphic', 
      { scale: 0.88, opacity: 0, y: 30, rotationX: 10 }, 
      { scale: 1, opacity: 1, y: 0, rotationX: 0, duration: 1, ease: 'back.out(1.4)' }, 
      '-=0.6'
    )
    .fromTo('.scroll-cue', 
      { opacity: 0, y: -10 }, 
      { opacity: 1, y: 0, duration: 0.5 }, 
      '-=0.3'
    );
  } else {
    // Mobile / Tablet Hero Entrance
    tl.fromTo('.mobile-title-wrap', 
      { y: 20, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.6, delay: 0.05 }
    )
    .fromTo('.mobile-bento-card', 
      { y: 15, opacity: 0, scale: 0.95 }, 
      { y: 0, opacity: 1, scale: 1, stagger: 0.06, duration: 0.5 }, 
      '-=0.4'
    )
    .fromTo('.mobile-hero-actions', 
      { y: 15, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.5 }, 
      '-=0.3'
    );
  }
}

// ===== SECTION-WISE REVERSIBLE PARALLAX & SCROLL-TRIGGERED GSAP ANIMATIONS =====
let sectionAnimationsInitialized = false;

function initSectionScrollAnimations() {
  if (sectionAnimationsInitialized) return;
  sectionAnimationsInitialized = true;

  // On Mobile or Reduced Motion: Ensure everything is immediately visible and lightweight
  if (isMobileViewport() || prefersReducedMotion) {
    document.querySelectorAll('.sr, .sr-left, .sr-right, .skill-card, .tl-item, .contact-info-item, .contact-form').forEach(el => {
      el.style.opacity = '1';
      el.style.transform = 'none';
      el.classList.add('visible');
    });

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      document.querySelectorAll('.skill-level-bar[data-width]').forEach(bar => {
        bar.style.width = bar.dataset.width + '%';
      });
    } else {
      const skillObs = new IntersectionObserver((entries) => {
        entries.forEach(e => {
          const bar = e.target.querySelector('.skill-level-bar');
          if (bar && bar.dataset.width) {
            bar.style.width = e.isIntersecting ? bar.dataset.width + '%' : '0%';
          }
        });
      }, { threshold: 0.2 });
      document.querySelectorAll('.skill-card').forEach(card => skillObs.observe(card));
    }

    return;
  }

  // On Desktop: Run Reversible Forward/Backward Parallax & ScrollTrigger Reveals
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
    document.querySelectorAll('.skill-level-bar[data-width]').forEach(bar => {
      bar.style.width = bar.dataset.width + '%';
    });
    return;
  }

  const scrubMode = lenis ? true : 0.45;

  // 0. HERO EXIT PARALLAX (Scrubbed 1:1 forward & reverse)
  gsap.to('#hero .hero-graphic', {
    y: -44,
    ease: 'none',
    force3D: true,
    scrollTrigger: {
      trigger: '#hero',
      start: 'top top',
      end: 'bottom top',
      scrub: scrubMode
    }
  });

  gsap.to('#hero .col-lg-7', {
    y: -24,
    ease: 'none',
    force3D: true,
    scrollTrigger: {
      trigger: '#hero',
      start: 'top top',
      end: 'bottom top',
      scrub: scrubMode
    }
  });

  // 1. STATS STRIP (Reversible)
  gsap.fromTo('.stat-item',
    { y: 22, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.07,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '.stats-strip',
        start: 'top 92%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  // 2. ABOUT SECTION (Sticky Avatar Sidebar + Parallax Bio Column, Reversible)
  const aboutTl = gsap.timeline({
    scrollTrigger: {
      trigger: '#about',
      start: 'top 88%',
      toggleActions: 'play none none reverse'
    }
  });

  aboutTl
    .fromTo('#about .about-avatar',
      { x: -32, opacity: 0, scale: 0.96 },
      { x: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'power2.out', force3D: true }
    )
    .fromTo('#about .avatar-chip',
      { scale: 0.6, opacity: 0 },
      { scale: 1, opacity: 1, stagger: 0.08, duration: 0.45, ease: 'back.out(1.6)', force3D: true },
      '-=0.35'
    )
    .fromTo('#about .col-lg-6 > :not(.tech-grid)',
      { y: 22, opacity: 0 },
      { y: 0, opacity: 1, stagger: 0.05, duration: 0.5, ease: 'power2.out', force3D: true },
      '-=0.45'
    )
    .fromTo('#about .tech-item',
      { scale: 0.92, opacity: 0, y: 10 },
      { scale: 1, opacity: 1, y: 0, stagger: 0.03, duration: 0.36, ease: 'power2.out', force3D: true },
      '-=0.25'
    );

  gsap.fromTo('#about .col-lg-6',
    { y: 22 },
    {
      y: -16,
      ease: 'none',
      force3D: true,
      scrollTrigger: {
        trigger: '#about',
        start: 'top bottom',
        end: 'bottom top',
        scrub: scrubMode
      }
    }
  );

  // 3. SKILLS SECTION (Reversible Reveals + Reversible Skill Bars)
  gsap.fromTo('#skills .text-center > *',
    { y: 20, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.06,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#skills',
        start: 'top 86%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  const skillCards = gsap.utils.toArray('#skills .skill-card');
  skillCards.forEach((card, i) => {
    const fromLeft = i % 2 === 0;
    gsap.fromTo(card,
      { x: fromLeft ? -28 : 28, opacity: 0, scale: 0.97 },
      {
        x: 0,
        opacity: 1,
        scale: 1,
        duration: 0.6,
        ease: 'power2.out',
        force3D: true,
        scrollTrigger: {
          trigger: card,
          start: 'top 90%',
          toggleActions: 'play none none reverse'
        }
      }
    );

    const bar = card.querySelector('.skill-level-bar');
    if (bar && bar.dataset.width) {
      gsap.fromTo(bar,
        { width: '0%' },
        {
          width: `${bar.dataset.width}%`,
          duration: 0.9,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 90%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }
  });

  // 4. PROJECTS HEADER & FILTERS (Reversible)
  gsap.fromTo('#projects .container > div:first-child > *',
    { y: 20, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.06,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#projects',
        start: 'top 86%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  gsap.fromTo('.filter-wrap .filter-btn',
    { y: -10, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.04,
      duration: 0.4,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '.filter-wrap',
        start: 'top 90%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  // 5. EXPERIENCE & EDUCATION (Sticky Sidebar + Scrubbed Parallax Timeline, Reversible)
  gsap.fromTo('#experience .col-lg-4 > *',
    { x: -30, opacity: 0 },
    {
      x: 0,
      opacity: 1,
      stagger: 0.07,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#experience',
        start: 'top 86%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  gsap.fromTo('.timeline .tl-item',
    { y: 24, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.08,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '.timeline',
        start: 'top 88%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  gsap.fromTo('#experience .timeline',
    { y: 20 },
    {
      y: -14,
      ease: 'none',
      force3D: true,
      scrollTrigger: {
        trigger: '#experience',
        start: 'top bottom',
        end: 'bottom top',
        scrub: scrubMode
      }
    }
  );

  // 6. CONTACT SECTION (Sticky Contact Sidebar + Smooth Form, Reversible)
  gsap.fromTo('#contact .text-center > *',
    { y: 18, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      stagger: 0.05,
      duration: 0.5,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#contact',
        start: 'top 92%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  gsap.fromTo('.contact-info-item',
    { x: -24, opacity: 0 },
    {
      x: 0,
      opacity: 1,
      stagger: 0.05,
      duration: 0.5,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#contact',
        start: 'top 92%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  gsap.fromTo('.contact-form',
    { y: 22, opacity: 0, scale: 0.985 },
    {
      y: 0,
      opacity: 1,
      scale: 1,
      duration: 0.55,
      ease: 'power2.out',
      force3D: true,
      scrollTrigger: {
        trigger: '#contact',
        start: 'top 92%',
        toggleActions: 'play none none reverse'
      }
    }
  );

  // Refresh ScrollTrigger calculations
  ScrollTrigger.refresh();
}

// ===== STICKY STACKING PROJECT CARDS WITH BOUNCE & REVERSE SCROLL =====
let projectStackTriggers = [];

function initProjectStackAnimations() {
  // Clean up previous project stack triggers before re-binding
  projectStackTriggers.forEach(t => t && t.kill());
  projectStackTriggers = [];

  const visibleCards = Array.from(document.querySelectorAll('.project-card:not(.hidden)'));
  if (visibleCards.length === 0) return;

  // Re-index CSS sticky stacking offsets cleanly for active filter
  visibleCards.forEach((card, idx) => {
    card.style.setProperty('--stack-index', String(idx));
    const inner = card.querySelector('.proj-card-inner');
    if (inner && typeof gsap !== 'undefined') {
      gsap.set(inner, { clearProps: 'transform,opacity,filter' });
    }
  });

  if (prefersReducedMotion || typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
    return;
  }

  const stackScrub = lenis ? true : 0.35;

  visibleCards.forEach((card, idx) => {
    const inner = card.querySelector('.proj-card-inner');
    if (!inner) return;

    // 1. Elastic Bounce-In Entry (GPU-only transform + opacity, reverses smoothly on backward scroll)
    const bounceTween = gsap.fromTo(inner,
      { y: 38, scale: 0.95, opacity: 0.45 },
      {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.68,
        ease: 'back.out(1.6)',
        force3D: true,
        scrollTrigger: {
          trigger: card,
          start: 'top 92%',
          toggleActions: 'play none none reverse'
        }
      }
    );
    if (bounceTween.scrollTrigger) projectStackTriggers.push(bounceTween.scrollTrigger);

    // 2. Scrubbed Stack Depth Compression as next card slides over this one (GPU-only, 1:1 forward & reverse)
    const nextCard = visibleCards[idx + 1];
    if (nextCard) {
      const stackTween = gsap.fromTo(inner,
        { scale: 1, y: 0, opacity: 1 },
        {
          scale: 0.945,
          y: -8,
          opacity: 0.84,
          ease: 'none',
          force3D: true,
          immediateRender: false,
          scrollTrigger: {
            trigger: nextCard,
            start: 'top 86%',
            end: 'top 22%',
            scrub: stackScrub
          }
        }
      );
      if (stackTween.scrollTrigger) projectStackTriggers.push(stackTween.scrollTrigger);
    }
  });

  ScrollTrigger.refresh();
}

// ===== INTERACTIVE HERO CANVAS (CYBER PLEXUS CONSTELLATION) =====
const canvas = document.getElementById('heroCanvas');
if (canvas) {
  const ctx = canvas.getContext('2d');
  let width, height;
  let particles = [];
  let mouse = { x: null, y: null, radius: 180 };
  let isHeroVisible = true;

  function resizeCanvas() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = canvas.parentElement ? canvas.parentElement.offsetHeight : window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  let plexusRafId = null;

  const heroSection = document.getElementById('hero');
  if (heroSection && 'IntersectionObserver' in window) {
    const heroObserver = new IntersectionObserver((entries) => {
      const wasVisible = isHeroVisible;
      isHeroVisible = entries[0].isIntersecting;
      if (isHeroVisible && !wasVisible && !plexusRafId && !prefersReducedMotion) {
        renderPlexus();
      }
    }, { threshold: 0.05 });
    heroObserver.observe(heroSection);
  }

  heroSection?.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  });

  heroSection?.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
  });

  class Particle {
    constructor() {
      this.x = Math.random() * width;
      this.y = 84 + Math.random() * Math.max(height - 84, 100);
      this.vx = (Math.random() - 0.5) * 0.8;
      this.vy = (Math.random() - 0.5) * 0.8;
      this.radius = Math.random() * 2.2 + 1;
      this.colors = ['#ff6b35', '#4cc9f0', '#ffd166', '#98e06e'];
      this.color = this.colors[Math.floor(Math.random() * this.colors.length)];
      this.baseAlpha = Math.random() * 0.55 + 0.25;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;

      if (this.x < 0 || this.x > width) this.vx *= -1;
      if (this.y < 84 || this.y > height) this.vy *= -1;

      // Cursor magnetic push
      if (mouse.x != null && mouse.y != null) {
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < mouse.radius) {
          const force = (mouse.radius - dist) / mouse.radius;
          const dirX = dx / dist;
          const dirY = dy / dist;
          this.x -= dirX * force * 3.5;
          this.y -= dirY * force * 3.5;
        }
      }
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.globalAlpha = this.baseAlpha;
      ctx.shadowBlur = 8;
      ctx.shadowColor = this.color;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // Create responsive particle array
  const isMobileScreen = window.innerWidth < 768;
  const particleCount = isMobileScreen ? 18 : Math.min(Math.floor(window.innerWidth / 16), 80);
  for (let i = 0; i < particleCount; i++) {
    particles.push(new Particle());
  }

  function renderPlexus() {
    if (!isHeroVisible) {
      plexusRafId = null;
      return;
    }

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      particles[i].update();
      particles[i].draw();

      if (!isMobileScreen) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = '#4cc9f0';
            ctx.globalAlpha = (1 - dist / 120) * 0.2;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }
    }

    ctx.globalAlpha = 1;
    if (!prefersReducedMotion) {
      plexusRafId = requestAnimationFrame(renderPlexus);
    } else {
      plexusRafId = null;
    }
  }
  renderPlexus();
}

// ===== TYPEWRITER EFFECT =====
const words = [
  'Full-Stack Web Architect',
  'AI / Data Science Engineer',
  'On-Device AI Inference Specialist',
  'Serverless Cloud Developer',
  'Next-Gen UI/UX Creator'
];
let wordIdx = 0, charIdx = 0, isDeleting = false;
const typeTarget = document.getElementById('typewriter');

function type() {
  if (!typeTarget) return;
  const currentWord = words[wordIdx];
  if (isDeleting) {
    typeTarget.textContent = currentWord.substring(0, charIdx - 1);
    charIdx--;
  } else {
    typeTarget.textContent = currentWord.substring(0, charIdx + 1);
    charIdx++;
  }

  let typeSpeed = isDeleting ? 45 : 90;
  if (!isDeleting && charIdx === currentWord.length) {
    typeSpeed = 2200;
    isDeleting = true;
  } else if (isDeleting && charIdx === 0) {
    isDeleting = false;
    wordIdx = (wordIdx + 1) % words.length;
    typeSpeed = 400;
  }
  setTimeout(type, typeSpeed);
}
if (typeTarget && !prefersReducedMotion) {
  type();
} else if (typeTarget) {
  typeTarget.textContent = words[0];
}

// ===== CUSTOM CURSOR WITH LERP =====
const dot = document.getElementById('cursorDot');
const ring = document.getElementById('cursorRing');
let mx = -100, my = -100, rx = -100, ry = -100;
let ringRafId = null;

function animRing() {
  rx += (mx - rx) * 0.18;
  ry += (my - ry) * 0.18;
  ring.style.left = rx + 'px';
  ring.style.top = ry + 'px';

  if (Math.abs(mx - rx) < 0.15 && Math.abs(my - ry) < 0.15) {
    rx = mx;
    ry = my;
    ring.style.left = rx + 'px';
    ring.style.top = ry + 'px';
    ringRafId = null;
    return;
  }
  ringRafId = requestAnimationFrame(animRing);
}

if (dot && ring && !hasCoarsePointer && !prefersReducedMotion) {
  document.addEventListener('mousemove', e => {
    document.body.classList.add('has-custom-cursor');
    dot.classList.add('active');
    ring.classList.add('active');
    mx = e.clientX;
    my = e.clientY;
    dot.style.left = mx + 'px';
    dot.style.top = my + 'px';
    if (!ringRafId) {
      ringRafId = requestAnimationFrame(animRing);
    }
  });

  document.documentElement.addEventListener('mouseleave', () => {
    dot.classList.remove('active');
    ring.classList.remove('active');
    if (ringRafId) {
      cancelAnimationFrame(ringRafId);
      ringRafId = null;
    }
  });

  window.addEventListener('blur', () => {
    dot.classList.remove('active');
    ring.classList.remove('active');
    if (ringRafId) {
      cancelAnimationFrame(ringRafId);
      ringRafId = null;
    }
  });

  const hoverSelector = 'a, button, .skill-card, .project-card, .tech-item, .filter-btn, .stat-item, .contact-info-item';
  document.addEventListener('mouseover', (e) => {
    if (e.target.closest(hoverSelector)) ring.classList.add('hovered');
  });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest(hoverSelector)) ring.classList.remove('hovered');
  });
}

// ===== SCROLL UTILS (rAF-THROTTLED PROGRESS, NAVBAR, TIMELINE & BACK TO TOP) =====
const progressBar = document.getElementById('progress-bar');
const btt = document.getElementById('backToTop');
const navbar = document.getElementById('navbar');
const navLinks = document.querySelectorAll('.nav-links a');
const sectionIds = ['hero', 'about', 'skills', 'projects', 'experience', 'contact'];
let sectionOffsets = [];
let scrollTicking = false;

function cacheSectionOffsets() {
  sectionOffsets = sectionIds
    .map(id => {
      const el = document.getElementById(id);
      return el ? { id, top: el.offsetTop } : null;
    })
    .filter(Boolean);
}

window.addEventListener('load', cacheSectionOffsets);
window.addEventListener('resize', cacheSectionOffsets, { passive: true });
document.addEventListener('projects:rendered', cacheSectionOffsets);
cacheSectionOffsets();

function updateScrollUI() {
  scrollTicking = false;
  const scrollY = window.scrollY || document.documentElement.scrollTop;
  const maxScroll = document.documentElement.scrollHeight - document.documentElement.clientHeight;
  const ratio = maxScroll > 0 ? Math.min(Math.max(scrollY / maxScroll, 0), 1) : 0;
  const scrolled = ratio * 100;

  if (progressBar) progressBar.style.width = scrolled + '%';
  if (btt) btt.classList.toggle('visible', scrollY > 400);
  if (navbar) navbar.classList.toggle('stuck', scrollY > 60);

  let current = 'hero';
  for (let i = 0; i < sectionOffsets.length; i++) {
    if (scrollY >= sectionOffsets[i].top - 160) {
      current = sectionOffsets[i].id;
    }
  }
  navLinks.forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === '#' + current);
  });

  // Experience Timeline Progress Line & Milestone Dots
  const tlContainer = document.querySelector('.timeline');
  const tlLine = document.getElementById('tlProgressLine');
  if (tlContainer && tlLine) {
    const rect = tlContainer.getBoundingClientRect();
    const winH = window.innerHeight;
    if (rect.top < winH && rect.bottom > 0 && rect.height > 0) {
      const visibleScrolled = Math.min(Math.max((winH * 0.7 - rect.top) / rect.height, 0), 1);
      tlLine.style.transform = `scaleY(${visibleScrolled})`;

      const items = tlContainer.querySelectorAll('.tl-item');
      items.forEach(item => {
        const itemRect = item.getBoundingClientRect();
        item.classList.toggle('active-step', itemRect.top < winH * 0.7);
      });
    }
  }
}

function scheduleScrollUI() {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(updateScrollUI);
  }
}

window.addEventListener('scroll', scheduleScrollUI, { passive: true });

if (btt) {
  btt.addEventListener('click', () => {
    if (lenis) {
      lenis.scrollTo(0, { duration: 0.9 });
    } else {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  });
}

// ===== MOBILE NAV =====
const ham = document.getElementById('hamburger');
const mobileNav = document.getElementById('mobile-nav');
function toggleMobileNav() {
  const isOpen = !mobileNav?.classList.contains('open');
  ham?.classList.toggle('open', isOpen);
  ham?.setAttribute('aria-expanded', String(isOpen));
  mobileNav?.classList.toggle('open', isOpen);
  document.body.style.overflow = isOpen ? 'hidden' : '';
}
function closeMobileNav() {
  ham?.classList.remove('open');
  ham?.setAttribute('aria-expanded', 'false');
  mobileNav?.classList.remove('open');
  document.body.style.overflow = '';
}
ham?.addEventListener('click', toggleMobileNav);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && mobileNav?.classList.contains('open')) {
    closeMobileNav();
  }
});
window.addEventListener('resize', () => {
  if (window.innerWidth >= 992 && mobileNav?.classList.contains('open')) {
    closeMobileNav();
  }
});

// ===== SPOTLIGHT MOUSE TRACKER ON GLASS CARDS (DESKTOP ONLY) =====
if (!hasCoarsePointer && !prefersReducedMotion && window.innerWidth > 768) {
  document.addEventListener('mousemove', (e) => {
    const card = e.target.closest('.spotlight-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
    card.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
  });

  // ===== MAGNETIC BUTTON EFFECT =====
  const magneticSelector = '.magnetic-btn, .nav-cta, .social-btn';
  document.addEventListener('mousemove', (e) => {
    const btn = e.target.closest(magneticSelector);
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    btn.style.transform = `translate(${x * 0.3}px, ${y * 0.3}px) scale(1.05)`;
  });
  document.addEventListener('mouseout', (e) => {
    const btn = e.target.closest(magneticSelector);
    if (!btn || (e.relatedTarget && btn.contains(e.relatedTarget))) return;
    btn.style.transform = 'translate(0px, 0px) scale(1)';
  });

  // ===== INITIALIZE VANILLA-TILT 3D PHYSICS WITH MULTI-LAYER DEPTH =====
  if (typeof VanillaTilt !== 'undefined') {
    VanillaTilt.init(document.querySelectorAll('[data-tilt]'), {
      max: 9,
      speed: 500,
      perspective: 1000,
      glare: true,
      'max-glare': 0.18,
      scale: 1.025,
      easing: 'cubic-bezier(.03,.98,.52,.99)'
    });
  }
}

// ===== PROJECT FILTERING =====
const filterBtns = document.querySelectorAll('.filter-btn');
let activeProjectFilter = 'all';

function applyProjectFilter(filter) {
  activeProjectFilter = filter || 'all';
  const cards = document.querySelectorAll('.project-card');
  cards.forEach(card => {
    const tech = card.dataset.tech || '';
    if (activeProjectFilter === 'all' || tech.includes(activeProjectFilter)) {
      card.classList.remove('hidden');
    } else {
      card.classList.add('hidden');
    }
  });

  initProjectStackAnimations();
  cacheSectionOffsets();
  computeSectionBreakStops();
}

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyProjectFilter(btn.dataset.filter || 'all');
  });
});

document.addEventListener('projects:rendered', () => {
  applyProjectFilter(activeProjectFilter);
});

// ===== PROJECT MODAL LOGIC =====
const fallbackProjectData = {
  'shikshaguard': {
    title: 'Shiksha Guard — AI Infrastructure Validator (Team Project)',
    desc: 'Engineered frontend architecture and integrated REST APIs for a government-facing AI validation system under Samagra Shiksha, resulting in a live pitch to AiKosh officials. Recognized as a featured submission in the national India AI Innovation Challenge 2026.',
    tags: ['React.js', 'FastAPI', 'REST APIs', 'India AI 2026'],
    liveUrl: 'https://shikshaguard-frontend.onrender.com/',
    githubUrl: 'https://github.com/Uttham68/ShikshaGuard'
  },
  'januarydelight': {
    title: 'January Delight — Serverless Ordering & Real-Time Sync Platform',
    desc: 'Architected a serverless ordering platform using Node.js on Cloudflare Workers and RESTful APIs maintaining 99.9% uptime. Features a real-time order pipeline with live admin panel synchronization (<500ms latency) and engineered security layers (XSS, CSRF prevention) safeguarding 100% of user sessions.',
    tags: ['Node.js', 'Cloudflare Workers', 'Python', 'Flask', 'REST APIs', 'Vanilla JS'],
    liveUrl: 'https://www.januarydelight.com/'
  },
  'meecrebit': {
    title: 'meeCrebit — Privacy-First Finance App',
    desc: 'Programmed a privacy-first cross-platform mobile web app with a custom on-device AI inference engine for confidential financial analytics and intelligent budgeting.',
    tags: ['React.js', 'Capacitor', 'Custom AI Engine', 'JavaScript'],
    githubUrl: 'https://github.com/Uttham68/meeCrebit'
  },
  'kinneraimages': {
    title: 'Kinnera Images | AI & Photography Studio',
    desc: "Digital presence for Warangal's premier photography & AI studio featuring dynamic portfolio showcases, mobile-first design, and optimized Core Web Vitals.",
    tags: ['Tailwind CSS', 'JavaScript', 'Production'],
    liveUrl: 'https://kinneraimages.netlify.app/'
  },
  'bingehub': {
    title: 'BingeHub | Anime & TV Tracking Web Application',
    desc: 'Interactive tracker for television shows and anime with dynamic search, status filtering, responsive visual cards, and state persistence.',
    tags: ['HTML5', 'CSS3', 'JavaScript', 'REST APIs'],
    liveUrl: 'https://bingehubz.netlify.app/'
  }
};

function findProjectById(id) {
  const list = window.CURRENT_PROJECTS || window.DEFAULT_PROJECTS || [];
  const match = list.find(p => p.id === id);
  if (match) return match;
  return fallbackProjectData[id] || null;
}

const projectModalEl = document.getElementById('projectModal');
const projectModal = (projectModalEl && typeof bootstrap !== 'undefined') ? new bootstrap.Modal(projectModalEl) : null;
const projectGridEl = document.querySelector('.project-grid');

if (projectGridEl) {
  projectGridEl.addEventListener('click', (e) => {
    if (e.target.closest('.proj-footer')) return;

    const card = e.target.closest('.project-card');
    if (!card || !projectModal) return;

    const id = card.dataset.projectId;
    const data = findProjectById(id);
    if (!data) return;

    document.getElementById('modalTitle').textContent = data.title;
    document.getElementById('modalDesc').textContent = data.desc;

    const liveLink = document.getElementById('modalLiveLink');
    const repoLink = document.getElementById('modalRepoLink');
    const liveUrl = data.liveUrl || data.live || '';
    const repoUrl = data.githubUrl || data.repo || '';

    if (liveUrl) {
      liveLink.href = liveUrl;
      liveLink.style.display = 'inline-flex';
    } else {
      liveLink.style.display = 'none';
    }

    if (repoUrl) {
      repoLink.href = repoUrl;
      repoLink.style.display = 'inline-flex';
    } else {
      repoLink.style.display = 'none';
    }

    const img = card.querySelector('.proj-preview-img');
    if (img) {
      document.getElementById('modalImage').innerHTML = `<img src="${img.src}" alt="${data.title}" />`;
    } else {
      const thumb = card.querySelector('.proj-thumb-inner');
      document.getElementById('modalImage').innerHTML = thumb ? thumb.innerHTML : '';
    }

    const tagsContainer = document.getElementById('modalTags');
    tagsContainer.innerHTML = (data.tags || []).map(t => `<span class="proj-tag">${t}</span>`).join('');

    projectModal.show();
  });
}

// ===== CHAR COUNT =====
const msgArea = document.getElementById('message');
const charCount = document.getElementById('charCount');
if (msgArea && charCount) {
  msgArea.addEventListener('input', () => {
    const len = msgArea.value.length;
    charCount.textContent = len + ' / 1000';
    charCount.style.color = len > 900 ? 'var(--accent)' : 'var(--muted)';
  });
}

// ===== FORM VALIDATION & SUBMIT =====
const contactForm = document.getElementById('contactForm');
const formFeedback = document.getElementById('formFeedback');

function showFormFeedback(html) {
  if (!formFeedback) return;
  formFeedback.innerHTML = html;
  formFeedback.classList.toggle('visible', Boolean(html));
}

function showError(id, show) {
  const el = document.getElementById(id + '-error');
  const input = document.getElementById(id);
  if (el) el.classList.toggle('visible', show);
  if (input) {
    input.classList.toggle('error', show);
    if (show) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }
}
function clearError(id) {
  showError(id, false);
  showFormFeedback('');
}

['fname', 'email', 'subject', 'message'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('input', () => clearError(id));
  el.addEventListener('change', () => clearError(id));
});

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function handleSubmit() {
  const fnameEl = document.getElementById('fname');
  const lnameEl = document.getElementById('lname');
  const emailEl = document.getElementById('email');
  const subjectEl = document.getElementById('subject');
  const messageEl = document.getElementById('message');

  const fname = fnameEl.value.trim();
  const lname = lnameEl ? lnameEl.value.trim() : '';
  const email = emailEl.value.trim();
  const subject = subjectEl.value;
  const message = messageEl.value.trim();

  showFormFeedback('');

  let firstInvalid = null;
  if (!fname) {
    showError('fname', true);
    firstInvalid = firstInvalid || fnameEl;
  }
  if (!validateEmail(email)) {
    showError('email', true);
    firstInvalid = firstInvalid || emailEl;
  }
  if (!subject) {
    showError('subject', true);
    firstInvalid = firstInvalid || subjectEl;
  }
  if (message.length < 20) {
    showError('message', true);
    firstInvalid = firstInvalid || messageEl;
  }

  if (firstInvalid) {
    showFormFeedback('Please fix the highlighted fields above before sending.');
    firstInvalid.focus();
    return;
  }

  if (typeof emailjs === 'undefined') {
    showFormFeedback('Email service is currently unavailable. Please email <a href="mailto:porandlauttham4@gmail.com">porandlauttham4@gmail.com</a> directly.');
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.classList.add('loading');
  btn.disabled = true;

  const templateParams = {
    from_name: fname + (lname ? ' ' + lname : ''),
    from_email: email,
    subject: subject,
    message: message
  };

  emailjs.send("service_lpv5z6v", "template_xrmk6dc", templateParams)
    .then(() => {
      document.getElementById('formContent').style.display = 'none';
      document.getElementById('formSuccess').classList.add('visible');
    })
    .catch((error) => {
      console.error("EmailJS Error:", error);
      showFormFeedback('Unable to send message right now. Please try again or email <a href="mailto:porandlauttham4@gmail.com">porandlauttham4@gmail.com</a>.');
    })
    .finally(() => {
      btn.classList.remove('loading');
      btn.disabled = false;
    });
}

if (contactForm) {
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSubmit();
  });
}

function resetForm() {
  document.getElementById('formContent').style.display = 'block';
  document.getElementById('formSuccess').classList.remove('visible');
  showFormFeedback('');
  ['fname', 'lname', 'email', 'subject', 'message'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
    clearError(id);
  });
  if (charCount) {
    charCount.textContent = '0 / 1000';
    charCount.style.color = 'var(--muted)';
  }
}