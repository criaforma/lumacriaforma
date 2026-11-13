export function metadadosNina(titulo: string, descricao: string) {
  const title = `${titulo} | Luma`;
  return { meta: [
    { title },
    { name: "description", content: descricao },
    { property: "og:title", content: title },
    { property: "og:description", content: descricao },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] };
}