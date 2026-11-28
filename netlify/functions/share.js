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
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    },
    body
  });

  try {

    const id =
      event.queryStringParameters?.id || "";

    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      return respond(404, "Not Found");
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
      destination.protocol !== "https:" ||
      destination.origin !== SITE
    ) {
      return respond(400, "Invalid destination");
    }

    const title = escapeHtml(card.title);
    const image = escapeHtml(card.image);
    const url = escapeHtml(destination.href);

    const shareUrl = escapeHtml(
      `${SITE}/.netlify/functions/share?id=${id}`
    );

    const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport"
content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">

<title>${title}</title>

<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:image" content="${image}">
<meta property="og:url" content="${shareUrl}">
<meta property="og:description"
content="リンク先：${url}">

<meta name="twitter:card"
content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:description"
content="リンク先：${url}">

<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: #101014;
  color: white;
  font-family: -apple-system, sans-serif;
}
main {
  max-width: 650px;
  margin: 40px auto;
  padding: 20px;
  text-align: center;
}
img {
  display: block;
  width: 100%;
  border-radius: 12px;
}
h1 {
  font-size: 22px;
}
a {
  display: block;
  margin-top: 20px;
  padding: 16px;
  color: white;
  background: #ff3986;
  border-radius: 10px;
  text-decoration: none;
  font-weight: bold;
}
p {
  color: #aaa;
  font-size: 13px;
  overflow-wrap: anywhere;
}
</style>
</head>

<body>
<main>
<h1>${title}</h1>
<img src="${image}" alt="${title}">
<p>リンク先：${url}</p>
<a href="${url}">サイトを開く</a>
</main>
</body>
</html>`;

    return respond(200, html);

  } catch (error) {

    console.error(error.message);

    return respond(500, "Server error");

  }

};