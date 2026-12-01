const SUPABASE_URL =
  "https://wbcjcpnwgthsnwmwimcq.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_wI35EBfLjmNSWSfoSdOTOg_yakM_OdI";

const ADMIN_UID =
  "e015cf9d-9599-4096-918c-ec4e820d3b00";

function response(statusCode, data) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(data)
  };
}

exports.handler = async function(event) {

  if (event.httpMethod !== "POST") {
    return response(405, {
      error: "POSTのみ利用できます"
    });
  }

  try {

    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    if (!authorization.startsWith("Bearer ")) {
      return response(401, {
        error: "ログインが必要です"
      });
    }

    const authResponse = await fetch(
      SUPABASE_URL + "/auth/v1/user",
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: authorization
        }
      }
    );

    if (!authResponse.ok) {
      return response(401, {
        error: "Supabase認証に失敗しました"
      });
    }

    const user = await authResponse.json();

    if (user.id !== ADMIN_UID) {
      return response(403, {
        error: "管理者権限が必要です"
      });
    }

    const apiKey =
      process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return response(500, {
        error: "GEMINI_API_KEYが設定されていません"
      });
    }

    const model =
      process.env.GEMINI_MODEL ||
      "gemini-2.5-flash-lite";

    console.log("Gemini Model:", model);

    const aiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [{
              text: "箱根温泉旅行の紹介文を日本語で50文字程度で作成してください。"
            }]
          }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 512
          }
        })
      }
    );

    console.log(
      "Gemini HTTP Status:",
      aiResponse.status
    );

    if (!aiResponse.ok) {

      const detail = await aiResponse.json()
        .catch(() => ({}));

      const status = aiResponse.status;

      const reason = String(
        detail.error?.status || "UNKNOWN"
      ).replace(/[^A-Z0-9_]/g, "");

      console.error(
        "Gemini API Error:",
        status,
        reason
      );

      return response(
        status === 429 ? 429 : 502,
        {
          error:
            "Gemini APIエラー：" +
            status + " " + reason
        }
      );
    }

    const result = await aiResponse.json();

    const candidate = result.candidates?.[0];

    if (!candidate) {
      return response(422, {
        error: "Geminiから生成結果が返されませんでした"
      });
    }

    if (candidate.finishReason !== "STOP") {
      return response(422, {
        error:
          "生成停止：" +
          String(candidate.finishReason || "UNKNOWN")
      });
    }

    const description = (
      candidate.content?.parts || []
    )
      .filter(part => !part.thought)
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!description) {
      return response(422, {
        error: "生成結果が空欄です"
      });
    }

    console.log("Gemini connection successful");

    return response(200, {
      description:
        "【通信テスト成功】" + description
    });

  } catch (error) {

    console.error(
      "Function Error:",
      error.name
    );

    return response(500, {
      error:
        "サーバー内部エラー：" +
        error.name
    });
  }
};