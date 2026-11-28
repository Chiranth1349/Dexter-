import ProjectsPage from "../projects/page";

export default function Project360Directory() {
  return <ProjectsPage searchParams={Promise.resolve({ view: "360" })} />;
}
