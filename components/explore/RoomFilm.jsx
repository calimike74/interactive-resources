'use client';
import { useEffect, useRef } from 'react';

// A room's card shows the room being used, not a picture of it (Mike, 29 Dec 2026). Silent, a few seconds, looped.
// It plays only while it is on screen, and stays on its still for anyone who has asked for less movement.
export default function RoomFilm({ slug, className, width, height }) {
    const ref = useRef(null);
    useEffect(() => {
        const v = ref.current;
        if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const io = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) { v.play().catch(() => {}); } else { v.pause(); }
        }, { threshold: 0.35 });
        io.observe(v);
        return () => io.disconnect();
    }, []);
    return (
        <video ref={ref} className={className} width={width} height={height} muted loop playsInline preload="none"
            poster={`/explore/rooms/film/${slug}.jpg`} src={`/explore/rooms/film/${slug}.mp4`} aria-hidden="true" tabIndex={-1} />
    );
}
