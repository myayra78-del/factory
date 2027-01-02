import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { liveConsent } from "./gemini-contract";
export const createGeminiLiveToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => liveConsent.parse(data))
  .handler(async () => {
    setResponseHeader("Cache-Control", "no-store");
    const { mintGeminiToken } = await import("./gemini.server");
    return mintGeminiToken();
  });
