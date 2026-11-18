import icone from "@/assets/icone-cria-forma.png.asset.json";

type Props = {
  /** Lado do ícone em px. Padrão 28 (o da barra lateral). */
  tamanho?: number | undefined;
  className?: string | undefined;
  /** Decorativo quando o nome já está escrito ao lado (padrão): sem rótulo para o leitor de tela. */
  decorativo?: boolean | undefined;
};

/**
 * A marca da Cria Forma: o ícone oficial do quadro de identidade — o disco navy com o laço em
 * creme e as duas barras coral. Um `<img>` do arquivo publicado no CDN: a arte é a original,
 * sem redesenho, e por isso aparece igual na aba do navegador (public/favicon.png) e na tela.
 */
export function MarcaCriaForma({ tamanho = 28, className, decorativo = true }: Props) {
  return (
    <img
      src={icone.url}
      width={tamanho}
      height={tamanho}
      className={className}
      alt={decorativo ? "" : "Cria Forma"}
      draggable={false}
    />
  );
}
