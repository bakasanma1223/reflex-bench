import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { getTest, TESTS } from "@/lib/tests";
import { ReactionTimeTest } from "@/components/tests/reaction-time";
import { SequenceMemoryTest } from "@/components/tests/sequence-memory";
import { AimTrainerTest } from "@/components/tests/aim-trainer";
import { NumberMemoryTest } from "@/components/tests/number-memory";
import { VerbalMemoryTest } from "@/components/tests/verbal-memory";
import { ChimpTest } from "@/components/tests/chimp-test";
import { VisualMemoryTest } from "@/components/tests/visual-memory";
import { TypingTest } from "@/components/tests/typing-test";
import { ClickSpeedTest } from "@/components/tests/click-speed";
import { StroopTest } from "@/components/tests/stroop-test";
import { GoNoGoTest } from "@/components/tests/go-no-go";
import { NBackTest } from "@/components/tests/n-back";
import { MathReflexTest } from "@/components/tests/math-reflex";
import { FlankerTest } from "@/components/tests/flanker-test";
import { AudioReactionTimeTest } from "@/components/tests/audio-reaction-time";
import { TestErrorBoundary } from "@/components/test-error-boundary";
import ogImage from "@/assets/og-image.jpg";

export const Route = createFileRoute("/tests/$testId")({
  loader: ({ params }) => {
    const test = getTest(params.testId);
    if (!test) throw notFound();
    return {
      test: { id: test.id, name: test.name, description: test.description },
    };
  },
  head: ({ loaderData, params }) => {
    const title = loaderData
      ? `${loaderData.test.name} — ReflexBench`
      : "Test — ReflexBench";
    const description =
      loaderData?.test.description ?? "A ReflexBench cognitive test.";
    const path = `/tests/${params.testId}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: path },
        { property: "og:image", content: ogImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: path }],
    };
  },
  notFoundComponent: TestNotFound,
  component: TestPage,
});

function TestPage() {
  const { testId } = Route.useParams();
  const test = getTest(testId === "typing" ? "typing-test" : testId);

  const body = (() => {
    switch (testId) {
      case "reaction-time":
        return <ReactionTimeTest />;
      case "sequence-memory":
        return <SequenceMemoryTest />;
      case "aim-trainer":
        return <AimTrainerTest />;
      case "number-memory":
        return <NumberMemoryTest />;
      case "verbal-memory":
        return <VerbalMemoryTest />;
      case "chimp-test":
        return <ChimpTest />;
      case "visual-memory":
        return <VisualMemoryTest />;
      case "typing-test":
      case "typing":
        return <TypingTest />;
      case "click-speed":
        return <ClickSpeedTest />;
      case "stroop-test":
        return <StroopTest />;
      case "go-no-go":
        return <GoNoGoTest />;
      case "n-back":
        return <NBackTest />;
      case "math-reflex":
        return <MathReflexTest />;
      case "flanker-test":
        return <FlankerTest />;
      case "audio-reaction-time":
        return <AudioReactionTimeTest />;
      default:
        throw notFound();
    }
  })();

  // key on testId so switching between tests remounts (and resets) the
  // boundary + all in-flight timers/state from the previous test.
  return (
    <TestErrorBoundary key={testId} testName={test?.name}>
      {body}
    </TestErrorBoundary>
  );
}

function TestNotFound() {
  return (
    <div className="mx-auto max-w-lg px-6 py-24 text-center">
      <h1 className="text-3xl font-bold">Test not found</h1>
      <p className="mt-2 text-muted-foreground">
        That test doesn't exist. Try one of the {TESTS.length} available tests.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Back to all tests</Link>
      </Button>
    </div>
  );
}
