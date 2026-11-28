import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl">
      <div className="glass flex flex-col items-center gap-3 px-6 py-16 text-center">
        <p className="tabular text-5xl font-semibold text-slate-600">404</p>
        <h2 className="text-lg font-semibold text-slate-50">Page not found</h2>
        <p className="text-sm text-slate-400">The address may be mistyped, or the page has moved.</p>
        <Button variant="outline" asChild className="mt-2">
          <Link to="/dashboard">Go to overview</Link>
        </Button>
      </div>
    </div>
  );
}
