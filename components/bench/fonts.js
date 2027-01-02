import { Bebas_Neue, Manrope } from 'next/font/google';

// The bench's faces, from Mike's Fonts-Try note (Professional/Planning-and-
// Admin/Notes/C3+C4 Site/Fonts-Try.md, 21 Aug 2026): Manrope for every
// sentence and button ("really good"). The tool's name and the drawer's
// headings are in Bebas Neue, the site's heading face, as on every other
// page (Mike, 2 Jan 2027; Playfair Display before). Labels and values are in Manrope too, with even-width figures:
// no coding font anywhere on the site (Mike, 27 Nov 2026).
export const benchSans = Manrope({
    subsets: ['latin'],
    weight: ['400', '500', '600', '700'],
    variable: '--bench-sans',
    display: 'swap',
});

export const benchTitle = Bebas_Neue({
    subsets: ['latin'],
    weight: '400',
    variable: '--bench-title',
    display: 'swap',
});
