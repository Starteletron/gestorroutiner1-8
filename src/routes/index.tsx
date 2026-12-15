import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Projeto em branco" },
      {
        name: "description",
        content: "Uma página em branco, pronta para receber o que você quiser construir.",
      },
      { property: "og:title", content: "Projeto em branco" },
      {
        property: "og:description",
        content: "Uma página em branco, pronta para receber o que você quiser construir.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <div className="min-h-screen bg-background" />;
}
