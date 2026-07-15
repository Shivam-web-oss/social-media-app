"use client";

import { ReactLenis } from "lenis/react";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";

// ─── SCENE 1: THE HERO (THE VOID -> THE WARMTH) ──────────────────────────────
function Scene1Hero() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage("You're on the list. We'll be in touch.");
        setEmail("");
      } else {
        setMessage(data.error?.message || "Failed to join.");
      }
    } catch {
      setMessage("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="relative h-[100vh] w-full bg-[#fff8f7]">
      {/* Massive blurred ambient orb */}
      <motion.div
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-[#ff5f6d] opacity-10 blur-[200px] pointer-events-none"
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.05, 0.15, 0.05],
        }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Sticky Content */}
      <div className="sticky top-0 h-screen w-full flex flex-col items-center justify-center px-4">
        {/* Floating Blurred Profile Cards (Background simulation - Deterministic Hydration Safe) */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-40">
          {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-32 h-48 rounded-xl bg-[#b3263a]/5 backdrop-blur-xl border border-[#b3263a]/10"
              style={{
                top: `${(i * 23) % 100}%`,
                left: `${(i * 37) % 100}%`,
                rotate: `${((i * 13) % 80) - 40}deg`,
              }}
              animate={{
                y: [0, -20, 0],
                x: [0, ((i * 11) % 60) - 30, 0],
              }}
              transition={{
                duration: 10 + ((i * 7) % 10),
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.5, delay: 0.2 }}
          className="z-10 text-center flex flex-col items-center max-w-4xl"
        >
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.5, delay: 0.4 }}
            className="text-xl md:text-2xl text-[#594141] font-inter mb-6"
          >
            Everyone is looking at each other.
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, filter: "blur(8px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: 2, delay: 0.7 }}
            className="text-5xl md:text-7xl lg:text-[100px] leading-tight font-jakarta font-extrabold text-[#261818] mb-8 tracking-tighter"
          >
            But nobody is really <br className="hidden md:block" /> seeing
            anyone.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 2, delay: 5 }}
            className="text-lg md:text-xl text-[#594141] font-inter mb-16 max-w-2xl"
          >
            We built a place where attraction starts with thoughts, not
            thumbnails.
          </motion.p>

          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 6 }}
            className="w-full max-w-lg flex flex-col gap-4 relative z-20"
          >
            <div className="w-full flex items-stretch rounded-2xl bg-white border border-[#b3263a]/10 shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-[#b3263a]/50 transition-all">
              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="flex-1 min-w-0 px-4 sm:px-6 py-4 sm:py-5 bg-transparent text-[#261818] placeholder:text-[#594141]/50 focus:outline-none font-inter text-sm sm:text-lg"
              />
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="shrink-0 whitespace-nowrap flex items-center justify-center px-3 sm:px-6 py-4 sm:py-5 border-l border-[#b3263a]/10 bg-[#b3263a] text-white font-jakarta font-bold text-xs sm:text-base hover:bg-[#910525] transition-all disabled:opacity-70 disabled:cursor-wait"
              >
                {loading ? "Joining..." : "Join The Waitlist"}
              </motion.button>
            </div>
            {message && (
              <p className="text-[#b3263a] font-inter text-center">
                {message}
              </p>
            )}
          </motion.form>
        </motion.div>
      </div>
    </section>
  );
}

// ─── SCENE 2: THE PROBLEM (RAPID SWIPE) ──────────────────────────────────────
function SwipeCard({
  scrollYProgress,
  index,
  totalCards,
}: {
  scrollYProgress: any;
  index: number;
  totalCards: number;
}) {
  const normalizedStart = Math.pow(index / totalCards, 1.2);
  const normalizedNext = Math.pow((index + 1) / totalCards, 1.2);

  const swipeStart = normalizedStart * 0.8;
  const swipeEnd = normalizedNext * 0.8;

  const isLeft = index % 2 === 0;
  const targetX = isLeft ? -800 : 800;
  const targetRotate = isLeft ? -30 : 30;

  const x = useTransform(scrollYProgress, [swipeStart, swipeEnd], [0, targetX]);
  const rotate = useTransform(
    scrollYProgress,
    [swipeStart, swipeEnd],
    [0, targetRotate],
  );

  const scale = useTransform(
    scrollYProgress,
    [swipeStart, swipeEnd],
    [1, 1.05],
  );
  const opacity = useTransform(scrollYProgress, [swipeStart, swipeEnd], [1, 0]);

  const initialScale = 1 - index * 0.05;
  const initialY = index * 10;

  return (
    <motion.div
      style={{
        x,
        y: initialY,
        rotate,
        scale: useTransform(scale, (s) => s * initialScale),
        opacity,
        zIndex: totalCards - index,
      }}
      className="absolute top-1/2 left-1/2 w-[320px] md:w-[360px] h-[500px] -translate-x-1/2 -translate-y-1/2 rounded-[32px] bg-white shadow-[0_20px_50px_rgba(179,38,58,0.1)] border border-[#b3263a]/10 flex flex-col overflow-hidden origin-bottom"
    >
      <div className="flex-1 bg-gradient-to-br from-[#ff5f6d] to-[#b3263a] m-3 rounded-2xl flex items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-black/5 backdrop-blur-xl" />
        <span className="material-symbols-outlined text-[100px] text-white/50 z-10">
          person
        </span>
      </div>
      <div className="h-24 px-6 flex flex-col justify-center">
        <div className="h-6 w-3/4 bg-[#594141]/10 rounded-full mb-3" />
        <div className="h-4 w-1/2 bg-[#594141]/10 rounded-full" />
      </div>
    </motion.div>
  );
}

function Scene2Problem() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const totalCards = 15;
  const opacityFade = useTransform(scrollYProgress, [0.75, 0.8], [1, 0]);

  const textOpacity = useTransform(
    scrollYProgress,
    [0.3, 0.85, 0.95, 1],
    [0, 1, 1, 0],
  );
  const textScale = useTransform(scrollYProgress, [0.8, 0.85], [0.9, 1]);

  return (
    <section
      ref={containerRef}
      className="relative h-[400vh] w-full bg-[#fff8f7]"
    >
      <motion.div
        style={{ opacity: opacityFade }}
        className="sticky top-0 h-screen w-full flex flex-col items-center justify-center overflow-hidden"
      >
        <div className="relative w-full h-full perspective-[1000px]">
          {Array.from({ length: totalCards }).map((_, i) => (
            <SwipeCard
              key={i}
              index={i}
              totalCards={totalCards}
              scrollYProgress={scrollYProgress}
            />
          ))}
        </div>
      </motion.div>

      <div className="sticky top-0 h-screen w-full flex items-center justify-center pointer-events-none bg-[#fff8f7]">
        <motion.h2
          style={{ opacity: textOpacity, scale: textScale }}
          className="text-4xl md:text-5xl lg:text-[70px] font-jakarta font-bold text-[#261818] text-center max-w-4xl leading-tight px-4 "
        >
          How many people did you actually get to know?
        </motion.h2>
      </div>
    </section>
  );
}

// ─── SCENE 3: WHAT IF? (CHAT SIMULATION) ──────────────────────────────────────
function Scene3WhatIf() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start center", "end end"],
  });

  const msg1Y = useTransform(scrollYProgress, [0.1, 0.3], [50, 0]);
  const msg1Op = useTransform(scrollYProgress, [0.1, 0.3], [0, 1]);

  const msg2Y = useTransform(scrollYProgress, [0.3, 0.5], [50, 0]);
  const msg2Op = useTransform(scrollYProgress, [0.3, 0.5], [0, 1]);

  const typingOp = useTransform(
    scrollYProgress,
    [0.5, 0.6, 0.7, 0.8],
    [0, 1, 1, 0],
  );

  const msg3Y = useTransform(scrollYProgress, [0.7, 0.9], [50, 0]);
  const msg3Op = useTransform(scrollYProgress, [0.7, 0.9], [0, 1]);

  return (
    <section
      ref={containerRef}
      className="relative h-[250vh] w-full bg-[#fff8f7]"
    >
      <div className="sticky top-0 h-screen w-full flex flex-col items-center justify-center">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-[600px] rounded-full bg-[#ff5f6d] opacity-10 blur-[150px] pointer-events-none" />

        <div className="z-10 w-full max-w-2xl px-6 flex flex-col gap-8">
          <motion.h3 className="text-2xl md:text-4xl font-jakarta font-bold text-[#b3263a] text-center mb-16">
            What if attraction started differently?
          </motion.h3>

          <motion.div
            style={{ y: msg1Y, opacity: msg1Op }}
            className="self-start bg-white shadow-sm px-6 py-4 rounded-2xl rounded-tl-sm border border-[#b3263a]/10 max-w-[80%]"
          >
            <p className="text-[#261818] font-inter text-lg">
              What's something nobody knows about you?
            </p>
          </motion.div>

          <motion.div
            style={{ y: msg2Y, opacity: msg2Op }}
            className="self-end bg-[#b3263a] px-6 py-4 rounded-2xl rounded-tr-sm shadow-md max-w-[80%]"
          >
            <p className="text-white font-inter text-lg">
              I write songs I never release.
            </p>
          </motion.div>

          <motion.div
            style={{ opacity: typingOp }}
            className="self-start flex gap-1 px-2 py-4"
          >
            <div
              className="w-2 h-2 rounded-full bg-[#b3263a]/40 animate-bounce"
              style={{ animationDelay: "0ms" }}
            />
            <div
              className="w-2 h-2 rounded-full bg-[#b3263a]/40 animate-bounce"
              style={{ animationDelay: "150ms" }}
            />
            <div
              className="w-2 h-2 rounded-full bg-[#b3263a]/40 animate-bounce"
              style={{ animationDelay: "300ms" }}
            />
          </motion.div>

          <motion.div
            style={{ y: msg3Y, opacity: msg3Op }}
            className="self-start bg-white shadow-sm px-6 py-4 rounded-2xl rounded-tl-sm border border-[#b3263a]/10 max-w-[80%]"
          >
            <p className="text-[#261818] font-inter text-lg">Me too.</p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ─── SCENE 4: THE WHISPR JOURNEY ──────────────────────────────────────────────
function Scene4Journey() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const step1Op = useTransform(
    scrollYProgress,
    [0, 0.1, 0.25, 0.35],
    [0, 1, 1, 0],
  );
  const step1Blur = useTransform(
    scrollYProgress,
    [0, 0.1],
    ["blur(20px)", "blur(0px)"],
  );

  const step2Op = useTransform(
    scrollYProgress,
    [0.3, 0.45, 0.55, 0.7],
    [0, 1, 1, 0],
  );

  const step3Op = useTransform(
    scrollYProgress,
    [0.65, 0.8, 1, 1],
    [0, 1, 1, 0],
  );
  const fogDissolve = useTransform(scrollYProgress, [0.7, 0.9], [0, 1]);

  return (
    <section
      ref={containerRef}
      className="relative h-[400vh] w-full bg-[#fff8f7]"
    >
      <div className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden">
        {/* STEP 1 */}
        <motion.div
          style={{ opacity: step1Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4"
        >
          <motion.div
            style={{ filter: step1Blur }}
            className="flex flex-col gap-4 text-center items-center justify-center"
          >
            <div className="w-64 h-80 rounded-2xl bg-white border border-[#b3263a]/10 flex flex-col items-center justify-center p-6 gap-4 shadow-sm">
              <div className="flex gap-2 flex-wrap justify-center">
                <span className="px-3 py-1 bg-[#fff8f7] border border-[#b3263a]/10 rounded-full text-sm font-inter text-[#594141]">
                  Loyalty
                </span>
                <span className="px-3 py-1 bg-[#fff8f7] border border-[#b3263a]/10 rounded-full text-sm font-inter text-[#594141]">
                  Introvert
                </span>
                <span className="px-3 py-1 bg-[#ff5f6d]/20 rounded-full text-sm font-inter text-[#b3263a] font-medium">
                  Dry Humor
                </span>
              </div>
              <div className="w-full h-[1px] bg-[#b3263a]/5 my-2" />
              <p className="text-[#594141] italic font-inter text-sm">
                "Looking for someone to overanalyze movies with."
              </p>
            </div>
            <h3 className="text-3xl md:text-5xl font-jakarta font-bold text-[#261818] mt-8 max-w-2xl">
              Because people are more than a profile picture.
            </h3>
          </motion.div>
        </motion.div>

        {/* STEP 2 */}
        <motion.div
          style={{ opacity: step2Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4"
        >
          <div className="w-64 p-4 rounded-2xl bg-white border border-[#b3263a]/10 shadow-sm flex items-center gap-4 mb-12">
            <div className="w-10 h-10 rounded-full bg-[#ff5f6d] flex items-center justify-center">
              <span className="material-symbols-outlined text-white">
                play_arrow
              </span>
            </div>
            <div className="flex-1 h-2 bg-[#fff8f7] rounded-full overflow-hidden">
              <div className="h-full w-[40%] bg-[#ff5f6d]" />
            </div>
            <span className="text-xs text-[#594141]">0:12</span>
          </div>
          <h3 className="text-3xl md:text-5xl font-jakarta font-bold text-[#261818] max-w-2xl text-center">
            Curiosity creates better conversations.
          </h3>
        </motion.div>

        {/* STEP 3 */}
        <motion.div
          style={{ opacity: step3Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4"
        >
          <div className="relative w-64 h-80 rounded-2xl overflow-hidden mb-12 shadow-lg">
            <div className="absolute inset-0 bg-gradient-to-br from-[#ff5f6d] to-[#b3263a] flex items-center justify-center">
              <span className="material-symbols-outlined text-[80px] text-white/50">
                sentiment_satisfied
              </span>
            </div>
            <motion.div
              style={{
                opacity: useTransform(fogDissolve, [0, 1], [1, 0]),
                backdropFilter: "blur(20px)",
              }}
              className="absolute inset-0 bg-[#fff8f7]/50"
            />
          </div>
          <h3 className="text-3xl md:text-5xl font-jakarta font-bold text-[#261818] max-w-3xl text-center leading-tight">
            The moment appearance becomes the least interesting thing about
            them.
          </h3>
        </motion.div>
      </div>
    </section>
  );
}

// ─── SCENE 5: EXPECTATION VS REALITY ──────────────────────────────────────────
function Scene5Expectation() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start center", "end end"],
  });

  const questionOp = useTransform(
    scrollYProgress,
    [0.1, 0.3, 0.4, 0.5],
    [0, 1, 1, 0],
  );

  const revealOp = useTransform(scrollYProgress, [0.6, 0.8], [0, 1]);
  const revealY = useTransform(scrollYProgress, [0.6, 0.8], [50, 0]);

  return (
    <section
      ref={containerRef}
      className="relative h-[300vh] w-full bg-[#fff8f7]"
    >
      <div className="sticky top-0 h-screen w-full flex flex-col items-center justify-center px-4">
        <motion.div
          style={{ opacity: questionOp }}
          className="absolute inset-0 flex flex-col items-center justify-center w-full px-4"
        >
          <div className="flex flex-col md:flex-row gap-8 mb-12 w-full max-w-4xl justify-center">
            <div className="flex-1 bg-white border border-[#b3263a]/10 shadow-sm rounded-3xl p-8">
              <h4 className="text-[#ff5f6d] font-jakarta font-bold mb-4">
                Profile A
              </h4>
              <ul className="text-[#594141] font-inter space-y-2 text-lg">
                <li>Loves astronomy</li>
                <li>Writes poetry</li>
                <li>Introvert</li>
              </ul>
            </div>
            <div className="flex-1 bg-white border border-[#b3263a]/10 shadow-sm rounded-3xl p-8">
              <h4 className="text-[#81550a] font-jakarta font-bold mb-4">
                Profile B
              </h4>
              <ul className="text-[#594141] font-inter space-y-2 text-lg">
                <li>Travels solo</li>
                <li>Plays guitar</li>
                <li>Night owl</li>
              </ul>
            </div>
          </div>
          <h3 className="text-4xl md:text-6xl font-jakarta font-bold text-[#261818]">
            Who would you choose?
          </h3>
        </motion.div>

        <motion.div
          style={{ opacity: revealOp, y: revealY }}
          className="absolute inset-0 flex flex-col items-center justify-center w-full px-4 text-center"
        >
          <h3 className="text-3xl md:text-5xl font-jakarta font-bold text-[#261818] mb-6">
            They are the same person.
          </h3>
          <p className="text-xl md:text-2xl text-[#594141] font-inter max-w-2xl">
            When you stop judging by a single photo, people become infinitely
            more interesting.
          </p>
          <h4 className="text-5xl md:text-7xl font-jakarta font-black text-[#b3263a] mt-12">
            That's the point.
          </h4>
        </motion.div>
      </div>
    </section>
  );
}

// ─── SCENE 6: HUMAN STORIES ───────────────────────────────────────────────────
function Scene6Stories() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const story1Op = useTransform(
    scrollYProgress,
    [0, 0.1, 0.2, 0.3],
    [0, 1, 1, 0],
  );
  const story2Op = useTransform(
    scrollYProgress,
    [0.33, 0.43, 0.53, 0.63],
    [0, 1, 1, 0],
  );
  const story3Op = useTransform(
    scrollYProgress,
    [0.66, 0.76, 0.86, 0.96],
    [0, 1, 1, 0],
  );

  const bgGradient = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [
      "radial-gradient(circle at 20% 80%, rgba(255,95,109,0.1) 0%, transparent 50%)",
      "radial-gradient(circle at 80% 20%, rgba(129,85,10,0.1) 0%, transparent 50%)",
      "radial-gradient(circle at 50% 50%, rgba(179,38,58,0.1) 0%, transparent 60%)",
    ],
  );

  return (
    <section
      ref={containerRef}
      className="relative h-[400vh] w-full bg-[#fff8f7]"
    >
      <motion.div
        style={{ background: bgGradient }}
        className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.03] pointer-events-none mix-blend-overlay"
          style={{
            backgroundImage:
              'url("data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E")',
          }}
        ></div>

        <motion.h2
          style={{ opacity: story1Op }}
          className="absolute text-4xl md:text-6xl lg:text-[80px] font-jakarta font-bold text-[#261818] text-center max-w-5xl leading-tight px-4 tracking-tighter"
        >
          "We talked for 18 days before seeing each other."
        </motion.h2>

        <motion.h2
          style={{ opacity: story2Op }}
          className="absolute text-4xl md:text-6xl lg:text-[80px] font-jakarta font-bold text-[#261818] text-center max-w-5xl leading-tight px-4 tracking-tighter"
        >
          "She knew my childhood fears before she knew my eye color."
        </motion.h2>

        <motion.h2
          style={{ opacity: story3Op }}
          className="absolute text-4xl md:text-6xl lg:text-[80px] font-jakarta font-bold text-[#261818] text-center max-w-5xl leading-tight px-4 tracking-tighter"
        >
          "When we finally revealed, it felt like meeting an old friend."
        </motion.h2>
      </motion.div>
    </section>
  );
}

// ─── SCENE 7: PHILOSOPHY ────────────────────────────────────────────────────────
function Scene7Philosophy() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const state1Op = useTransform(
    scrollYProgress,
    [0, 0.1, 0.25, 0.3],
    [0, 1, 1, 0],
  );
  const state2Op = useTransform(
    scrollYProgress,
    [0.33, 0.43, 0.58, 0.63],
    [0, 1, 1, 0],
  );
  const state3Op = useTransform(
    scrollYProgress,
    [0.66, 0.76, 0.9, 1],
    [0, 1, 1, 0],
  );

  return (
    <section
      ref={containerRef}
      className="relative h-[400vh] w-full bg-[#fff8f7]"
    >
      <div className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden">
        {/* Statement 1 */}
        <motion.div
          style={{ opacity: state1Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center"
        >
          <h3 className="text-3xl md:text-5xl font-inter text-[#594141] mb-8">
            Dating apps optimize attention.
          </h3>
          <h2 className="text-5xl md:text-7xl font-jakarta font-bold text-[#fdc16f]">
            Whispr optimizes connection.
          </h2>
        </motion.div>

        {/* Statement 2 */}
        <motion.div
          style={{ opacity: state2Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center"
        >
          <h3 className="text-3xl md:text-5xl font-inter text-[#594141] mb-8">
            Others reward appearance.
          </h3>
          <h2 className="text-5xl md:text-7xl font-jakarta font-bold text-[#b3263a]">
            Whispr rewards authenticity.
          </h2>
        </motion.div>

        {/* Statement 3 */}
        <motion.div
          style={{ opacity: state3Op }}
          className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center"
        >
          <h3 className="text-3xl md:text-5xl font-inter text-[#594141] mb-8">
            Others create pressure.
          </h3>
          <h2 className="text-5xl md:text-7xl font-jakarta font-bold text-[#ff5f6d]">
            Whispr creates curiosity.
          </h2>
        </motion.div>
      </div>
    </section>
  );
}

// ─── SCENE 8: COMMUNITY ───────────────────────────────────────────────────────
function Scene8Community() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start center", "end end"],
  });

  const counterOp = useTransform(scrollYProgress, [0, 0.2], [0, 1]);

  const t1 = useTransform(scrollYProgress, [0.2, 0.4, 0.5, 0.6], [0, 1, 1, 0]);
  const t2 = useTransform(scrollYProgress, [0.4, 0.6, 0.7, 0.8], [0, 1, 1, 0]);
  const t3 = useTransform(scrollYProgress, [0.6, 0.8, 0.9, 1], [0, 1, 1, 0]);

  return (
    <section
      ref={containerRef}
      className="relative h-[250vh] w-full bg-[#fff8f7]"
    >
      <div className="sticky top-0 h-screen w-full flex flex-col items-center justify-center px-4">
        <motion.div style={{ opacity: counterOp }} className="text-center z-10">
          <h2 className="text-6xl md:text-8xl font-jakarta font-black text-[#261818] mb-4 tracking-tighter">
            12,847
          </h2>
          <p className="text-xl md:text-2xl font-inter text-[#594141]">
            people waiting to meet minds first.
          </p>
        </motion.div>

        <motion.div
          style={{
            opacity: t1,
            y: useTransform(scrollYProgress, [0.2, 0.6], [50, -50]),
          }}
          className="absolute top-[20%] left-[10%] max-w-xs text-[#594141]/70 font-inter italic text-lg pointer-events-none hidden md:block"
        >
          "Looking for someone curious."
        </motion.div>

        <motion.div
          style={{
            opacity: t2,
            y: useTransform(scrollYProgress, [0.4, 0.8], [50, -50]),
          }}
          className="absolute bottom-[20%] right-[10%] max-w-xs text-[#594141]/70 font-inter italic text-lg pointer-events-none hidden md:block"
        >
          "Someone who understands silence."
        </motion.div>

        <motion.div
          style={{
            opacity: t3,
            y: useTransform(scrollYProgress, [0.6, 1], [50, -50]),
          }}
          className="absolute top-[50%] left-[70%] max-w-xs text-[#594141]/70 font-inter italic text-lg pointer-events-none hidden md:block"
        >
          "Someone who asks better questions."
        </motion.div>
      </div>
    </section>
  );
}

// ─── SCENE 9: FINAL WAITLIST ──────────────────────────────────────────────────
function Scene9Waitlist() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage("You're on the list. We'll be in touch.");
        setEmail("");
      } else {
        setMessage(data.error?.message || "Failed to join.");
      }
    } catch {
      setMessage("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="relative min-h-screen w-full flex flex-col items-center justify-center px-4 py-24 bg-[#fff8f7] z-10">
      <motion.div
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-200px" }}
        transition={{ duration: 1.5, ease: "easeOut" }}
        className="max-w-4xl w-full text-center flex flex-col items-center"
      >
        <h1 className="text-5xl md:text-7xl lg:text-[90px] leading-[1.1] font-jakarta font-extrabold text-[#261818] mb-8 tracking-tighter">
          Maybe the best connections begin before the first impression.
        </h1>
        <p className="text-xl md:text-2xl text-[#594141] font-inter mb-16 max-w-2xl">
          Join the generation choosing curiosity over judgment.
        </p>

        <form
          onSubmit={handleSubmit}
          className="w-full max-w-lg flex flex-col gap-4 relative z-20"
        >
          <div className="w-full flex items-stretch rounded-2xl bg-white border border-[#b3263a]/10 shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-[#b3263a]/50 transition-all">
            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex-1 min-w-0 px-4 sm:px-6 py-4 sm:py-5 bg-transparent text-[#261818] placeholder:text-[#594141]/50 focus:outline-none font-inter text-sm sm:text-lg"
            />
            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="shrink-0 whitespace-nowrap flex items-center justify-center px-3 sm:px-6 py-4 sm:py-5 border-l border-[#b3263a]/10 bg-[#b3263a] text-white font-jakarta font-bold text-xs sm:text-base hover:bg-[#910525] transition-all disabled:opacity-70 disabled:cursor-wait"
            >
              {loading ? "Joining..." : "Join The Waitlist"}
            </motion.button>
          </div>
          {message && (
            <p className="text-[#b3263a] font-inter text-center">
              {message}
            </p>
          )}
        </form>
      </motion.div>
    </section>
  );
}

// ─── STICKY HEADER NAVBAR ─────────────────────────────────────────────────────
function Header() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "bg-white/80 backdrop-blur-md border-b border-[#b3263a]/10 py-3 shadow-sm"
          : "bg-transparent py-4 sm:py-6"
      }`}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 sm:px-6 min-w-0">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink"
        >
          <span className="font-jakarta font-extrabold tracking-tighter text-[#b3263a] text-xl sm:text-2xl whitespace-nowrap">
            whispr
          </span>

          <span className="rounded-full bg-[#b3263a]/10 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#b3263a] whitespace-nowrap">
            LIVE
          </span>
        </Link>

        {/* Right Side */}
        <div className="flex items-center gap-2 sm:gap-6 shrink-0">
          
        </div>
      </div>
    </header>
  );
}

// ─── MAIN ORCHESTRATOR ────────────────────────────────────────────────────────
export default function LandingPage() {
  return (
    <ReactLenis root options={{ lerp: 0.05, smoothWheel: true }}>
      <main className="w-full bg-[#fff8f7] selection:bg-[#ff5f6d]/20 selection:text-[#b3263a]">
        <Header />
        <Scene1Hero />
        <Scene2Problem />
        <Scene3WhatIf />
        <Scene4Journey />
        <Scene5Expectation />
        <Scene6Stories />
        <Scene7Philosophy />
        <Scene8Community />
        <Scene9Waitlist />
      </main>
    </ReactLenis>
  );
}
