import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { isAdminUserId } from "@/lib/admin";
import { TESTS, getTest } from "@/lib/tests";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Star } from "lucide-react";

export const Route = createFileRoute("/admin/feedback")({
  head: () => ({
    meta: [
      { title: "Admin — Feedback" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminFeedbackPage,
});

interface FeedbackRow {
  id: string;
  test_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  user_id: string | null;
}

interface EventRow {
  test_id: string;
  event_type: "test_started" | "test_completed" | "test_abandoned";
}

function AdminFeedbackPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!isAdminUserId(user?.id)) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="text-3xl font-bold">Not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This page doesn't exist.
        </p>
        <Link to="/" className="mt-6 inline-block text-sm text-primary hover:underline">
          Back to ReflexBench →
        </Link>
      </div>
    );
  }

  return <AdminDashboard />;
}

function AdminDashboard() {
  const feedbackQuery = useQuery({
    queryKey: ["admin", "feedback"],
    queryFn: async (): Promise<FeedbackRow[]> => {
      const { data, error } = await supabase
        .from("feedback")
        .select("id, test_id, rating, comment, created_at, user_id")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as FeedbackRow[];
    },
  });

  const eventsQuery = useQuery({
    queryKey: ["admin", "events"],
    queryFn: async (): Promise<EventRow[]> => {
      const { data, error } = await supabase
        .from("events")
        .select("test_id, event_type")
        .limit(10000);
      if (error) throw error;
      return (data ?? []) as EventRow[];
    },
  });

  const counts = new Map<
    string,
    { started: number; completed: number; abandoned: number }
  >();
  for (const t of TESTS) {
    counts.set(t.id, { started: 0, completed: 0, abandoned: 0 });
  }
  for (const ev of eventsQuery.data ?? []) {
    const bucket =
      counts.get(ev.test_id) ??
      { started: 0, completed: 0, abandoned: 0 };
    if (ev.event_type === "test_started") bucket.started++;
    else if (ev.event_type === "test_completed") bucket.completed++;
    else if (ev.event_type === "test_abandoned") bucket.abandoned++;
    counts.set(ev.test_id, bucket);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Feedback & funnel
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Recent usability signals across all tests.
      </p>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Funnel per test</h2>
        <div className="mt-4 overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Test</TableHead>
                <TableHead className="text-right">Started</TableHead>
                <TableHead className="text-right">Completed</TableHead>
                <TableHead className="text-right">Abandoned</TableHead>
                <TableHead className="text-right">Completion %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {TESTS.map((t) => {
                const c = counts.get(t.id) ?? {
                  started: 0,
                  completed: 0,
                  abandoned: 0,
                };
                const pct =
                  c.started > 0
                    ? Math.round((c.completed / c.started) * 100)
                    : 0;
                return (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.started}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-green-500">
                      {c.completed}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-amber-500">
                      {c.abandoned}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.started > 0 ? `${pct}%` : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        {eventsQuery.isLoading && (
          <p className="mt-2 text-xs text-muted-foreground">Loading events…</p>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold">Recent feedback</h2>
        <div className="mt-4 overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Test</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Comment</TableHead>
                <TableHead>User</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(feedbackQuery.data ?? []).map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {new Date(f.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell className="font-medium">
                    {getTest(f.test_id)?.name ?? f.test_id}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={
                            i < f.rating
                              ? "h-3.5 w-3.5 fill-primary text-primary"
                              : "h-3.5 w-3.5 text-muted-foreground/40"
                          }
                        />
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-md text-sm">
                    {f.comment ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {f.user_id ? f.user_id.slice(0, 8) : "anon"}
                  </TableCell>
                </TableRow>
              ))}
              {feedbackQuery.data?.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-sm text-muted-foreground"
                  >
                    No feedback yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
