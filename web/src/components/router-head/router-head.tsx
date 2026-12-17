import { useDocumentHead, useLocation } from "@builder.io/qwik-city";

import { component$ } from "@builder.io/qwik";

const SITE_URL = "https://www.zabezpieczsie.pl";
const DEFAULT_TITLE =
  "ZabezpieczSie.pl - Kompletna lista kontrolna bezpieczeństwa osobistego, która zapewni bezpieczeństwo Twojego cyfrowego życia";
const DEFAULT_DESCRIPTION =
  "Kompletna lista kontrolna bezpieczeństwa osobistego, która zapewni bezpieczeństwo Twojego cyfrowego życia";
const DEFAULT_OG_IMAGE = "/og/og-zabezpieczsie.png";
const DEFAULT_OG_IMAGE_ALT =
  "Zabezpiecz się. Punkt po punkcie. Darmowa checklista bezpieczeństwa cyfrowego na zabezpieczsie.pl";

export const RouterHead = component$(() => {
  const head = useDocumentHead();
  const loc = useLocation();

  const title = head.title || DEFAULT_TITLE;
  const description =
    head.meta.find((m) => m.name === "description")?.content ||
    DEFAULT_DESCRIPTION;
  const ogImage = new URL(
    (head.frontmatter.ogImage as string | undefined) ?? DEFAULT_OG_IMAGE,
    SITE_URL,
  ).href;
  const ogImageAlt =
    (head.frontmatter.ogImageAlt as string | undefined) ?? DEFAULT_OG_IMAGE_ALT;

  return (
    <>
      {/* Basics */}
      <title>{title}</title>
      <meta name="description" content={description} />
      
      {/* Site config */}
      <link rel="canonical" href={loc.url.href} />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
      <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
      <link rel="icon" type="image/x-icon" href="/favicon.ico" />
      <link rel="icon" type="image/png" sizes="192x192" href="/android-chrome-192x192.png" />
      <link rel="icon" type="image/png" sizes="512x512" href="/android-chrome-512x512.png" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta name="theme-color" content="#0047ff" />
      <link rel="manifest" href="/manifest.json" />

      {/* Open Graph / Facebook */}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="ZabezpieczSie.pl" />
      <meta property="og:locale" content="pl_PL" />
      <meta property="og:url" content={loc.url.href} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={ogImageAlt} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={loc.url.href} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      <meta name="twitter:image:alt" content={ogImageAlt} />

      {/* description is rendered above; skip it here to avoid a duplicate tag */}
      {head.meta.filter((m) => m.name !== "description").map((m) => (
        <meta key={m.key} {...m} />
      ))}

      {head.links.map((l) => (
        <link key={l.key} {...l} />
      ))}

      {head.styles.map((s) => (
        <style key={s.key} {...s.props} dangerouslySetInnerHTML={s.style} />
      ))}

      {head.scripts.map((s) => (
        <script key={s.key} {...s.props} dangerouslySetInnerHTML={s.script} />
      ))}
    </>
  );
});
