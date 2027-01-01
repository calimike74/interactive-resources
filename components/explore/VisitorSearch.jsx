'use client';
import { useSyncExternalStore } from 'react';
import CommandPalette from '@/components/CommandPalette';

// Signed-in readers have Search in the site bar, so the page's own box showed twice for them (Mike, 1 Jan 2027).
// Visitors have no search in the bar and keep this one. The page's CSS hides the box for members before this runs;
// unmounting it here also stops two searches answering the same Cmd+K.
const noChange = () => () => {};
const isMember = () => /(^|;\s*)mts_signed_in=1(;|$)/.test(document.cookie);

export default function VisitorSearch({ className }) {
    const member = useSyncExternalStore(noChange, isMember, () => false);
    if (member) return null;
    return <div className={className}><CommandPalette /></div>;
}
