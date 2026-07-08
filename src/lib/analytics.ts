import { supabase } from "@/integrations/supabase/client";
import {
  submitAnonymousFeedback,
  logAnonymousEvent,
} from "@/lib/anonymous-submissions.functions";

export type FunnelEvent = "test_started" | "test_completed" | "test_abandoned";

export async function logEvent(testId: string, eventType: FunnelEvent) {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id ?? null;

    if (userId) {
      // Signed-in path: normal client insert, protected by the DB rate-limit
      // trigger on public.events.
      await supabase.from("events").insert({
        test_id: testId,
        event_type: eventType,
        user_id: userId,
      });
      return;
    }

    // Anonymous path: route through a server function that rate-limits by IP.
    await logAnonymousEvent({ data: { testId, eventType } });
  } catch (err) {
    // Analytics are best-effort — never break the app.
    console.warn("[analytics] failed to log event", err);
  }
}

export async function submitFeedback(
  testId: string,
  rating: number,
  comment: string | null,
) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id ?? null;

  if (userId) {
    const { error } = await supabase.from("feedback").insert({
      test_id: testId,
      rating,
      comment: comment && comment.trim() ? comment.trim() : null,
      user_id: userId,
    });
    if (error) throw error;
    return;
  }

  // Anonymous path: IP-rate-limited server function.
  const result = await submitAnonymousFeedback({
    data: { testId, rating, comment },
  });
  if (!result.ok) {
    throw new Error(
      result.rateLimited
        ? "Too many submissions — please wait a moment before trying again."
        : "Could not send feedback. Please try again.",
    );
  }
}
