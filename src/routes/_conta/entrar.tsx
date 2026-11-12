import { metadadosNina } from "../-metadados";
import { createFileRoute } from "@tanstack/react-router";

import { Entrar } from "@/features/conta";

export const Route = createFileRoute("/_conta/entrar")({
  head: () => metadadosNina("Entrar", "Entre na sua conta da Nina."),
  component: Entrar,
});
