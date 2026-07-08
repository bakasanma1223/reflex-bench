import { useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { MessageSquare, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { submitFeedback } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { useChrome } from "@/components/chrome-context";

/**
 * Floating feedback button. Visible on test pages so users can rate the
 * test they just tried without a login. Hidden during immersive/active
 * gameplay to avoid distracting from the test itself.
 */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { immersive } = useChrome();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // Only surface on test pages — the homepage doesn't have a test context.
  const match = pathname.match(/^\/tests\/([^/]+)/);
  if (!match) return null;
  if (immersive) return null; // hide during active test

  const testId = match[1];

  const handleSubmit = async () => {
    if (rating < 1) {
      toast.error("Please pick a rating first.");
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback(testId, rating, comment);
      toast.success("Thanks for the feedback!");
      setOpen(false);
      setRating(0);
      setComment("");
    } catch (err) {
      console.error(err);
      toast.error("Couldn't send feedback. Try again?");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-foreground shadow-lg transition-colors hover:bg-accent"
          aria-label="Give feedback"
        >
          <MessageSquare className="h-4 w-4" />
          Feedback
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-40 w-[min(22rem,calc(100vw-2.5rem))] rounded-2xl border border-border bg-surface p-5 shadow-2xl">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-sm font-semibold">How was this test?</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Anonymous — no login needed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Close feedback"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = n <= (hoverRating || rating);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  onMouseEnter={() => setHoverRating(n)}
                  onMouseLeave={() => setHoverRating(0)}
                  aria-label={`Rate ${n} out of 5`}
                  className="p-1"
                >
                  <Star
                    className={cn(
                      "h-6 w-6 transition-colors",
                      active
                        ? "fill-primary text-primary"
                        : "text-muted-foreground",
                    )}
                  />
                </button>
              );
            })}
          </div>

          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Anything to add? (optional)"
            rows={3}
            className="mt-3 resize-none text-sm"
            maxLength={1000}
          />

          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="mt-3 w-full"
          >
            {submitting ? "Sending…" : "Send feedback"}
          </Button>
        </div>
      )}
    </>
  );
}
