'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Ruthie } from 'next/font/google';
import styles from './about.module.css';

// Script font for the big words, accent words and step titles.
const script = Ruthie({ subsets: ['latin'], weight: '400', variable: '--font-script', display: 'swap' });

// useLayoutEffect warns during server rendering; fall back to useEffect there
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/* [start, duration] for each <path> in the lines SVG below, in the same order, in timeline units
   (one unit is roughly 22vh of scroll). The lines start together from the middle AND the right side,
   the left follows a beat later, and the box closes last. */
const LINE_TIMING: [number, number][] = [
  [0, 6.6], [0, 6.6], // horizontal axis, out from the middle both ways
  [0.9, 6.6], [0.9, 6.6], // vertical axis, out from the middle both ways
  [1.8, 6], [1.8, 6], [2.4, 6], [2.4, 6], // diagonals from the middle
  [1.5, 6.6], [1.5, 6.6], [2.7, 6.6], [2.7, 6.6], // diagonals from the right side
  [3, 6.6], [3, 6.6], [3.9, 6.6], [3.9, 6.6], // diagonals from the left side
  [5.4, 9], [5.4, 9], // the box, out from the middle of its right edge, closing on the left
];

/* phones held upright: the lines are drawn from a portrait copy (see the second <svg> below); landscape phones, tablets and desktop keep the original */
const PORTRAIT_QUERY = '(max-width: 760px) and (orientation: portrait)';

/* the 18 strokes of the line drawing (1920 x 1080 space); the portrait copy draws the very same strokes turned a quarter-way over */
const LINE_PATHS = [
  'M960 540.3L-57 540.3',
  'M960 540.3L1986 540.3',
  'M959.3 540L959.3 -126',
  'M959.3 540L959.3 1207.1',
  'M959.8 540.2L264.8 -153.8',
  'M959.8 539.8L1654.2 -154.2',
  'M959.6 539.6L1653.3 1233.3',
  'M959.5 540L406.6 1092.1',
  'M1544.8 540.2L827.5 -128.8',
  'M1545.2 541.2L827.8 1210.2',
  'M1356.7 540L2074 -129',
  'M1356.6 541L2074 1210',
  'M564.8 540.2L-152.5 -128.8',
  'M565.2 541.2L-152.2 1210.2',
  'M370.6 540L1088 -129',
  'M371.2 540.8L1090.2 1206.8',
  'M1356.75 538.75V143.25L565.25 145.75V538.75',
  'M1356.75 538.75V933.75H565.25V538.75',
];

/* the lines start once Build has grown to full size (timeline units), keeping exactly the same drawing speed */
const LINE_START = 2.4;

/* How closely the scene follows the scrollbar. Lenis already smooths the scroll itself, so a big value here stacks a second delay on top
   (that is the "lag"): 1 trailed by about a second, 0.4 is still soft but keeps up. Raise it if you want it floatier. */
const SCRUB = true;

/* true = public/about/falling-blue.webp (the falling man already recoloured, animated WebP: no live colour filter, lighter to draw).
   false = the original GIF + the CSS hue-rotate. */
const BAKED_TINT = true;

export default function About() {
  const rootRef = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    gsap.registerPlugin(ScrollTrigger);
    const all = (sel: string, scope: ParentNode = root) => gsap.utils.toArray<HTMLElement>(sel, scope);
    const one = (sel: string) => root.querySelector<HTMLElement>(sel);

    // Animations only run when motion is OK; otherwise the section renders statically.
    const mm = gsap.matchMedia();
    mm.add({ motion: '(prefers-reduced-motion: no-preference)', portrait: PORTRAIT_QUERY }, (ctx) => {
      const { motion, portrait } = (ctx.conditions || {}) as { motion?: boolean; portrait?: boolean };
      if (!motion) return;
      const undo: (() => void)[] = [];
      // split text into word spans; cleanup puts the original text back
      all('[data-split]').forEach((el) => {
        const text = el.textContent || '';
        el.textContent = '';
        text.trim().split(/\s+/).forEach((w) => {
          const s = document.createElement('span');
          s.setAttribute('data-w', '');
          s.textContent = w;
          el.appendChild(s);
          el.appendChild(document.createTextNode(' '));
        });
        undo.push(() => {
          el.textContent = text;
        });
      });

      /* 1 — statement: words land in random order, and go back out on scroll up.
             (No blur on the words any more: animating a blur filter on ~45 separate words is very expensive. Opacity + movement look the same.) */
      const statement = one('[data-statement]');
      if (statement) {
        const words = all('[data-statement] [data-w]');
        gsap.set(words, { opacity: 0, y: 50 });
        gsap.to(words, {
          opacity: 1, y: 0, duration: 1.3, ease: 'power4.out',
          stagger: { each: 0.022, from: 'random' },
          scrollTrigger: { trigger: statement, start: 'top 93%', toggleActions: 'play none none reverse' },
        });
      }

      /* 2 — one pinned scene. Build is on screen from the start, a little smaller; as you scroll it comes up and grows to full
             size, then the lines draw themselves from the middle and the right side while the three words (Build, Break,
             Trust) take turns in the centre. Each word has a few lines of text on the right. Then the falling-man card
             rises and grows. Everything is one scrubbed timeline of explicit from/to values, so it plays the same
             forwards and backwards. Nothing is clipped, and the outgoing word is almost gone before the next one arrives. */
      const fall = one('[data-fall]');
      const card = one('[data-fall-card]');
      const tear = one('[data-fall-tear]');
      const words = all('[data-word-in]');
      const sideLists = all('[data-details]');
      // phones held upright draw the portrait copy of the lines (same 18 strokes, same timing); everything else the landscape one
      const lineEls = all(portrait ? '[data-lines-p] path' : '[data-lines] path') as unknown as SVGPathElement[];
      const textLines = all('[data-fall-line]');
      if (fall && card && tear && words.length === 3 && sideLists.length === 3 && lineEls.length === LINE_TIMING.length) {
        const sideLines = sideLists.map((ul) => all('li', ul));

        // starting states: Build is visible (a little smaller and lower), the other words and all side text wait
        gsap.set(words[0], { opacity: 1, scale: 0.74, yPercent: 10 });
        gsap.set([words[1], words[2]], { opacity: 0, scale: 0.86, yPercent: 12 });
        sideLines.forEach((lis) => gsap.set(lis, { opacity: 0, yPercent: 40 }));
        // The soft glow along the lines used to be a CSS `filter: drop-shadow` on the whole full-screen SVG, re-computed on every scroll frame
        // while 18 strokes redraw. Now each line gets a wider, fainter copy of itself underneath (same path, same animation): the same soft
        // look with no filter at all.
        // PHONES held upright skip the glow copies: 18 animated strokes instead of 36 is a clear saving there, and at that size the glow is barely visible.
        const glows: SVGPathElement[] = portrait ? [] : lineEls.map((p) => {
          const g = p.cloneNode(true) as SVGPathElement;
          g.setAttribute('data-glow', '');
          p.parentNode?.insertBefore(g, p);
          return g;
        });
        undo.push(() => glows.forEach((g) => g.remove()));
        const withGlow = (p: SVGPathElement, k: number): SVGPathElement[] => (glows[k] ? [p, glows[k]] : [p]);
        // measure each stroke once (user units, so it stays valid at any viewport size) and hide it by offsetting its dash
        const lens = lineEls.map((p, k) => {
          const len = p.getTotalLength();
          gsap.set(withGlow(p, k), { strokeDasharray: len, strokeDashoffset: len });
          return len;
        });
        gsap.set(card, { yPercent: 100, scale: 0.3 });
        gsap.set(tear, { scale: 1.9 });
        gsap.set(textLines, { yPercent: 120 });

        // 1 unit of this timeline is roughly 22vh of scroll
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: fall, start: 'top top', end: '+=735%', scrub: SCRUB, pin: true, anticipatePin: 1, invalidateOnRefresh: true },
        });

        // a word comes up and grows into place; later it lifts a little and fades out (fast, so the next word never sits on top of it)
        const enter = (t: gsap.TweenTarget, at: number) =>
          tl.fromTo(t, { opacity: 0, yPercent: 12, scale: 0.86 }, { opacity: 1, yPercent: 0, scale: 1, duration: 1.8, ease: 'power3.out', immediateRender: false }, at);
        const exit = (t: gsap.TweenTarget, at: number) =>
          tl.fromTo(t, { opacity: 1, yPercent: 0, scale: 1 }, { opacity: 0, yPercent: -10, scale: 1.05, duration: 1.6, ease: 'power2.out', immediateRender: false }, at);
        // the lines of text on the right come up one after another, and leave together with their word
        const showSide = (t: gsap.TweenTarget, at: number) =>
          tl.fromTo(t, { opacity: 0, yPercent: 40 }, { opacity: 1, yPercent: 0, duration: 0.85, stagger: 0.2, ease: 'power2.out', immediateRender: false }, at);
        const hideSide = (t: gsap.TweenTarget, at: number) =>
          tl.fromTo(t, { opacity: 1, yPercent: 0 }, { opacity: 0, yPercent: -30, duration: 0.9, stagger: 0.08, ease: 'power2.in', immediateRender: false }, at);

        // lines: same speed as before, they just begin once Build has grown
        lineEls.forEach((p, k) => {
          tl.fromTo(
            withGlow(p, k),
            { strokeDashoffset: lens[k] },
            { strokeDashoffset: 0, duration: LINE_TIMING[k][1], ease: 'power2.inOut', immediateRender: false },
            LINE_START + LINE_TIMING[k][0]
          );
        });

        // Build comes up and grows. Its sentence on the right starts coming up just before the lines start drawing.
        tl.fromTo(words[0], { scale: 0.74, yPercent: 10 }, { scale: 1, yPercent: 0, duration: 1.8, ease: 'power3.out', immediateRender: false }, 0);
        showSide(sideLines[0], LINE_START - 1.1);

        // Build hands over to Break
        exit(words[0], 6);
        hideSide(sideLines[0], 6);
        enter(words[1], 7);
        showSide(sideLines[1], 7.6);

        // Break hands over to Trust, which is fully in about when the lines finish drawing
        exit(words[1], 13);
        hideSide(sideLines[1], 13);
        enter(words[2], 14);
        showSide(sideLines[2], 14.6);

        // Trust leaves soon after its text, and the card (unchanged) rises and grows
        exit(words[2], 19.6);
        hideSide(sideLines[2], 19.6);

        tl.fromTo(card, { yPercent: 100 }, { yPercent: 0, duration: 4, immediateRender: false }, 20.8)
          .fromTo(card, { scale: 0.3 }, { scale: 1, duration: 4.4, immediateRender: false })
          .fromTo(tear, { scale: 1.9 }, { scale: 1, duration: 3, immediateRender: false }, '<0.9')
          .fromTo(textLines, { yPercent: 120 }, { yPercent: 0, duration: 2.4, stagger: 0.22, ease: 'power3.out', immediateRender: false }, '>-0.4')
          .to({}, { duration: 2 });
      }

      /* 3 — process (unchanged) */
      const proc = one('[data-process]');
      const bg = one('[data-process-bg]');
      if (proc && bg) {
        gsap.fromTo(bg, { yPercent: -8 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: proc, start: 'top bottom', end: 'bottom bottom', scrub: true } });
      }
      const reveal = (sel: string, from: gsap.TweenVars, to: gsap.TweenVars, stagger: number, start: string) => {
        const el = one(sel);
        if (!el) return;
        const w = all('[data-w]', el);
        gsap.set(w, from);
        gsap.to(w, { ...to, stagger, scrollTrigger: { trigger: el, start, toggleActions: 'play none none reverse' } });
      };
      reveal('[data-process-head]', { opacity: 0, y: 80 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power4.out' }, 0.035, 'top 90%');
      reveal('[data-process-intro]', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.01, 'top 92%');
      all('[data-step]').forEach((step) => {
        const tw = all('[data-step-title] [data-w]', step);
        const bw = all('[data-step-body] [data-w]', step);
        gsap.set(step, { opacity: 0, y: 120 });
        gsap.set(tw, { opacity: 0, y: 60 });
        gsap.set(bw, { opacity: 0, y: 30 });
        gsap
          .timeline({ scrollTrigger: { trigger: step, start: 'top 92%', toggleActions: 'play none none reverse' } })
          .to(step, { y: 0, opacity: 1, duration: 0.55, ease: 'power4.out' })
          .to(tw, { opacity: 1, y: 0, stagger: 0.035, duration: 0.38, ease: 'power4.out' }, '-=0.38')
          .to(bw, { opacity: 1, y: 0, stagger: 0.01, duration: 0.3, ease: 'power3.out' }, '-=0.34');
      });

      return () => undo.forEach((fn) => fn());
    });

    /* THE STANDING MAN SITS UNDER THE LAST POINT. The picture is stretched to cover the whole (very tall) section, which put the man about a
       fifth of the picture's height above the bottom of the page, level with the last point. Here the picture is moved down so his feet are near the
       bottom, and the space under the last point is made exactly as tall as he is, so the last point always ends above his head.
       The picture is 968 x 1625; his head is 22% and his feet 12% up from its bottom edge. (Sizes use the width only, so the address bar of a phone
       moving up and down while you scroll never re-fits it.) */
    const procEl = rootRef.current?.querySelector<HTMLElement>('[data-process]') ?? null;
    let fitW = 0, fitRaf = 0;
    const fitMan = () => {
      if (!procEl) return;
      const W = procEl.clientWidth;
      if (!W || Math.abs(W - fitW) < 2) return;
      fitW = W;
      const gap = Math.min(28, Math.max(10, W * 0.012));   // the last point stands up on the right with its bottom just above the level of his head
      const feet = W * 0.012;                              // his feet, just above the bottom edge
      for (let k = 0; k < 3; k++) {                        // the picture's size depends on the section's height, which depends on this padding: settle it
        const shown = 1625 * Math.max(W / 968, procEl.offsetHeight / 1625);
        const drop = 0.12 * shown - feet;
        procEl.style.setProperty('--man-drop', `${drop.toFixed(1)}px`);
        procEl.style.setProperty('--man-pad', `${(0.22 * shown - drop + gap).toFixed(1)}px`);
      }
    };
    const queueFit = () => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fitMan); };
    fitMan();
    window.addEventListener('resize', queueFit);
    document.fonts?.ready.then(() => { fitW = 0; fitMan(); });   // before the refresh below, so the scroll triggers measure the final heights

    // heights depend on fonts, so re-measure once they load
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    window.addEventListener('load', refresh);
    return () => {
      window.removeEventListener('load', refresh);
      window.removeEventListener('resize', queueFit);
      cancelAnimationFrame(fitRaf);
      mm.revert();
    };
  }, []);

  return (
    <section ref={rootRef} id="about" className={`${styles.about} ${script.variable}`} data-wk-smoke>
  <div className={styles.statement}>
    <p className={styles.statementText}><span className={styles.indent} aria-hidden="true"></span><span data-statement data-split>I don&apos;t just wire up models. I build AI systems that retrieve the right thing, fail loudly, and are worth trusting. From the first prototype to the last deploy, I care about the details that make software feel dependable and worth coming back to.</span></p>
  </div>

  <div className={styles.fall} data-fall>
    <svg className={styles.lines} data-lines viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {LINE_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
    {/* portrait phones: the same strokes with x and y swapped, in a tall 1080 x 1920 frame, so the cross, the diagonals and the box all stay in view */}
    <svg className={`${styles.lines} ${styles.linesP}`} data-lines-p viewBox="0 0 1080 1920" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g transform="matrix(0 1 1 0 0 0)">
        {LINE_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>

    <div className={styles.beat}>
      <div className={styles.bigWord}><span className={styles.script} data-word-in>Build</span></div>
      <ul className={styles.details} data-details>
        <li>Models get the attention.</li>
        <li>Engineering makes them dependable.</li>
        <li>I combine both to build AI that holds up in production.</li>
      </ul>
    </div>
    <div className={styles.beat}>
      <div className={styles.bigWord}><span className={styles.script} data-word-in>Break</span></div>
      <ul className={styles.details} data-details>
        <li>Fail loudly, never silently</li>
        <li>Security-minded by training</li>
        <li>Tested before it ships</li>
        <li>Edge cases hunted early</li>
      </ul>
    </div>
    <div className={styles.beat}>
      <div className={styles.bigWord}><span className={styles.script} data-word-in>Trust</span></div>
      <ul className={styles.details} data-details>
        <li>Redis cache: 4s to 5ms</li>
        <li>CI/CD on AWS EC2</li>
        <li>CloudWatch alarms</li>
        <li>AES-256 encrypted storage</li>
      </ul>
    </div>

    <div className={styles.card} data-fall-card>
      <img className={BAKED_TINT ? styles.media : `${styles.media} ${styles.tint}`} src={BAKED_TINT ? '/about/falling-blue.webp' : '/about/falling.gif'} alt="" />
      <div className={styles.tear} data-fall-tear><img src="/about/paper-tear.png" alt="" /></div>
      <div className={styles.fallCopy}>
        <h2 className={styles.fallHeading}>
          <span className={styles.mask}><span className={styles.maskIn} data-fall-line>Breaking things</span></span>
          <span className={styles.mask}><span className={styles.maskIn} data-fall-line>was always</span></span>
          <span className={styles.mask}><span className={styles.maskIn} data-fall-line><span className={styles.script}>part</span> of the build.</span></span>
        </h2>
        <p className={styles.fallSide}><span className={styles.mask}><span className={styles.maskIn} data-fall-line>And from every break, I rebuilt it sharper.</span></span></p>
      </div>
    </div>
  </div>

  <div className={styles.process} data-process>
    <div className={styles.bg} data-process-bg><img src="/about/standing-blue.webp" alt="" /></div>
    <h2 className={styles.processHead} data-process-head>
      <span data-split>I Build, Break and Ship Dependable</span>
      <span className={`${styles.script} ${styles.processScript}`} data-split>AI Systems.</span>
    </h2>
    <p className={styles.processIntro} data-process-intro data-split>I&apos;m Shubhrato Badole. I build AI and full-stack systems from the first idea to production, and my cybersecurity training means I break them before anyone else can.</p>
    <ol className={styles.steps}>
      <li className={`${styles.step} ${styles.left}`} data-step><h3 className={styles.stepTitle} data-step-title data-split>Origin</h3><p className={styles.stepBody} data-step-body data-split>Computer Science with a Cybersecurity specialisation, class of 2026. I learned to build software, and to think like whoever is trying to break in.</p></li>
      <li className={`${styles.step} ${styles.right}`} data-step><h3 className={styles.stepTitle} data-step-title data-split>In the field</h3><p className={styles.stepBody} data-step-body data-split>Cyber Cell intern at the State Cyber Crime Investigation Unit, Government of Maharashtra, after a digital forensics internship at Crypto Forensic Technology. I have worked where security is the whole job.</p></li>
      <li className={`${styles.step} ${styles.left}`} data-step><h3 className={styles.stepTitle} data-step-title data-split>Systems</h3><p className={styles.stepBody} data-step-body data-split>ResearchMind AI: agentic RAG with hybrid retrieval and reranking, shipped on AWS with CI/CD and alarms, tested on a 200-question set. JobFit: repeat queries cut from 4 seconds to 5 milliseconds. From idea to deploy, I own all of it.</p></li>
      <li className={`${styles.step} ${styles.right}`} data-step><h3 className={styles.stepTitle} data-step-title data-split>Next system</h3><p className={styles.stepBody} data-step-body data-split>The next system I build should be yours: AI at the core, full-stack software around it, secured and shipped fast. Bring me the hard problem.</p><span className={styles.live}><i className={styles.liveDot} aria-hidden="true" />Available now</span></li>
    </ol>
  </div>
</section>
  );
}