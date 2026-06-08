-- FVS Digital Advisor - Cloudflare D1 Database Schema
-- Alinhado com a especificação técnica de Immersive UI e Segurança de Acesso Fiscal (CPF Seal)

-- 1. Tabela de Usuários (Alunos e Administradores)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    cpf TEXT UNIQUE NOT NULL,
    cpf_verified INTEGER DEFAULT 0, -- 0 = Pendente, 1 = Selado/Verificado
    full_name TEXT NOT NULL,
    role TEXT CHECK(role IN ('admin', 'user')) DEFAULT 'user',
    status TEXT CHECK(status IN ('pending', 'active', 'suspended', 'locked')) DEFAULT 'pending',
    google_sub TEXT, -- ID único do Google para travar o CPF definitivo
    avatar TEXT,
    cpf_attempts INTEGER DEFAULT 0,
    cpf_locked_until INTEGER, -- epoch ms
    created_at INTEGER NOT NULL,
    last_login_at INTEGER
);

-- 2. Tabela de Produtos (Cursos, Mentorias e Ferramentas)
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    access_url TEXT NOT NULL,
    purchase_url TEXT NOT NULL,
    image_url TEXT NOT NULL,
    description TEXT,
    sort_order INTEGER DEFAULT 10,
    is_visible INTEGER DEFAULT 1, -- 0 = Oculto, 1 = Visível
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 3. Tabela de Vínculo de Licenças (Muitos-para-Muitos)
CREATE TABLE IF NOT EXISTS user_products (
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    granted_at INTEGER NOT NULL,
    granted_by TEXT,
    expires_at INTEGER,
    PRIMARY KEY (user_id, product_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- 4. Tabela de Logs de Auditoria (Immutable Audit Trail)
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    actor_email TEXT,
    action TEXT NOT NULL,
    target TEXT,
    metadata TEXT, -- Objeto JSON stringificado
    created_at INTEGER NOT NULL
);

-- Índices para otimização de buscas frenquentes e alta performance (Cloudflare Edge)
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_cpf ON users(cpf);
CREATE INDEX IF NOT EXISTS idx_user_products_user ON user_products(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);


-- =========================================================================
-- DATAS DE DEMONSTRAÇÃO & SEED INICIAL DE PRODUTOS
-- =========================================================================

-- Inserção dos Produtos Premium da FVS
INSERT OR IGNORE INTO products (id, display_name, description, access_url, purchase_url, image_url, sort_order, is_visible, created_at, updated_at) VALUES 
('prod-ai-marketing-masterclass', 'FVS AI Marketing Masterclass 2.0', 'Domine a convergência de funis de vendas de alta conversão estruturados e alimentados por modelos de Inteligência Artificial generativos.', 'https://fvs.com.br/masterclass-acesso-exclusivo-membros-f8g2k', 'https://fvs.com.br/checkout-masterclass-ai-marketing', 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80', 1, 1, 1717872000000, 1717872000000),
('prod-copilot-strategy', 'Consultoria Estratégica IA Co-Pilot', 'Implementação direta de agentes inteligentes, prompts personalizados e automações corporativas integradas às suas ferramentas cotidianas.', 'https://fvs.com.br/copilot-dashboard-privado-j8s99f', 'https://fvs.com.br/checkout-copilot-strategy', 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=800&q=80', 2, 1, 1717872000000, 1717872000000),
('prod-elite-business-club', 'FVS Business Club (Comunidade Elite)', 'Mastermind estratégico conectando empresários de marketing digital e tecnologia para parcerias, negócios e aceleração de crescimento.', 'https://fvs.com.br/comunidade-business-club-h7f9x2', 'https://fvs.com.br/checkout-elite-business-club', 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=800&q=80', 3, 1, 1717872000000, 1717872000000),
('prod-n8n-automation', 'Curso Prático de Automações com n8n', 'Crie layouts de integração escaláveis sem custos adicionais de plataforma, rodando servidores de forma totalmente local ou serverless.', 'https://fvs.com.br/n8n-automations-area-l4m2n2', 'https://fvs.com.br/checkout-n8n-automation', 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80', 4, 1, 1717872000000, 1717872000000),
('prod-secret-vip-mentorship', 'Mentoria VIP Individual 1-on-1', 'Acompanhamento estratégico premium personalizado com diagnóstico de tráfego, funis e engenharia de IA diretamente com nossos fundadores.', 'https://fvs.com.br/mentoria-vip-sala-privada-m7v8x9', 'https://fvs.com.br/checkout-mentoria-vip', 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=800&q=80', 5, 1, 1717872000000, 1717872000000);

-- Inserção do Usuário Administrador Principal (celoolarnosol@gmail.com)
INSERT OR IGNORE INTO users (id, email, cpf, cpf_verified, full_name, role, status, cpf_attempts, created_at) VALUES 
('user-admin', 'celoolarnosol@gmail.com', '001.111.222-33', 0, 'Marcelo Oliveira (Admin)', 'admin', 'pending', 0, 1717872000000);

-- Inserção do Aluno Premium Diego Alves
INSERT OR IGNORE INTO users (id, email, cpf, cpf_verified, full_name, role, status, cpf_attempts, created_at) VALUES 
('user-diego', 'diegoalves.digitaladvisor@gmail.com', '013.949.543-60', 0, 'Diego Alves (Admin)', 'admin', 'pending', 0, 1717872000000);

-- Inserção de um Usuário Padrão de Demonstração
INSERT OR IGNORE INTO users (id, email, cpf, cpf_verified, full_name, role, status, cpf_attempts, created_at) VALUES 
('user-standard', 'membro@fvs.com.br', '22233344409', 0, 'Tiago Souza', 'user', 'pending', 0, 1717872000000);

-- Vinculação das Chaves de Licença Iniciais (Garante acesso inicial aos produtos)
INSERT OR IGNORE INTO user_products (user_id, product_id, granted_at, granted_by) VALUES
('user-admin', 'prod-ai-marketing-masterclass', 1717872000000, 'system'),
('user-admin', 'prod-copilot-strategy', 1717872000000, 'system'),
('user-admin', 'prod-elite-business-club', 1717872000000, 'system'),
('user-diego', 'prod-ai-marketing-masterclass', 1717872000000, 'system'),
('user-diego', 'prod-copilot-strategy', 1717872000000, 'system'),
('user-diego', 'prod-n8n-automation', 1717872000000, 'system'),
('user-standard', 'prod-ai-marketing-masterclass', 1717872000000, 'system'),
('user-standard', 'prod-n8n-automation', 1717872000000, 'system');

-- Log de Auditoria Inicial do Sistema
INSERT OR IGNORE INTO audit_logs (id, actor_id, actor_email, action, target, metadata, created_at) VALUES
('log-seed-prod', NULL, 'system', 'system.seed', 'D1 Database', '{"message":"Banco de dados D1 provisionado com as tabelas de segurança e produtos."}', 1717872000000);
