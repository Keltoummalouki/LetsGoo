import { Button } from "./ui/button";

export function LoadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="loading-skeleton">
      <i />
      <i />
      <i />
    </div>
  );
}
export function LoadProblem({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="empty-state" role="alert">
      <h2>We couldn’t load {what}.</h2>
      <p>Check your connection and try again.</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}
