import { tokenRequest } from "./gemini-contract";
export async function mintGeminiToken() {
  const key = process.env["UDC_AYRA_GEMINI_LIVE_API_KEY"];
  const gateway = process.env["LOVABLE_API_KEY"];
  if (!key || !gateway)
    throw new Error(
      "Gemini connection is not configured. Add your key through the secure connector card.",
    );
  const response = await fetch(
    "https://connector-gateway.lovable.dev/udc_ayra_gemini_live/v1beta/auth_tokens",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${gateway}`,
        "X-Connection-Api-Key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(tokenRequest(Date.now())),
    },
  );
  if (!response.ok) {
    const status = response.status;
    // Never return or log provider bodies: credential/token details can appear there.
    await response.text();
    throw new Error(
      status === 401 || status === 403
        ? `Gemini rejected the key or Live permission (HTTP ${status}). Check the secure connection and Google project access.`
        : status === 429
          ? "Gemini quota is exhausted (HTTP 429). Check your Google quota/billing before another test."
          : `Gemini could not create a live session (HTTP ${status}). No automatic retry was made.`,
    );
  }
  const value: unknown = await response.json();
  if (
    !value ||
    typeof value !== "object" ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !value.name
  )
    throw new Error("Gemini returned no temporary live token.");
  return { token: value.name };
}
