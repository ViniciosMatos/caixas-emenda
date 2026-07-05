// Importa a função clsx e a tipagem ClassValue para compor e manipular strings de classes condicionalmente
import { clsx, type ClassValue } from "clsx"

// Importa a função twMerge para mesclar dinamicamente classes Tailwind conflitantes (evitando duplicatas na saída final)
import { twMerge } from "tailwind-merge"

// Função cn: utilitário para agrupar e resolver classes Tailwind/CSS dinâmicas passadas por parâmetro
export function cn(...inputs: ClassValue[]) {
  // Combina as entradas dinâmicas com o clsx e depois mescla conflitos de classes Tailwind com o twMerge
  return twMerge(clsx(inputs))
}
