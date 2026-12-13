/**
 * Hotlink host allowlist. MIRROR, NOT IMPORT (same boundary rule as
 * `redline.ts`'s header: "packages/shared cannot import from scripts/
 * without breaking the portability contract" — this module must stay
 * zero-I/O and loadable by web/mobile/worker alike, which rules out
 * depending on a `scripts/` Node CLI config). This starts with the existing,
 * reviewed reputation allowlist from `scripts/content-engine/config.mjs`
 * and carries reviewed official/established source and image-CDN additions
 * used by the live-feed fallback; image-resolve.ts consumes the same predicate so image
 * resolution and publication cannot drift.
 */
export const IMAGE_HOST_ALLOWLIST: readonly string[] = [
  'taylorswift.com', 'www.taylorswift.com', 'store.taylorswift.com',
  'upload.wikimedia.org', 'commons.wikimedia.org',
  'i.ytimg.com', 'img.youtube.com',
  'billboard.com', 'www.billboard.com',
  'rollingstone.com', 'www.rollingstone.com',
  'variety.com', 'www.variety.com',
  'hollywoodreporter.com', 'www.hollywoodreporter.com',
  'people.com', 'www.people.com',
  'vogue.com', 'www.vogue.com',
  'gettyimages.com', 'media.gettyimages.com',
  'eonline.com', 'www.eonline.com', 'akns-images.eonline.com',
  'marieclaire.com', 'www.marieclaire.com',
  'cms.futurecdn.net', 'cdn.mos.cms.futurecdn.net',
  'townsquare.media',
  'nme.com', 'www.nme.com',
  'time.com', 'api.time.com',
  'cbsnews.com', 'www.cbsnews.com', 'assets1.cbsnewsstatic.com',
  'forbes.com', 'www.forbes.com', 'imageio.forbes.com',
  'apnews.com', 'dims.apnews.com',
  'today.com', 'media-cldnry.s-nbcnews.com',
  'i.abcnewsfe.com', 's.abcnews.com', 'cdn.abcotvs.com',
  'i.guim.co.uk', 'static.time.com', 'media.vanityfair.com',
  'assets.teenvogue.com', 'media.glamour.com', 'assets.newsweek.com',
  'media.cnn.com', 'image.cnbcfm.com', 'fortune.com',
  'media.nbcphiladelphia.com', 'media.nbcbayarea.com',
  'assets2.cbsnewsstatic.com', 'assets3.cbsnewsstatic.com',
  'sportshub.cbsistatic.com', 'images.foxtv.com', 'a57.foxnews.com',
  'media.npr.org', 'npr.brightspotcdn.com',
  'i.cbc.ca', 'www.rte.ie', 'images.wral.com',
  'neon.reviewjournal.com', 'www.deseret.com', 'www.inquirer.com',
  'archive.longislandpress.com', 'cdn.i-scmp.com',
  's.yimg.com', 'media.zenfs.com',
  'blogs-images.forbes.com', 'specials-images.forbesimg.com',
  'lede-admin.stereogum.com', 'deadline.com', 'wwd.com',
  'www.etonline.com', 'images.hellomagazine.com', 'graziamagazine.com',
  'imgix.bustle.com', 'images.complex.com',
  's2.r29static.com', 'static3.refinery29.com',
  'thefader-res.cloudinary.com', 'cdn.hercampus.com',
  'www.redcarpet-fashionawards.com', 'fashiongonerogue.com',
  'skift.com', 'petapixel.com', 'consequence.net',
  'www.wideopencountry.com', 'www.thelist.com', 'www.nickiswift.com',
  'headlineplanet.com', 'assets.purewow.com', 'i.iheart.com',
  'nypost.com', 'www.nypost.com',
  'jj-justjared-media.s3.amazonaws.com',
  'jj-justjared-media.s3.us-east-1.amazonaws.com',
  'jj-justjaredjr-media.s3.amazonaws.com',
  'jj-justjaredjr-media.s3.us-east-1.amazonaws.com',
  'cdn01.justjared.com',
  'www.justjared.com', 'news.ucr.edu',
  'a1.espncdn.com', 'img.mlbstatic.com', 'cdn.nba.com',
  'images2.minutemediacdn.com',
  'www.guinnessworldrecords.com', 'thewaltdisneycompany.com',
  'news.wwu.edu', 'wsjshop.com',
  'www.answerthecall.org',
  'assets.vogue.com', 'atozsports.com', 'ichef.bbci.co.uk',
  'www.usatoday.com',
  'cloudfront-us-east-1.images.arcpublishing.com',
  'd3i6fh83elv35t.cloudfront.net',
  'wish-media.s3.us-east-2.amazonaws.com',
  'zpllkavmkkjnxpedhotv.supabase.co',
  'ra-grammy-media.ncp.consulting',
  'entertainmentnow.com',
  'www.femestella.com',
  'www.shefinds.com',
  'www.blogilates.com',
  'www.thewrap.com',
  'medias.spotern.com',
  'tayswiftstyle.wordpress.com',
  'taylorpictures.net',
  'stealherstyle.net',
  'fashionsizzle.com',
  'bostonglobe-prod.cdn.arcpublishing.com',
  'www.hola.com',
  'stereogum.com', 'www.stereogum.com',
  'theguardian.com', 'www.theguardian.com',
  'bbc.co.uk', 'www.bbc.co.uk', 'bbc.com', 'www.bbc.com',
  'nytimes.com', 'www.nytimes.com', 'static01.nyt.com',
  'etonline.com',
  'elle.com', 'www.elle.com', 'harpersbazaar.com', 'www.harpersbazaar.com',
  'hips.hearstapps.com',
  'tennessean.com', 'www.tennessean.com',
  'kansascity.com', 'www.kansascity.com',
  'pitchfork.com', 'www.pitchfork.com', 'media.pitchfork.com',
  'nbcnews.com', 'www.nbcnews.com',
  'reuters.com', 'www.reuters.com',
  'snopes.com', 'www.snopes.com',
];

/** Scoped multi-tenant CDN allowlist — host + required path prefix, for
 * generic CDNs where tenant identity lives in the path, not the hostname.
 * Mirrors `CONFIG.image.scopedHostAllowlist` (see the header above). */
export interface ScopedImageHost {
  host: string;
  pathPrefix: string;
}

export const SCOPED_IMAGE_HOST_ALLOWLIST: readonly ScopedImageHost[] = [
  { host: 'cdn.shopify.com', pathPrefix: '/s/files/1/0011/4651/9637/' },
  { host: 'storage.googleapis.com', pathPrefix: '/pr-newsroom-wp/' },
  { host: 'format.creatorcdn.com', pathPrefix: '/9fcd0df5-9285-4916-8837-8946bbc00b90/' },
  { host: 'images.squarespace-cdn.com', pathPrefix: '/content/v1/6616cae0172b170a8dd0818d/' },
  { host: 'images.prismic.io', pathPrefix: '/birchbox/' },
  // Awful Announcing's uploads; its sister sites share the host.
  { host: 'cdn1.thecomeback.com', pathPrefix: '/wp-content/uploads/sites/94/' },
];
