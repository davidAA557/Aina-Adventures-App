const XAI_API_KEY = process.env.XAI_API_KEY;

export async function mintVoiceToken(): Promise<{ token: string; expiresAt: number }> {
  if (!XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured");
  }

  const res = await fetch("https://api.x.ai/v1/realtime/client_secrets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      expires_after: { seconds: 3600 },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Voice token error:", res.status, text);
    throw new Error(`Failed to mint voice token: ${res.status}`);
  }

  const data = await res.json();
  return {
    token: data.value,
    expiresAt: data.expires_at,
  };
}
