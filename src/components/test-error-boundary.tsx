import { Component, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  /** Optional label used in the fallback UI to tell the user which test crashed. */
  testName?: string;
}

interface State {
  error: Error | null;
}

/**
 * Isolates each test so a render/runtime crash inside one test does not
 * take down the site chrome or block navigation to other tests.
 */
export class TestErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: unknown) {
    console.error("[TestErrorBoundary]", this.props.testName, error, info);
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {this.props.testName
            ? `The ${this.props.testName} test hit an error.`
            : "This test hit an error."}{" "}
          Try again, or head back to pick a different test.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button onClick={this.reset} size="lg" className="h-11 px-6">
            Try again
          </Button>
          <Button asChild variant="secondary" size="lg" className="h-11 px-6">
            <Link to="/">All tests</Link>
          </Button>
        </div>
      </div>
    );
  }
}
