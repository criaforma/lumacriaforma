import { createFileRoute } from "@tanstack/react-router";
import { metadadosNina } from "../-metadados";
import { TelaDemonstracoes } from "@/features/demonstracao/TelaDemonstracoes";

export const Route = createFileRoute("/app/demonstracoes")({
  head: () => metadadosNina("Demonstrações", "Demonstrações privadas de atendimento e vendas da Luma por empresa."),
  component: TelaDemonstracoes,
});