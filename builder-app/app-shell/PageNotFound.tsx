/** An address the builder has no screen for, as Next.js's 404 page shows it in hosted LessWordPress. */
export function PageNotFound() {
  return (
    <div className="flex flex-1 items-center justify-center text-center">
      <h1 className="mr-5 inline-block border-r border-black/30 pr-6 text-2xl font-medium leading-[49px]">404</h1>
      <h2 className="text-sm leading-[49px]">This page could not be found.</h2>
    </div>
  );
}
