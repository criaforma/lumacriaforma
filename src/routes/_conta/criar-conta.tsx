import { metadadosNina } from "../-metadados";
import { createFileRoute } from "@tanstack/react-router";

import { CriarConta } from "@/features/conta";

// O cadastro e a passagem do login para a etapa conexão ficam em src/features/conta/.
export const Route = createFileRoute("/_conta/criar-conta")({
  head: () => metadadosNina("Criar conta", "Crie sua conta para acessar a Nina."),
  component: CriarConta,
});
