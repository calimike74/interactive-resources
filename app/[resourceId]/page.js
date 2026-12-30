import { notFound } from 'next/navigation';
import { getResource, resourceExists, getAllResources } from '@/lib/resources';
import { ResourceJsonLd } from '@/components/ResourceJsonLd';
import ResourcePageClient from './ResourcePageClient';

export function generateStaticParams() {
    return getAllResources().map(r => ({ resourceId: r.id }));
}

export async function generateMetadata({ params }) {
    const { resourceId } = await params;

    if (!resourceExists(resourceId)) {
        return {
            title: 'Resource Not Found',
        };
    }

    const resource = getResource(resourceId);

    return {
        title: resource.title,
        description: resource.description,
        keywords: resource.keywords,
        openGraph: {
            title: resource.title,
            description: resource.description,
            url: `https://resources.musictechstudio.co.uk/${resource.id}`,
            siteName: 'Interactive Resources | A-Level Music Technology',
            locale: 'en_GB',
            type: 'article',
            images: [{ url: 'https://musictechstudio.co.uk/files/og-share.jpg?v=3', width: 1200, height: 630, alt: 'Music Tech Studio: Edexcel A level Music Technology' }],
        },
        twitter: {
            card: 'summary_large_image',
            title: resource.title,
            description: resource.description,
        },
    };
}

export default async function ResourcePage({ params }) {
    const { resourceId } = await params;
    const resource = resourceExists(resourceId) ? getResource(resourceId) : null;
    // a hidden resource is off the site, not just off the lists (24 Nov 2026)
    if (resource?.hidden) notFound();

    return (
        <>
            {resource && <ResourceJsonLd resource={resource} />}
            <ResourcePageClient />
        </>
    );
}
