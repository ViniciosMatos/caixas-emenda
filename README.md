# 📡 Caixas de Emenda (CEO & CTO) — Gestão Operacional de Campo

> **Sistema Interno de Engenharia & Operações de Campo** desenvolvido sob medida para telecomunicações e provedores de internet (ISPs). Resolve a perda de ordens de serviço e fotos em áreas de baixa conectividade através de arquitetura **Offline-First**, georreferenciamento de caixas e sincronização resiliente em background.

---

## 🎯 Contexto e Propósito

Construído para resolver um gargalo operacional real na rotina de implantação e manutenção de rede óptica:

- **Instabilidade de Campo:** Técnicos realizam fusões e fixação de Caixas de Emenda Óptica (CEO) e Caixas de Terminação Óptica (CTO) em locais periféricos ou rurais com sinal 4G/5G fraco ou inexistente.
- **Perda de Dados em Câmera:** Ao acionar a câmera nativa do celular para fotografar a caixa aberta/fechada, navegadores móveis costumam descartar o estado da aba por falta de memória RAM, reiniciando o formulário.
- **Auditoria e Fiscalização:** Necessidade de registrar coordenadas exatas de GPS de cada caixa, metragem de cabo drop utilizada e histórico fotográfico auditável para a coordenação técnica.

---

## 🚀 Destaques de Engenharia

### 1. Arquitetura Offline-First & Resiliência
- **Persistência Local Instantânea (IndexedDB via Dexie.js):** Conforme o técnico digita ou tira fotos, o estado é gravado localmente no dispositivo. Mesmo se o navegador fechar ou o aparelho reiniciar, o rascunho permanece intacto.
- **Sincronização em Background (Sync Engine):** Fila de envio desacoplada com retry automático assim que o dispositivo detecta reconexão à internet.
- **Submissão Segura de Fotos:** Os dados textuais da O.S. são salvos no banco prioritariamente; caso o upload de imagens falhe por oscilação de sinal, a O.S. não é perdida e o técnico pode prosseguir.

### 2. Otimização Client-Side para Redes Móveis
- **Compressão de Imagens no Aparelho:** Fotos em alta resolução da câmera (3MB a 8MB) são comprimidas diretamente no navegador via `browser-image-compression` antes da transmissão, reduzindo o consumo de dados móveis e tempo de upload.
- **Geolocalização Resiliente (Leaflet GIS):** Coleta de coordenadas com fallback automático (alta precisão via hardware de GPS vs. triangulação de rede) com visualização em mapa dinâmico.

### 3. Perfis e Controle de Acesso (RBAC)
- **Isolamento Servidor (Server Components):** Validação de perfil (`tecnico`, `coordenador`, `admin`) executada no servidor Next.js antes da entrega do HTML, prevenindo acessos indevidos a rotas administrativas e eliminando telas piscando (*zero-flash navigation*).
- **Row Level Security (RLS) no PostgreSQL:** Políticas a nível de banco garantem que técnicos só acessem dados autorizados para sua rotina operacional.

### 4. PWA (Progressive Web App)
- Instalável diretamente no smartphone (Android/iOS) via `@ducanh2912/next-pwa` e Workbox, garantindo carregamento instantâneo da casca do app sem depender de rede.

---

## 🏗️ Arquitetura da Solução

```mermaid
flowchart TD
    subgraph Mobile["📱 Técnico em Campo (PWA / Smartphone)"]
        Form["Formulário O.S. + Câmera"]
        Compress["Compressão de Imagens"]
        LocalDB[("IndexedDB / Dexie.js")]
        SyncService["Sync Service / Worker"]
        
        Form --> Compress
        Compress --> LocalDB
        LocalDB --> SyncService
    end

    subgraph Cloud["☁️ Backend & Nuvem (Next.js + Supabase)"]
        ServerActions["Server Actions (RBAC Guard)"]
        Postgres[("PostgreSQL (RLS Policies)")]
        Storage[("Storage Bucket (Fotos de Caixas)")]
        
        SyncService -.->|Ao reconectar| ServerActions
        ServerActions --> Postgres
        SyncService -.->|Upload Otimizado| Storage
    end

    subgraph Desktop["💻 Painel Operacional (Desktop Coordenador)"]
        Dashboard["Métricas Operacionais Diárias"]
        OSTable["Filtros por Bairro / Região"]
        GISMap["Mapeamento Leaflet de Caixas"]
        TechManagement["Gestão e Status da Equipe"]
        ExportPDF["Emissão de Termos & PDF"]
        
        Postgres --> Dashboard
        Postgres --> OSTable
        Postgres --> GISMap
        Postgres --> TechManagement
        OSTable --> ExportPDF
    end
```

---

## 🛠️ Tecnologias

- **Frontend:** [Next.js 16](https://nextjs.org/) (App Router), [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/)
- **Armazenamento Local & PWA:** [Dexie.js](https://dexie.org/) (IndexedDB), `@ducanh2912/next-pwa` (Workbox)
- **Backend & Banco de Dados:** [Supabase](https://supabase.com/) (PostgreSQL 15+, RLS, Auth, Storage)
- **Mapeamento & Utilitários:** [Leaflet](https://leafletjs.com/), `browser-image-compression`, `jspdf`, `html2canvas`

---

## 📂 Estrutura do Projeto

```text
caixas-emenda/
├── public/                     # Manifesto PWA, ícones e assets estáticos
├── src/
│   ├── app/
│   │   ├── (desktop)/          # Interface desktop para coordenação e auditoria
│   │   │   ├── admin/          # Configurações globais
│   │   │   └── coordenador/    # Gestão de técnicos, O.S., filtros e relatórios
│   │   ├── (mobile)/           # Interface mobile para técnicos em campo
│   │   │   └── tecnico/        # Abertura de O.S., fotos e consulta diária
│   │   └── page.tsx            # Login e roteamento seguro por perfil
│   ├── components/             # Componentes de interface reutilizáveis
│   ├── hooks/                  # Hooks customizados (ex: useOfflineSync)
│   ├── lib/
│   │   ├── offlineDB.ts        # Modelos de dados locais (IndexedDB)
│   │   └── syncService.ts      # Gerenciador de sincronização offline/online
│   └── utils/supabase/         # Clientes de acesso ao banco (Server e Client)
└── supabase/
    └── schema.sql              # Script SQL com tabelas, RLS e buckets
```

---

## ⚙️ Execução Local

```bash
# 1. Clonar repositório
git clone https://github.com/ViniciosMatos/caixas-emenda.git
cd caixas-emenda

# 2. Instalar dependências
npm install

# 3. Configurar variáveis de ambiente
cp .env.example .env.local

# 4. Iniciar servidor local
npm run dev
```

---

## 🔒 Uso & Propósito

Este projeto foi desenvolvido e está sendo atualizado sob medida para suprir demandas operacionais internas de campo, servindo simultaneamente como laboratório de aprendizado contínuo, experimentação técnica e demonstração de arquitetura para portfólio profissional.
