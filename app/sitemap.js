import { existsSync, readdirSync } from 'node:fs';
import { getAllResources } from '@/lib/resources';

export const dynamic = 'force-static';

export default function sitemap() {
  const baseUrl = 'https://resources.musictechstudio.co.uk';

  const resources = getAllResources();

  // Unlinked on the teacher's word (the old chain rack, 24 Nov 2026), so not
  // offered to search engines either (27 Dec 2026). The page itself still works.
  const UNLISTED = new Set(['signal-chain-eurorack']);

  const resourceUrls = resources.filter((resource) => !UNLISTED.has(resource.id)).map((resource) => ({
    url: `${baseUrl}/${resource.id}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  // Every Explore's own page (public/explore/<slug>/index.html). A folder of
  // shared files, such as rooms/, has no page of its own and is left out.
  const explorePages = readdirSync('public/explore', { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`public/explore/${d.name}/index.html`)).map((d) => ({
    url: `${baseUrl}/explore/${d.name}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    // The orientation page moved to the hub on 2026-07-30 and the route here is
    // now a noindex stub pointing at it. Deliberately absent from this sitemap.
    // The Map Room was unlinked on 15 Dec 2026 and left this list on 27 Dec 2026.
    // Free-download story books. Static HTML in public/ — not part of
    // getAllResources() — so they're listed here by hand.
    {
      url: `${baseUrl}/story-of-the-studio`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/story-of-synthesis`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    // The recording-history era playlist — same static-HTML-in-public pattern.
    {
      url: `${baseUrl}/recording-history`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    ...explorePages,
    ...resourceUrls,
  ];
}
