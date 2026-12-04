"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import "./home-hero-video.css";

/** Full-bleed looping hero video. The poster paints first; the video fades in once it can play. */
export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    const video = ref.current;
    if (!video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = () => video.classList.add("is-ready");
    video.addEventListener("playing", show, { once: true });
    // Phones get the lighter 720p cut; the file is chosen before anything is downloaded.
    video.src = window.matchMedia("(max-width: 700px)").matches ? "/hero/hero-m.mp4" : "/hero/hero.mp4";
    void video.play().catch(() => undefined);
    return () => video.removeEventListener("playing", show);
  }, []);
  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  };
  return (
    <>
      <div className="hv-media" aria-hidden="true">
        <video ref={ref} muted loop playsInline preload="auto" poster="/hero/poster.jpg" tabIndex={-1} />
      </div>
      <button type="button" className="hv-toggle" onClick={toggle} aria-label={playing ? "배경 영상 일시정지" : "배경 영상 재생"}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>
    </>
  );
}
