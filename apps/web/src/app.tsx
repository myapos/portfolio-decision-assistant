export const applicationName = 'Portfolio Decision Assistant';

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-16">
      <section aria-labelledby="page-title" className="space-y-3">
        <p className="text-sm font-medium text-muted-foreground">
          Read-only portfolio monitoring
        </p>
        <h1 id="page-title" className="text-4xl font-semibold tracking-tight">
          {applicationName}
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          The application workspace is ready for the first mock-broker vertical
          slice.
        </p>
      </section>
    </main>
  );
}
