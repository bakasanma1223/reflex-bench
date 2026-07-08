import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { createHash } from "crypto";
import { z } from "zod";

const WINDOW_SECONDS = 2;

// Static app-scoped pepper. Rotating this invalidates existing rate-limit
// rows, which is fine — they age out on their own.
const IP_PEPPER = "reflexbench:anon-rate-limit:v1";

function hashIp(ip: string): string {
  return createHash("sha256").update(`${IP_PEPPER}:${ip}`).digest("hex");
}

/** Best-effort caller IP from the Cloudflare/edge headers. */
function callerIp(): string {
  return (
    getRequestIP({ xForwardedFor: true }) ??
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-real-ip") ??
    "unknown"
  );
}

async function checkAndRecord(action: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ipHash = hashIp(callerIp());

  const since = new Date(Date.now() - WINDOW_SECONDS * 1000).toISOString();
  const { data: recent, error: readErr } = await supabaseAdmin
    .from("anon_rate_limits")
    .select("id")
    .eq("ip_hash", ipHash)
    .eq("action", action)
    .gte("created_at", since)
    .limit(1);

  if (readErr) {
    console.error("[anon-rate-limit] lookup failed", readErr);
    // Fail closed on the rate-limit read — better to occasionally reject a
    // legit submission than let a spammer through if the check breaks.
    return false;
  }
  if (recent && recent.length > 0) return false;

  const { error: insertErr } = await supabaseAdmin
    .from("anon_rate_limits")
    .insert({ ip_hash: ipHash, action });
  if (insertErr) {
    console.error("[anon-rate-limit] record failed", insertErr);
    return false;
  }
  return true;
}

const feedbackSchema = z.object({
  testId: z.string().min(1).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).nullable(),
});

/**
 * Anonymous feedback submission with IP-based rate limiting.
 * Signed-in users go through the normal client insert path.
 */
export const submitAnonymousFeedback = createServerFn({ method: "POST" })
  .inputValidator((input) => feedbackSchema.parse(input))
  .handler(async ({ data }) => {
    const allowed = await checkAndRecord("feedback");
    if (!allowed) return { ok: false as const, rateLimited: true as const };

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const trimmed = data.comment?.trim() || null;
    const { error } = await supabaseAdmin.from("feedback").insert({
      test_id: data.testId,
      rating: data.rating,
      comment: trimmed,
      user_id: null,
    });
    if (error) {
      console.error("[anon-rate-limit] feedback insert failed", error);
      return { ok: false as const, rateLimited: false as const };
    }
    return { ok: true as const };
  });

const eventSchema = z.object({
  testId: z.string().min(1).max(100),
  eventType: z.enum(["test_started", "test_completed", "test_abandoned"]),
});

/**
 * Anonymous funnel event with IP-based rate limiting. Analytics are
 * best-effort — silently drop on rate limit.
 */
export const logAnonymousEvent = createServerFn({ method: "POST" })
  .inputValidator((input) => eventSchema.parse(input))
  .handler(async ({ data }) => {
    const allowed = await checkAndRecord(`event:${data.eventType}`);
    if (!allowed) return { ok: false as const, rateLimited: true as const };

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin.from("events").insert({
      test_id: data.testId,
      event_type: data.eventType,
      user_id: null,
    });
    if (error) {
      console.error("[anon-rate-limit] event insert failed", error);
      return { ok: false as const, rateLimited: false as const };
    }
    return { ok: true as const };
  });
