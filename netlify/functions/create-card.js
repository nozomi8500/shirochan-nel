const crypto = require("node:crypto");

const SITE = "https://shirochan-nel.netlify.app";
const BUCKET = "x-cards";

exports.handler = async (event) => {

  const respond = (statusCode, data) => ({
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(data)
  });

  if (event.httpMethod !== "POST") {
    return respond(405, {
      error: "Method Not Allowed"
    });
  }

  try {

    const SUPABASE_URL =
      process.env.SUPABASE_URL;

    const SUPABASE_KEY =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    const PASSWORD =
      process.env.CARD_ADMIN_PASSWORD;

    if (!SUPABASE_URL || !SUPABASE_KEY || !PASSWORD) {
      return respond(500, {
        error: "Server configuration missing"
      });
    }

    const body = JSON.parse(event.body || "{}");

    const supplied = crypto
      .createHash("sha256")
      .update(String(body.password || ""))
      .digest();

    const expected = crypto
      .createHash("sha256")
      .update(PASSWORD)
      .digest();

    if (!crypto.timingSafeEqual(supplied, expected)) {
      return respond(401, {
        error: "Invalid password"
      });
    }

    const title = String(
      body.title || "素人ちゃんねる"
    ).slice(0, 70);

    const destination = new URL(
      body.url || SITE
    );

    if (
      destination.protocol !== "https:" ||
      destination.origin !== SITE
    ) {
      return respond(400, {
        error: "Invalid destination"
      });
    }

    const match = String(body.image || "").match(
      /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/
    );

    if (!match) {
      return respond(400, {
        error: "Invalid image"
      });
    }

    const type = match[1];

    const buffer = Buffer.from(
      match[2],
      "base64"
    );

    if (!buffer.length || buffer.length > 4000000) {
      return respond(400, {
        error: "Invalid image size"
      });
    }

    const id = crypto.randomUUID();

    const extension =
      type === "jpeg" ? "jpg" : type;

    const filename = `${id}.${extension}`;

    const base = SUPABASE_URL.replace(/\/+$/, "");

    const storage =
      `${base}/storage/v1/object/${BUCKET}`;

    const headers = {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    };

    const upload = await fetch(
      `${storage}/${filename}`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": `image/${type}`
        },
        body: buffer
      }
    );

    if (!upload.ok) {
      throw new Error("Image upload failed");
    }

    const imageUrl =
      `${base}/storage/v1/object/public/${BUCKET}/${filename}`;

    const metadata = {
      id,
      title,
      image: imageUrl,
      url: destination.href,
      createdAt: new Date().toISOString()
    };

    const save = await fetch(
      `${storage}/${id}.json`,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(metadata)
      }
    );

    if (!save.ok) {
      throw new Error("Card save failed");
    }

    return respond(200, {
      success: true,
      id,
      url: `${SITE}/.netlify/functions/share?id=${id}`
    });

  } catch (error) {

    console.error(error.message);

    return respond(500, {
      error: "Card creation failed"
    });

  }

};