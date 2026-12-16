import { Helmet } from "react-helmet-async";
import { useBranding } from "@/hooks/useBranding";

const SITE_URL = "https://sales-stock-view.lovable.app";

interface PageMetaProps {
  /** Page name; the active company's name is appended. */
  title: string;
  description: string;
  /** Route path of the page itself (canonical and og:url are self-referencing). */
  path: string;
  /** Private screens stay out of search results. */
  noindex?: boolean;
}

export const pageTitle = (title: string, siteName: string) =>
  title && title !== siteName ? `${title} — ${siteName}` : siteName;

/** Per-route title, description and share tags. */
export const PageMeta = ({ title, description, path, noindex }: PageMetaProps) => {
  const brand = useBranding();
  const full = pageTitle(title, brand.appTitle || brand.companyName);
  const url = `${SITE_URL}${path}`;
  return (
    <Helmet>
      <title>{full}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={full} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta name="twitter:title" content={full} />
      <meta name="twitter:description" content={description} />
      {noindex ? <meta name="robots" content="noindex" /> : <link rel="canonical" href={url} />}
    </Helmet>
  );
};
