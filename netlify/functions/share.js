const SITE = "https://shirochan-nel.netlify.app";
const BUCKET = "x-cards";

const escapeHtml = value =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

exports.handler = async (event) => {

  const respond = (statusCode, body) => ({
    statusCode,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    },
    body
  });

  try {

    const id =
      event.queryStringParameters?.id || "";

    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      return respond(404, "Card not found");
    }

    const base = process.env.SUPABASE_URL;

    if (!base) {
      return respond(500, "Configuration error");
    }

    const metadataUrl =
      base.replace(/\/+$/, "") +
      `/storage/v1/object/public/${BUCKET}/${id}.json`;

    const response = await fetch(metadataUrl);

    if (!response.ok) {
      return respond(404, "Card not found");
    }

    const card = await response.json();

    const destination = new URL(card.url);

    if (
      destination.origin !== SITE ||
      !["/", "/index.html"].includes(
        destination.pathname
      )
    ) {
      return respond(400, "Invalid destination");
    }

    const imageUrl = new URL(card.image);

    if (
      imageUrl.origin !== new URL(base).origin ||
      !imageUrl.pathname.startsWith(
        `/storage/v1/object/public/${BUCKET}/`
      )
    ) {
      return respond(400, "Invalid image");
    }

    const pageResponse = await fetch(
      SITE + "/index.html"
    );

    if (!pageResponse.ok) {
      return respond(502, "Page loading failed");
    }

    let html = await pageResponse.text();

    const title = escapeHtml(
      card.title || "素人ちゃんねる"
    );

    const image = escapeHtml(imageUrl.href);

    const description = escapeHtml(
      "素人ちゃんねるの公式サイト"
    );

    const shareUrl = escapeHtml(
      `${SITE}/.netlify/functions/share?id=${id}`
    );

    const canonical = escapeHtml(
      destination.href
    );

    html = html.replace(
      /<meta\b[^>]*(?:name|property)=["'](?:og:[^"']+|twitter:[^"']+|robots)["'][^>]*>/gi,
      ""
    );

    html = html.replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*>/gi,
      ""
    );

    const destinationJson = JSON.stringify(
      destination.pathname +
      destination.search +
      destination.hash
    ).replace(/</g, "\\u003c");

    const cardTags = `
<base href="${SITE}/">

<meta name="robots" content="noindex,follow">

<link id="canonicalUrl"
rel="canonical" href="${canonical}">

<meta property="og:site_name"
content="素人ちゃんねる">

<meta property="og:type"
content="website">

<meta property="og:title"
content="${title}">

<meta property="og:description"
content="${description}">

<meta property="og:image"
content="${image}">

<meta property="og:url"
content="${shareUrl}">

<meta name="twitter:card"
content="summary_large_image">

<meta name="twitter:title"
content="${title}">

<meta name="twitter:description"
content="${description}">

<meta name="twitter:image"
content="${image}">

<script>
history.replaceState(
  history.state,
  "",
  ${destinationJson}
);
</script>
`;

    html = html.replace(
      /<head>/i,
      () => "<head>" + cardTags
    );

    return respond(200, html);

  } catch (error) {

    console.error(error.message);

    return respond(500, "Server error");

  }

};