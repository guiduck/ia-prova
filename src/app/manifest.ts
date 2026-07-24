import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IA Prova",
    short_name: "IA Prova",
    description: "Banco de questoes e trilhas de estudo para concursos com apoio de IA.",
    start_url: "/landing",
    display: "standalone",
    background_color: "#f7faf9",
    theme_color: "#0f766e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any"
      }
    ]
  };
}
