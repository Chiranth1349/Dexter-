export function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="app-page-heading">
      <h1 className="app-page-title">{title}</h1>
      <p className="app-page-description">{description}</p>
    </div>
  );
}
