/* ==========================================================================
   Optimum Performance — Lead Generation Website
   Tabs, accordion, form validation, scroll effects, translation
   ========================================================================== */

// --- Logo Intro Controller ---
// Plays only when the <head> pre-paint script added .intro-play (refresh / first open).
(function initIntro() {
    const root = document.documentElement;
    const overlay = document.getElementById('intro');
    if (!root.classList.contains('intro-play')) return;
    if (!overlay) { root.classList.remove('intro-play'); return; }

    let finished = false;
    const finish = () => {
        if (finished) return;
        finished = true;
        root.classList.remove('intro-play');          // unlock scroll, reveal nav logo
        overlay.remove();
        document.dispatchEvent(new CustomEvent('intro:done'));
    };

    const skip = () => {
        if (finished) return;
        overlay.classList.add('intro-skipped');        // 200ms opacity fade (CSS)
        setTimeout(finish, 200);
    };

    // Skip inputs: click/tap, scroll attempt, Escape
    overlay.addEventListener('click', skip);
    window.addEventListener('wheel', skip, { passive: true, once: true });
    window.addEventListener('touchmove', skip, { passive: true, once: true });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') skip(); });

    // Final phase: FLIP glide into the nav logo (starts after the wordmark animation + hold)
    let glideStarted = false;
    const glide = () => {
        if (finished || glideStarted) return;
        glideStarted = true;
        try {
            const logo = overlay.querySelector('.intro-logo');
            const target = document.querySelector('.nav-logo img');
            const from = logo.getBoundingClientRect();
            const to = target.getBoundingClientRect();
            if (!to.width || !from.width) throw new Error('unmeasurable');
            const scale = to.height / from.height;
            logo.style.transformOrigin = 'top left';
            logo.style.transition = 'transform 0.8s cubic-bezier(0.65, 0.05, 0.36, 1)';
            logo.style.transform =
                'translate(' + (to.left - from.left) + 'px,' + (to.top - from.top) + 'px) ' +
                'scale(' + scale + ')';
            overlay.classList.add('intro-gliding');    // fades ::before bg (CSS, 0.3s delay)
            logo.addEventListener('transitionend', finish, { once: true });
            setTimeout(finish, 1200);                  // transitionend fallback
        } catch (e) {
            // Fallback: simple fade instead of glide
            overlay.classList.add('intro-skipped');
            setTimeout(finish, 250);
        }
    };

    // Primary trigger: timer matching the CSS timeline (wordmark write-on done ~3.2s + hold).
    // The group's own glow animationend accelerates it if the timeline ran late relative
    // to this script (letter animations bubble up too, so filter by target).
    setTimeout(glide, 3500);
    const wordmark = overlay.querySelector('.wordmark');
    if (wordmark) {
        wordmark.addEventListener('animationend', (e) => {
            if (e.target === wordmark) setTimeout(glide, 300);
        });
    }

    setTimeout(finish, 6000);                          // absolute safety net
})();

document.addEventListener('DOMContentLoaded', () => {

    // --- Device Capability Detection ---
    // Hardware only: the animations this turns off cost CPU, not bandwidth. Network speed
    // must not count here: on 3G Chrome's effectiveType estimate often dips to '2g', which
    // used to freeze the logo marquees and carousels at random. (The pre-paint check in the
    // <head> of both pages also skips the intro on slow / data-saver connections.)
    // deviceMemory is bucketed (0.25/0.5/1/2/4/8 GB) and Chromium-only; <= 2 GB is a budget phone.
    const isLowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
                     (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);

    if (isLowEnd) {
        document.body.classList.add('low-end-device');
    }

    // --- Photo backgrounds: show only once fully loaded ---
    // The stats section uses a CSS background photo. .bg-pending
    // keeps their navy overlay opaque (styles.css) until the photo has downloaded and
    // decoded, then the overlay fades back to its tint. The URL is read from the computed
    // style so the phone/desktop media queries still pick the file. Loading starts when the
    // section is ~1000px away, as the browser would; on error the section just stays navy.
    const photoSections = [...document.querySelectorAll('.section--parallax')];
    const photoObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            photoObserver.unobserve(entry.target);
            const section = entry.target;
            const match = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(section).backgroundImage);
            if (!match) { section.classList.remove('bg-pending'); return; }
            const img = new Image();
            const show = () => section.classList.remove('bg-pending');
            img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(show);
            img.src = match[1];
        });
    }, { rootMargin: '1000px 0px' });
    photoSections.forEach((section) => {
        section.classList.add('bg-pending');
        photoObserver.observe(section);
    });

    const navbar = document.getElementById('navbar');
    const navToggle = document.getElementById('navToggle');
    const navLinks = document.getElementById('navLinks');
    const navAnchors = navLinks.querySelectorAll('a');
    const revealElements = document.querySelectorAll('.reveal');
    const scrollProgress = document.getElementById('scrollProgress');

    // Defer entrance animations while the logo intro is playing
    const whenIntroDone = (fn) => {
        if (document.documentElement.classList.contains('intro-play')) {
            document.addEventListener('intro:done', fn, { once: true });
        } else {
            fn();
        }
    };

    // --- Combined Scroll Handler (RAF-throttled) ---
    // Only sections that have a nav link, paired with it once instead of per frame
    const navSections = [...document.querySelectorAll('section[id], footer[id]')]
        .map(section => ({ section, link: navLinks.querySelector(`a[href="#${section.id}"]`) }))
        .filter(s => s.link);
    let scrollTicking = false;

    // Section bounds and page height are cached and only re-measured when something
    // resizes (ResizeObserver runs right after layout, so its reads are free). The scroll
    // frame itself then reads nothing but scrollY.
    let docHeight = 0;
    const measure = () => {
        docHeight = document.documentElement.scrollHeight - window.innerHeight;
        navSections.forEach(s => {
            s.top = s.section.offsetTop;
            s.bottom = s.top + s.section.offsetHeight;
        });
    };
    measure();
    const hasRO = 'ResizeObserver' in window;
    if (hasRO) {
        // Any section growing (content-visibility first render, images, accordion) resizes body
        new ResizeObserver(() => { measure(); onScroll(); }).observe(document.body);
    }

    const onScroll = () => {
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
            if (!hasRO) measure();
            const scrollTop = window.scrollY;
            const probe = scrollTop + 120;
            // The footer is shorter than the viewport, so the probe never reaches it: at the very bottom, light the last link
            const current = (docHeight > 0 && scrollTop >= docHeight - 2)
                ? navSections[navSections.length - 1]
                : navSections.find(s => probe >= s.top && probe < s.bottom);

            // Progress bar: scaleX is composite-only; animating width re-ran layout every frame
            scrollProgress.style.transform = 'scaleX(' + (docHeight > 0 ? scrollTop / docHeight : 0) + ')';
            navbar.classList.toggle('scrolled', scrollTop > 100);
            navSections.forEach(s => s.link.classList.toggle('active', s === current));

            scrollTicking = false;
        });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // --- Mobile Menu Toggle ---
    navToggle.addEventListener('click', () => {
        navToggle.classList.toggle('active');
        navLinks.classList.toggle('open');
    });

    navAnchors.forEach(anchor => {
        anchor.addEventListener('click', () => {
            navToggle.classList.remove('active');
            navLinks.classList.remove('open');
        });
    });

    document.addEventListener('click', (e) => {
        if (!navbar.contains(e.target) && navLinks.classList.contains('open')) {
            navToggle.classList.remove('active');
            navLinks.classList.remove('open');
        }
    });

    // Escape closes the menu. If focus was inside it, hand it back to the ☰ button:
    // the closed drawer is visibility: hidden, so focus left there would be lost.
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !navLinks.classList.contains('open')) return;
        const focusInMenu = navLinks.contains(document.activeElement);
        navToggle.classList.remove('active');
        navLinks.classList.remove('open');
        if (focusInMenu) navToggle.focus();
    });

    // --- Word-by-Word Title Reveal ---
    const initWordReveal = () => {
        document.querySelectorAll('[data-word-reveal]').forEach(title => {
            if (title.querySelector('.word')) return;
            const nodes = [...title.childNodes];
            title.textContent = '';
            let wordIndex = 0;
            nodes.forEach(node => {
                if (node.nodeName === 'BR') {
                    title.appendChild(document.createElement('br'));
                    return;
                }
                const words = node.textContent.trim().split(/\s+/);
                words.forEach((word) => {
                    if (!word) return;
                    const span = document.createElement('span');
                    span.classList.add('word');
                    span.textContent = word;
                    span.style.transitionDelay = (wordIndex * 0.1) + 's';
                    title.appendChild(span);
                    title.appendChild(document.createTextNode('\u00A0'));
                    wordIndex++;
                });
            });
        });
    };

    initWordReveal();

    // --- Staggered Reveal Animations ---
    const revealNow = (el) => {
        el.querySelectorAll('.word').forEach(word => {
            word.classList.add('word-visible');
        });

        if (el.classList.contains('stagger')) {
            const parent = el.parentElement;
            const staggerChildren = parent.querySelectorAll('.stagger');
            staggerChildren.forEach((child, i) => {
                setTimeout(() => {
                    child.classList.add('visible');
                }, i * 100);
            });
            staggerChildren.forEach(child => revealObserver.unobserve(child));
        } else {
            const delay = parseInt(el.dataset.delay) || 0;
            setTimeout(() => {
                el.classList.add('visible');
            }, delay);
            revealObserver.unobserve(el);
        }
    };

    // An element already on screen when observation starts is shown at once, not left
    // waiting for a scroll. The trigger line sits 60px above the fold and the pre-reveal
    // translateY pushes the box further down, so content in a band that only peeks in under
    // the hero (the pain strip at 100% zoom) would otherwise stay invisible. Measured at rest,
    // without that translate.
    const seenByReveal = new WeakSet();
    const onScreenAtRest = ({ target, boundingClientRect: r }) => {
        if (!r.height) return false;                      // hidden (e.g. inactive tab)
        const shift = new DOMMatrixReadOnly(getComputedStyle(target).transform).m42;
        return r.top - shift < window.innerHeight && r.bottom - shift > 0;
    };

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            const first = !seenByReveal.has(entry.target);
            seenByReveal.add(entry.target);
            if (entry.isIntersecting || (first && onScreenAtRest(entry))) {
                revealNow(entry.target);
            }
        });
    }, {
        root: null,
        rootMargin: '0px 0px -60px 0px',
        threshold: 0.1
    });

    whenIntroDone(() => revealElements.forEach(el => revealObserver.observe(el)));

    // Word reveal for non-.reveal titles
    const wordTitleObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.querySelectorAll('.word').forEach(word => {
                    word.classList.add('word-visible');
                });
                wordTitleObserver.unobserve(entry.target);
            }
        });
    }, { rootMargin: '0px 0px -60px 0px', threshold: 0.1 });

    whenIntroDone(() => {
        document.querySelectorAll('[data-word-reveal]:not(.reveal)').forEach(el => {
            wordTitleObserver.observe(el);
        });
    });

    // --- Hero Particles ---
    const particleContainer = document.getElementById('particles');
    if (particleContainer && !isLowEnd) {
        whenIntroDone(() => {
            const particleCount = window.innerWidth < 768 ? 10 : 30;
            for (let i = 0; i < particleCount; i++) {
                const particle = document.createElement('div');
                particle.classList.add('particle');
                particle.style.left = Math.random() * 100 + '%';
                particle.style.top = (50 + Math.random() * 50) + '%';
                particle.style.width = (2 + Math.random() * 3) + 'px';
                particle.style.height = particle.style.width;
                particle.style.animationDelay = Math.random() * 6 + 's';
                particle.style.animationDuration = (4 + Math.random() * 4) + 's';
                particleContainer.appendChild(particle);
            }
        });
    }

    // --- Section Ambient Shapes ---
    const isMobile = window.innerWidth < 768;
    document.querySelectorAll('.section-shapes').forEach(container => {
        const count = isLowEnd ? 0 : (isMobile ? 2 : 4 + Math.floor(Math.random() * 3));
        for (let i = 0; i < count; i++) {
            const shape = document.createElement('div');
            shape.classList.add('shape');
            const size = 100 + Math.random() * 250;
            shape.style.width = size + 'px';
            shape.style.height = size + 'px';
            shape.style.left = (Math.random() * 120 - 10) + '%';
            // Spread shapes across full range including edges that cross into adjacent sections
            const edgeBias = Math.random();
            if (edgeBias < 0.3) {
                shape.style.top = (-15 + Math.random() * 30) + '%'; // near top edge
            } else if (edgeBias > 0.7) {
                shape.style.top = (70 + Math.random() * 30) + '%'; // near bottom edge
            } else {
                shape.style.top = (20 + Math.random() * 60) + '%'; // middle
            }
            shape.style.animationDelay = (Math.random() * 10) + 's';
            shape.style.animationDuration = (20 + Math.random() * 20) + 's';
            container.appendChild(shape);
        }
    });

    // --- Stats Counter Animation ---
    const statNumbers = document.querySelectorAll('.stat-number[data-count]');

    const counterObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                const target = parseInt(el.dataset.count);
                const duration = 2000;
                const startTime = performance.now();

                const animate = (currentTime) => {
                    const elapsed = currentTime - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);
                    el.textContent = Math.floor(target * eased);
                    if (progress < 1) {
                        requestAnimationFrame(animate);
                    } else {
                        el.textContent = target;
                    }
                };

                requestAnimationFrame(animate);
                counterObserver.unobserve(el);
            }
        });
    }, { rootMargin: '0px 0px -60px 0px', threshold: 0.1 });

    statNumbers.forEach(el => counterObserver.observe(el));

    // --- Pause looping animations while off-screen ---
    // Infinite CSS animations (marquees, hero particles/rings, section shapes) cost style
    // work every frame even when nobody can see them; paused animations cost nothing.
    const loopers = document.querySelectorAll('.logo-marquee, .hero-particles, .hero-ambient, .section-shapes');
    if (loopers.length) {
        const loopObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                entry.target.classList.toggle('is-paused', !entry.isIntersecting);
            });
        }, { rootMargin: '100px 0px' });

        loopers.forEach(el => loopObserver.observe(el));
    }

    // --- Preload marquee logos ---
    // loading="lazy" respects the marquee's overflow clip, so each logo would only start
    // downloading as it slides into the visible strip and arrive as a blank gap. Once a strip
    // nears the viewport, load all of its logos at once (they are small WebPs).
    const marquees = document.querySelectorAll('.logo-marquee');
    if (marquees.length && 'IntersectionObserver' in window) {
        const preloadObserver = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
                obs.unobserve(entry.target);
            });
        }, { rootMargin: '800px 0px' });
        marquees.forEach(el => preloadObserver.observe(el));
    }

    // --- Carousels (testimonials, services) ---
    // Endless loop: a full set of cloned cards sits on each side of the real ones. Native
    // scroll-snap does the sliding (and touch swipe); once a scroll settles inside a clone
    // set, the track jumps invisibly back to the matching real card.
    document.querySelectorAll('[data-carousel]').forEach(carousel => {
        const track = carousel.querySelector('[data-carousel-track]');
        const cards = Array.from(track.children);
        const total = cards.length;
        const prevBtn = carousel.querySelector('[data-carousel-prev]');
        const nextBtn = carousel.querySelector('[data-carousel-next]');
        const dotsWrap = carousel.querySelector('[data-carousel-dots]');
        const isRTL = getComputedStyle(track).direction === 'rtl';
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (total < 2) return;

        const makeClone = (card) => {
            const clone = card.cloneNode(true);
            // Hidden from screen readers and Tab order, but not `inert`: clones are visible
            // when the loop wraps, and inert would kill their hover and click.
            clone.setAttribute('aria-hidden', 'true');
            clone.querySelectorAll('a, button, input, select, textarea, [tabindex]')
                .forEach(el => el.setAttribute('tabindex', '-1'));
            return clone;
        };
        track.prepend(...cards.map(makeClone));
        track.append(...cards.map(makeClone));
        const slides = Array.from(track.children);

        // Section may be un-laid-out under content-visibility: auto, so never return 0
        const step = () => Math.max(1, Math.abs(slides[1].offsetLeft - slides[0].offsetLeft));
        const rawIndex = () => Math.round(Math.abs(track.scrollLeft) / step());
        const toLeft = (i) => (isRTL ? -1 : 1) * i * step();
        let active = 0;

        const jump = (i) => {
            track.style.scrollBehavior = 'auto';
            track.scrollLeft = toLeft(i);
            track.style.scrollBehavior = '';
        };
        const goTo = (i) => {
            if (reduceMotion) jump(i);
            else track.scrollTo({ left: toLeft(i), behavior: 'smooth' });
        };
        const move = (delta) => goTo(rawIndex() + delta);

        const dots = cards.map((_, n) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'carousel-dot';
            dot.setAttribute('aria-label', `${n + 1} / ${total}`);
            dot.addEventListener('click', () => {
                stopAutoplay();
                // Shortest way round the circle
                let d = n - active;
                if (d > total / 2) d -= total;
                if (d < -total / 2) d += total;
                move(d);
            });
            dotsWrap.appendChild(dot);
            return dot;
        });

        const update = () => {
            active = ((rawIndex() - total) % total + total) % total;
            dots.forEach((dot, n) => dot.setAttribute('aria-current', n === active ? 'true' : 'false'));
        };

        // Back into the real set once motion stops
        const settle = () => {
            const i = rawIndex();
            if (i < total || i >= total * 2) jump(total + active);
        };
        const recenter = () => { jump(total + active); update(); };

        // Autoplay: advance every 7s. Paused on hover/focus or off-screen,
        // stopped for good once the visitor navigates themselves.
        let timer = null;
        let inView = false;
        let hovering = false;
        let stopped = reduceMotion || isLowEnd;

        const tick = () => {
            if (!inView || hovering || document.hidden) return;
            move(1);
        };
        const syncAutoplay = () => {
            const run = !stopped && inView;
            if (run && !timer) timer = setInterval(tick, 7000);
            if (!run && timer) { clearInterval(timer); timer = null; }
        };
        const stopAutoplay = () => { stopped = true; syncAutoplay(); };

        prevBtn.addEventListener('click', () => { stopAutoplay(); move(-1); });
        nextBtn.addEventListener('click', () => { stopAutoplay(); move(1); });
        track.addEventListener('pointerdown', stopAutoplay);
        track.addEventListener('wheel', stopAutoplay, { passive: true });
        track.addEventListener('keydown', stopAutoplay);
        carousel.addEventListener('mouseenter', () => { hovering = true; });
        carousel.addEventListener('mouseleave', () => { hovering = false; });
        carousel.addEventListener('focusin', () => { hovering = true; });
        carousel.addEventListener('focusout', () => { hovering = false; });

        const hasScrollEnd = 'onscrollend' in window;
        let ticking = false;
        let settleTimer;
        track.addEventListener('scroll', () => {
            if (!hasScrollEnd) {
                clearTimeout(settleTimer);
                settleTimer = setTimeout(settle, 150);
            }
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => { update(); ticking = false; });
        }, { passive: true });
        if (hasScrollEnd) track.addEventListener('scrollend', settle);

        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(recenter, 150);
        });

        // First sighting: the track may only now have real layout, so line it up once
        let laidOut = false;
        new IntersectionObserver(entries => {
            inView = entries[0].isIntersecting;
            if (inView && !laidOut) { laidOut = true; recenter(); }
            syncAutoplay();
        }, { threshold: 0.4 }).observe(carousel);

        // Shown again after being display:none (segment tabs) — scroll position was lost
        carousel.addEventListener('carousel:refresh', recenter);

        recenter();
    });

    // --- Segment Tab Switching ---
    const segmentTabs = document.querySelectorAll('.segment-tab');
    const segmentContents = document.querySelectorAll('.segment-content');

    segmentTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const segment = tab.dataset.segment;

            segmentTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            segmentContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === `segment-${segment}`) {
                    content.classList.add('active');
                    // Trigger reveal animations for newly visible cards
                    content.querySelectorAll('.reveal:not(.visible)').forEach(el => {
                        revealObserver.observe(el);
                    });
                    content.querySelectorAll('[data-carousel]').forEach(el => {
                        el.dispatchEvent(new Event('carousel:refresh'));
                    });
                }
            });
        });
    });

    // --- Service Card → Quote Form Pre-fill ---
    document.querySelectorAll('.service-card[data-service]').forEach(card => {
        card.style.cursor = 'pointer';
        card.addEventListener('click', (e) => {
            // Don't double-handle if the CTA link itself was clicked (it already navigates)
            if (e.target.closest('.card-cta')) {
                e.preventDefault();
            }

            const serviceValue = card.dataset.service;
            const clientType = card.dataset.clientType; // 'individual' or 'corporate'
            // (analytics: the card's data-track attributes report service_card_click)

            // 1. Select client type radio
            const radio = document.querySelector(`input[name="clientType"][value="${clientType}"]`);
            if (radio) {
                radio.checked = true;
                radio.dispatchEvent(new Event('change', { bubbles: true }));
            }

            // 2. After dropdown populates, select the insurance type
            setTimeout(() => {
                const insuranceSelect = document.getElementById('insuranceType');
                if (insuranceSelect) {
                    insuranceSelect.value = serviceValue;
                }
            }, 50);

            // 3. Scroll to quote section
            const quoteSection = document.getElementById('quote');
            if (quoteSection) {
                const navHeight = navbar.offsetHeight;
                const targetPosition = quoteSection.getBoundingClientRect().top + window.scrollY - navHeight;
                window.scrollTo({ top: targetPosition, behavior: 'smooth' });
            }
        });
    });

    // --- Dynamic Insurance Type Dropdown ---
    const clientTypeRadios = document.querySelectorAll('input[name="clientType"]');
    const insuranceTypeSelect = document.getElementById('insuranceType');
    const currentLang = document.documentElement.lang || 'en';

    const insuranceOptions = {
        individual: [
            { value: 'life-health', label: 'Medical Insurance' },
            { value: 'home', label: 'Home Insurance' },
            { value: 'motor', label: 'Motor Insurance' },
            { value: 'personal-accident', label: 'Personal Accident' },
            { value: 'loan-protection', label: 'Loan Repayment Protection Insurance' }
        ],
        corporate: [
            { value: 'property', label: 'Property Insurance' },
            { value: 'employee-benefits', label: 'Employee Benefits' },
            { value: 'marine-cargo', label: 'Marine & Cargo Insurance' },
            { value: 'liability', label: 'Liability' },
            { value: 'cybersecurity', label: 'Cybersecurity Insurance' },
            { value: 'personal-accident', label: 'Personal Accident Insurance' },
            { value: 'engineering', label: 'Engineering Insurance' }
        ]
    };

    const insuranceOptionsAr = {
        individual: [
            { value: 'life-health', label: 'التأمين الطبي' },
            { value: 'home', label: 'تأمين المنزل' },
            { value: 'motor', label: 'تأمين السيارات' },
            { value: 'personal-accident', label: 'الحوادث الشخصية' },
            { value: 'loan-protection', label: 'تأمين ضمان مخاطر عدم السداد' }
        ],
        corporate: [
            { value: 'property', label: 'تأمين الممتلكات' },
            { value: 'employee-benefits', label: 'مزايا الموظفين' },
            { value: 'marine-cargo', label: 'التأمين البحري والشحن' },
            { value: 'liability', label: 'المسؤولية' },
            { value: 'cybersecurity', label: 'التأمين السيبراني' },
            { value: 'personal-accident', label: 'تأمين الحوادث الشخصية' },
            { value: 'engineering', label: 'التأمين الهندسي' }
        ]
    };

    if (clientTypeRadios.length && insuranceTypeSelect) {
        clientTypeRadios.forEach(radio => radio.addEventListener('change', () => {
            const type = radio.value;
            const options = currentLang === 'ar' ? insuranceOptionsAr[type] : insuranceOptions[type];

            insuranceTypeSelect.innerHTML = '';

            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.disabled = true;
            placeholder.selected = true;
            placeholder.textContent = currentLang === 'ar' ? 'اختر نوع التأمين' : 'Select insurance type';
            insuranceTypeSelect.appendChild(placeholder);

            if (options) {
                options.forEach(opt => {
                    const option = document.createElement('option');
                    option.value = opt.value;
                    option.textContent = opt.label;
                    insuranceTypeSelect.appendChild(option);
                });
            }
        }));
    }

    // --- Accordion ---
    document.querySelectorAll('.accordion-header').forEach(header => {
        header.addEventListener('click', () => {
            const item = header.parentElement;
            const body = item.querySelector('.accordion-body');
            const isOpen = item.classList.contains('open');

            // Close all
            document.querySelectorAll('.accordion-item').forEach(i => {
                i.classList.remove('open');
                i.querySelector('.accordion-header').setAttribute('aria-expanded', 'false');
                i.querySelector('.accordion-body').style.maxHeight = null;
            });

            // Open clicked if it wasn't open
            if (!isOpen) {
                item.classList.add('open');
                header.setAttribute('aria-expanded', 'true');
                body.style.maxHeight = body.scrollHeight + 'px';
            }
        });
    });

    // --- Form sending (Web3Forms) ---
    // The access key decides which inbox gets the submissions and is meant to be public.
    // Testing: register the key to the test inbox. Go-live: swap in one for hello@op-eg.com.
    const WEB3FORMS_KEY = 'a9eb45d6-567c-4ccb-9d54-37d6aa2ee3fc';
    const sendErrorText = document.documentElement.lang === 'ar'
        ? 'تعذر إرسال طلبك. حاول مرة أخرى أو راسلنا على hello@op-eg.com'
        : "We couldn't send your request. Please try again, or email us at hello@op-eg.com";

    // Sends one form; resolves true only if Web3Forms accepted it. On failure the form
    // stays as typed and an error appears under the button.
    async function sendForm(button, fields) {
        let error = button.parentElement.querySelector('.form-send-error');
        if (!error) {
            error = document.createElement('p');
            error.className = 'form-send-error';
            error.setAttribute('role', 'alert');
            button.after(error);
        }
        error.textContent = '';
        button.disabled = true;
        try {
            const response = await fetch('https://api.web3forms.com/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ access_key: WEB3FORMS_KEY, page_language: document.documentElement.lang, ...fields })
            });
            const result = await response.json();
            if (!result.success) throw new Error(result.message);
            return true;
        } catch (e) {
            error.textContent = sendErrorText;
            return false;
        } finally {
            button.disabled = false;
        }
    }

    const selectedText = (select) => select.options[select.selectedIndex].text;

    // --- Form Validation ---
    const quoteForm = document.getElementById('quoteForm');
    const formSuccess = document.getElementById('formSuccess');

    if (quoteForm) {
        quoteForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            let isValid = true;
            const errors = [];

            // Clear previous errors
            quoteForm.querySelectorAll('.form-group').forEach(group => {
                group.classList.remove('error');
            });

            // Validate required fields
            const fullName = document.getElementById('fullName');
            if (!fullName.value.trim()) {
                fullName.closest('.form-group').classList.add('error');
                errors.push('full_name');
                isValid = false;
            }

            const email = document.getElementById('email');
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email.value.trim())) {
                email.closest('.form-group').classList.add('error');
                errors.push('email');
                isValid = false;
            }

            const phone = document.getElementById('phone');
            if (!phone.value.trim()) {
                phone.closest('.form-group').classList.add('error');
                errors.push('phone');
                isValid = false;
            }

            const clientTypeChecked = document.querySelector('input[name="clientType"]:checked');
            if (!clientTypeChecked) {
                document.getElementById('clientType').closest('.form-group').classList.add('error');
                errors.push('client_type');
                isValid = false;
            }

            const insuranceType = document.getElementById('insuranceType');
            if (!insuranceType.value) {
                insuranceType.closest('.form-group').classList.add('error');
                errors.push('insurance_type');
                isValid = false;
            }

            const quoteConsent = document.getElementById('quoteConsent');
            if (quoteConsent && !quoteConsent.checked) {
                quoteConsent.closest('.form-group').classList.add('error');
                errors.push('consent');
                isValid = false;
            }

            // Which fields stop people (field names only, never what was typed)
            errors.forEach(field => pushEvent({ event: 'form_error', form_id: 'quote', error_field: field }));

            if (isValid) {
                const sent = await sendForm(quoteForm.querySelector('[type="submit"]'), {
                    subject: 'New quote request - website',
                    name: fullName.value.trim(),
                    email: email.value.trim(),
                    phone: phone.value.trim(),
                    client_type: clientTypeChecked.value,
                    insurance_type: selectedText(insuranceType),
                    message: document.getElementById('message').value.trim()
                });
                if (!sent) return;

                // Analytics conversion event (non-PII only), real submissions only
                pushEvent({
                    event: 'quote_form_submit',
                    insurance_type: insuranceType.value,
                    client_type: clientTypeChecked ? clientTypeChecked.value : ''
                });

                // Show success
                document.querySelector('.form-grid').style.display = 'none';
                formSuccess.classList.add('show');

                // Scroll to success message
                formSuccess.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        });
    }

    // Ticking a consent box clears its error straight away
    ['quoteConsent', 'meetingConsent'].forEach(id => {
        const box = document.getElementById(id);
        if (box) box.addEventListener('change', () => {
            if (box.checked) box.closest('.form-group').classList.remove('error');
        });
    });

    // --- Meeting Form ---
    const meetingBtn = document.getElementById('meetingBtn');
    if (meetingBtn) {
        meetingBtn.addEventListener('click', async () => {
            const name = document.getElementById('meetingName');
            const phone = document.getElementById('meetingPhone');

            let valid = true;
            const errors = [];

            if (!name.value.trim()) {
                name.style.borderColor = '#c0392b';
                errors.push('name');
                valid = false;
            } else {
                name.style.borderColor = '';
            }

            if (!phone.value.trim()) {
                phone.style.borderColor = '#c0392b';
                errors.push('phone');
                valid = false;
            } else {
                phone.style.borderColor = '';
            }

            const meetingConsent = document.getElementById('meetingConsent');
            if (meetingConsent) {
                const consentGroup = meetingConsent.closest('.form-group');
                consentGroup.classList.toggle('error', !meetingConsent.checked);
                if (!meetingConsent.checked) { errors.push('consent'); valid = false; }
            }

            errors.forEach(field => pushEvent({ event: 'form_error', form_id: 'meeting', error_field: field }));

            if (valid) {
                const sent = await sendForm(meetingBtn, {
                    subject: 'New meeting request - website',
                    name: name.value.trim(),
                    phone: phone.value.trim(),
                    preferred_time: selectedText(document.getElementById('meetingTime'))
                });
                if (!sent) return;

                // Analytics conversion event (non-PII only), real submissions only
                pushEvent({ event: 'meeting_form_submit' });

                document.querySelector('.form-grid').style.display = 'none';
                formSuccess.classList.add('show');
                formSuccess.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        });
    }

    // --- Smooth Scroll ---
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', (e) => {
            const href = anchor.getAttribute('href');
            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                const navHeight = navbar.offsetHeight;
                const targetPosition = target.getBoundingClientRect().top + window.scrollY - navHeight;
                window.scrollTo({ top: targetPosition, behavior: 'smooth' });
            }
        });
    });

});

// --- Analytics (GTM dataLayer) ---
// Every event carries page_language (ar/en). Nothing typed into a form is ever sent.
//
// Clicks: any element with data-track="<group>" data-track-id="<button>" sends
//   { event: <group>, button_id, button_text[, client_type] }
//   Groups: cta_click, contact_click, fra_verify_click, service_card_click, nav_click,
//   segment_switch, faq_open. button_id is fixed and the same on both pages;
//   button_text is the visible wording.
// Forms: form_start { form_id } once per form, form_error { form_id, error_field } per
//   field that fails validation (pushed from the validation code above).
// Sections: data-track-view="<id>" sends section_view { section_id } once per page view.
// GTM keeps every value pushed until it is overwritten, so a later event would inherit the
// previous event's button_id etc. Each push resets the parameters it doesn't use
// (undefined values are left out of the GA4 hit).
const EVENT_PARAMS = ['button_id', 'button_text', 'client_type', 'form_id', 'error_field', 'section_id', 'insurance_type'];
function pushEvent(data) {
    const cleared = Object.fromEntries(EVENT_PARAMS.map(key => [key, undefined]));
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign(cleared, data, { page_language: document.documentElement.lang || 'en' }));
}

// Capture phase: runs before the page's own handlers (so it reads the state before the
// click) and even if one of them stops the click.
document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track]');
    if (!el) return;
    // FAQ: count opens only; a click on an open question closes it
    if (el.dataset.track === 'faq_open' && el.getAttribute('aria-expanded') === 'true') return;
    // Segment tabs: clicking the tab already shown isn't a switch
    if (el.dataset.track === 'segment_switch' && el.classList.contains('active')) return;
    // Cards and the FRA links wrap a lot of text: report their title / verify line instead
    const labelEl = el.querySelector('[data-track-label]') || el.querySelector('h3, h4') || el;
    const data = {
        event: el.dataset.track,
        button_id: el.dataset.trackId,
        // Icon-only buttons (WhatsApp) have no text: fall back to their aria-label
        button_text: (labelEl.textContent.replace(/\s+/g, ' ').trim() || el.getAttribute('aria-label') || '').slice(0, 100)
    };
    if (el.dataset.clientType) data.client_type = el.dataset.clientType;
    pushEvent(data);
}, true);

// form_start: the first field a visitor fills in, once per form per page view
[['quote', document.getElementById('quoteForm')], ['meeting', document.getElementById('meeting')]]
    .forEach(([formId, form]) => {
        if (!form) return;
        const start = (e) => {
            if (!e.target.matches('input, select, textarea')) return;
            form.removeEventListener('input', start);
            form.removeEventListener('change', start);
            pushEvent({ event: 'form_start', form_id: formId });
        };
        form.addEventListener('input', start);   // typing
        form.addEventListener('change', start);  // radios, dropdowns, ticks
    });

// section_view: the section's top has come into the upper 60% of the screen
if ('IntersectionObserver' in window) {
    const viewObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            viewObserver.unobserve(entry.target);
            pushEvent({ event: 'section_view', section_id: entry.target.dataset.trackView });
        });
    }, { rootMargin: '0px 0px -40% 0px' });
    document.querySelectorAll('[data-track-view]').forEach(el => viewObserver.observe(el));
}

// --- Cookie consent ---
// Consent Mode v2 defaults (all denied) and the replay of a saved choice run in <head>,
// before GTM. Here the banner saves a new choice and the footer link reopens it.
(function initConsent() {
    const banner = document.getElementById('cookieBanner');
    if (!banner) return;
    const root = document.documentElement;
    let opener = null;

    // Declining after an earlier accept: clear the Google cookies already set
    const clearGoogleCookies = () => {
        const host = location.hostname;
        document.cookie.split(';').forEach(pair => {
            const name = pair.split('=')[0].trim();
            if (!/^(_ga|_gid|_gat|_gcl)/.test(name)) return;
            [host, '.' + host, '.' + host.replace(/^www\./, '')].forEach(domain => {
                document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}`;
            });
            document.cookie = `${name}=; Max-Age=0; path=/`;
        });
    };

    const save = (choice) => {
        try {
            localStorage.setItem('op-consent', JSON.stringify({ v: 1, choice, ts: Date.now() }));
        } catch (e) { /* private mode: the choice holds for this page view only */ }
        if (typeof window.gtag === 'function') {
            window.gtag('consent', 'update', {
                ad_storage: choice,
                ad_user_data: choice,
                ad_personalization: choice,
                analytics_storage: choice
            });
        }
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: 'consent_update', consent_choice: choice });
        if (choice === 'denied') clearGoogleCookies();
        root.classList.remove('consent-pending');
        // Hand focus back to the footer link for keyboard users, without scrolling the
        // page down to it (the visitor may have scrolled away while the banner was open)
        if (opener) { opener.focus({ preventScroll: true }); opener = null; }
    };

    banner.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-consent]');
        if (btn) save(btn.dataset.consent === 'granted' ? 'granted' : 'denied');
    });

    document.querySelectorAll('[data-consent-open]').forEach(btn => {
        btn.addEventListener('click', () => {
            opener = btn;
            root.classList.add('consent-pending');
            banner.querySelector('[data-consent]').focus();
        });
    });
})();
// --- Review markers (temporary) ---
// Any element with data-decision="..." gets a flag button; clicking it opens a note
// explaining the wording decision that is still open. Before go-live, remove this block,
// the "Review markers" CSS and every data-decision attribute.
(function () {
    const marked = document.querySelectorAll('[data-decision]');
    if (!marked.length) return;
    const isAr = (document.documentElement.lang || '').indexOf('ar') === 0;
    const label = isAr ? 'قرار مطلوب' : 'Decision needed';

    const pop = document.createElement('div');
    pop.className = 'decision-pop';
    pop.id = 'decision-pop';
    pop.setAttribute('role', 'note');
    pop.hidden = true;
    document.body.appendChild(pop);

    let openFlag = null;
    const close = () => {
        if (!openFlag) return;
        openFlag.setAttribute('aria-expanded', 'false');
        openFlag = null;
        pop.hidden = true;
    };
    const open = (flag, text) => {
        close();
        pop.textContent = '';
        const title = document.createElement('strong');
        title.textContent = label;
        const body = document.createElement('span');
        body.textContent = text;
        pop.append(title, body);
        pop.hidden = false;
        // Placed on the page itself (not inside the element) so carousels and clipped
        // sections can't cut it off, and so it scrolls with the element it describes
        const r = flag.getBoundingClientRect();
        const w = pop.offsetWidth;
        const h = pop.offsetHeight;
        const left = Math.min(Math.max(8, isAr ? r.right - w : r.left), window.innerWidth - w - 8);
        let top = r.bottom + 8;
        if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
        pop.style.left = (left + window.scrollX) + 'px';
        pop.style.top = (top + window.scrollY) + 'px';
        flag.setAttribute('aria-expanded', 'true');
        openFlag = flag;
    };

    marked.forEach(el => {
        el.classList.add('has-decision');
        const flag = document.createElement('button');
        flag.type = 'button';
        flag.className = 'decision-flag';
        flag.setAttribute('aria-expanded', 'false');
        flag.setAttribute('aria-controls', 'decision-pop');
        flag.textContent = label;
        el.appendChild(flag);
    });

    // One capturing listener instead of one per flag: the carousels clone their cards, flag
    // included, and a clone would not carry its own listener. Capturing also keeps the click
    // away from the marked element's own handlers and from analytics.
    document.addEventListener('click', (e) => {
        const flag = e.target.closest('.decision-flag');
        if (flag) {
            e.preventDefault();
            e.stopPropagation();
            if (openFlag === flag) close();
            else open(flag, flag.parentElement.dataset.decision);
        } else if (openFlag && !pop.contains(e.target)) {
            close();
        }
    }, true);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && openFlag) {
            const flag = openFlag;
            close();
            flag.focus();
        }
    });
    window.addEventListener('resize', close);
})();
