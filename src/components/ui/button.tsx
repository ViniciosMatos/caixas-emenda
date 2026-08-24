// Importa o componente base (primitivo) de botão da biblioteca @base-ui/react/button
// Isso fornece comportamento acessível de botão (WAI-ARIA) por padrão
import { Button as ButtonPrimitive } from "@base-ui/react/button"

// Importa funções do class-variance-authority (cva) para gerenciar variantes de estilo CSS dinâmicas
// e VariantProps para extrair as tipagens das variantes de forma automática no TypeScript
import { cva, type VariantProps } from "class-variance-authority"

// Importa a função utilitária "cn" que mescla classes Tailwind/CSS resolvendo conflitos de forma eficiente
import { cn } from "@/lib/utils"

// Define as variantes de estilo do botão usando CVA (Class Variance Authority)
const buttonVariants = cva(
  // Classe base compartilhada por todos os botões (posicionamento, fontes, transições e comportamentos de foco/erro/disabled)
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    // Define as categorias de customização do botão
    variants: {
      // Diferentes estilos visuais (variantes de cor e fundo)
      variant: {
        // Estilo padrão: cor primária definida no tema global
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Estilo de contorno/borda: fundo transparente ou mutado e bordas visíveis
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        // Estilo secundário: cores mais discretas que o botão principal
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        // Estilo fantasma: sem borda ou fundo, mudando apenas no efeito hover
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        // Estilo destrutivo: tons vermelhos para indicar ações de perigo ou exclusão
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        // Estilo link: simula o comportamento estético de um link de hipertexto comum
        link: "text-primary underline-offset-4 hover:underline",
      },
      // Diferentes tamanhos (altura, largura, espaçamentos internos e arredondamento)
      size: {
        // Tamanho padrão de botão
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        // Tamanho extra pequeno (XS)
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        // Tamanho pequeno (SM)
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        // Tamanho grande (LG)
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        // Tamanho quadrado específico para ícones (Icon)
        icon: "size-8",
        // Ícone extra pequeno
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        // Ícone pequeno
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        // Ícone grande
        "icon-lg": "size-9",
      },
    },
    // Define as variantes aplicadas se nenhuma for especificada no uso do componente
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// Declaração do componente React "Button" usando tipagens herdadas do Base UI e variantes do CVA
function Button({
  className, // Classes CSS adicionais passadas externamente
  variant = "default", // Variante visual (padrão 'default')
  size = "default", // Tamanho do botão (padrão 'default')
  ...props // Todas as demais propriedades nativas do botão (ex: onClick, type, disabled)
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    // Renderiza o botão primitivo com comportamento de acessibilidade
    <ButtonPrimitive
      data-slot="button" // Identificador de slot útil para seletores CSS do Base UI
      // Junta as variantes de estilo geradas com as classes recebidas via parâmetro
      className={cn(buttonVariants({ variant, size, className }))}
      {...props} // Repassa todos os atributos adicionais
    />
  )
}

// Exporta o componente Button e as variantes de estilo para uso em outras partes do sistema
export { Button, buttonVariants }
