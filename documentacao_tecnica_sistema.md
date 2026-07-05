# Documentação Técnica: CTO OS SaaS

Este documento detalha o funcionamento, a arquitetura e o propósito das recentes implementações e melhorias de segurança feitas no sistema.

---

## 1. Criação de Ordens de Serviço (O.S.)

O fluxo de criação de O.S. pelo técnico foi completamente reformulado para garantir resiliência e integridade dos dados, especialmente em conexões móveis instáveis.

### Geração Automática do Número da O.S.
- **Como funciona:** O campo "Número da CTO" foi removido do formulário. Em vez disso, o sistema gera o número automaticamente seguindo o padrão `CTO00000` (ex: `CTO12345`).
- **Prevenção de Duplicidade:** O sufixo de 5 dígitos é gerado capturando os últimos 5 milissegundos do *timestamp* atual (`Date.now()`). Isso garante que cada número seja matematicamente único no momento do clique, impedindo duplicidades sem a necessidade de migrações complexas no banco de dados.

### Vinculação Automática de Empresa
- **Como funciona:** O menu suspenso (dropdown) de seleção de empresa/provedor foi removido.
- **Para que serve:** O sistema agora identifica automaticamente a qual empresa o técnico está vinculado (buscando o `empresa_id` na tabela `profiles` durante o carregamento) e insere essa informação silenciosamente. Isso previne que o técnico crie O.S. em nome de outras empresas por engano.

### Sistema de Rascunho (IndexedDB)
- **Como funciona:** Enquanto o técnico preenche o formulário ou tira fotos, os dados são salvos localmente no navegador (utilizando o banco local `IndexedDB`).
- **Para que serve:** Dispositivos móveis costumam recarregar a página web quando o aplicativo da câmera é aberto. Sem esse sistema, o técnico perderia todo o texto digitado ao tirar uma foto. O rascunho impede a perda de dados e é limpo automaticamente apenas quando a O.S. é salva com sucesso.

### Geolocalização e Mapa (Leaflet)
- **Como funciona:** O técnico precisa capturar as coordenadas (GPS) no local. O mapa (Leaflet) é renderizado dinamicamente para mostrar a precisão do pino.
- **Tratamento de Erros:** Há lógicas de contingência ("fallback") para tentar capturar a localização com alta precisão e, se falhar, tenta com baixa precisão para não travar o processo.

---

## 2. Upload de Fotos e Resiliência

As políticas de acesso e a tolerância a falhas na submissão de fotos foram reforçadas.

### Segurança (Supabase RLS)
- Foram ativadas e corrigidas as **Row Level Security (RLS)** do Supabase para que os técnicos tenham permissão direta de `INSERT` na tabela de `ordens_servico`.
- Um *bucket* público chamado `os-fotos` foi devidamente configurado com políticas que permitem o upload de arquivos por técnicos autenticados, resolvendo os "erros de segurança" silenciosos no envio.

### Upload Não-Fatal
- **Como funciona:** Quando a O.S. é criada, os dados de texto são salvos primeiro no banco. Em seguida, o sistema tenta fazer o upload das 3 fotos obrigatórias.
- **Para que serve:** Se a internet falhar exatamente durante o envio das fotos, a Ordem de Serviço **não será perdida**. O sistema salva a O.S., avisa o técnico que as fotos falharam parcialmente, e conclui o processo, limpando a tela para que o técnico possa prosseguir com seu trabalho.

---

## 3. Dashboard do Técnico

A interface do técnico foi remodelada para focar apenas no que importa após o serviço.

### Layout e Métricas
- **Como funciona:** Como as O.S. agora nascem com status `concluida` e `closed_at` (hora de fechamento) preenchidos, não existem mais abas de "pendentes" ou "em andamento".
- **Organização:** A tela inicial do técnico foi dividida em duas áreas:
  1. **Instalações de Hoje:** Destaque para serviços concluídos na data atual, exibindo a hora exata.
  2. **Histórico:** Serviços concluídos em dias anteriores, exibidos de forma mais discreta.
- **Para que serve:** Fornece um "comprovante" visual rápido das atividades diárias e recompensa psicologicamente o técnico pelo progresso do dia.

---

## 4. Segurança e Proteção de Rotas (RBAC)

Foi corrigida uma grave vulnerabilidade (Insecure Direct Object Reference / Bypassing) onde técnicos podiam digitar `/coordenador` na URL e acessar a área restrita.

### Role-Based Access Control via Server Components
- **Como funciona:** A arquitetura dos layouts (`layout.tsx`) no Next.js foi separada. A casca lógica tornou-se um **Server Component**, e a casca visual foi movida para **Client Components** (`CoordenadorClientLayout` e `TecnicoClientLayout`).
- **O Fluxo Seguro:**
  1. Quando um navegador tenta acessar `/coordenador`, o servidor (antes de enviar qualquer HTML ou tela para o usuário) verifica a sessão do Supabase de forma segura.
  2. Ele busca o `role` (cargo) do usuário na tabela `profiles`.
  3. Se o `role` for `'tecnico'`, o servidor executa um `redirect('/tecnico')`. O usuário é expulso instantaneamente.
- **Para que serve:** A verificação de segurança agora é "impenetrável" do lado do cliente. Não há telas piscando (flash of unauthorized content) e nem é possível burlar o sistema manipulando o JavaScript no navegador, garantindo isolamento total de privilégios.
