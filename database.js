// database.js - Configuração MySQL com nova tabela tarefa_responsaveis, coluna observacao
//               + tabela configuracoes (temas natalino e ano novo globais)
const mysql = require('mysql2');
require('dotenv').config();

console.log('📁 Configuração do Banco:');

// Configuração para Railway MySQL
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'railway',
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
};

console.log(`   Host: ${dbConfig.host}`);
console.log(`   Database: ${dbConfig.database}`);
console.log(`   User: ${dbConfig.user}`);
console.log(`   SSL: ${dbConfig.ssl ? 'Ativado' : 'Desativado'}`);

const pool = mysql.createPool(dbConfig);
const db = pool.promise();

// ============================================================
//  INICIALIZAR TABELAS
// ============================================================

async function inicializarBanco() {
    try {
        console.log('🔄 Inicializando banco de dados...');

        // Testar conexão
        const [testResult] = await db.query('SELECT 1+1 as result');
        console.log('✅ Conexão com banco estabelecida!');

        // 1. Tabela de usuários
        await db.query(`
            CREATE TABLE IF NOT EXISTS usuarios (
                id INT PRIMARY KEY AUTO_INCREMENT,
                nome VARCHAR(100) NOT NULL,
                email VARCHAR(100) UNIQUE NOT NULL,
                senha VARCHAR(255) NOT NULL,
                is_admin TINYINT DEFAULT 0,
                status VARCHAR(20) DEFAULT 'aprovado',
                criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Tabela usuarios criada/verificada');

        // 2. Tabela de tarefas - COM OBSERVACAO, VENDEDOR, CAMINHO E STANDBY
        await db.query(`
            CREATE TABLE IF NOT EXISTS tarefas (
                id INT PRIMARY KEY AUTO_INCREMENT,
                usuario_id INT NOT NULL,
                titulo VARCHAR(255) NOT NULL,
                status ENUM('todo', 'doing', 'approval', 'done') DEFAULT 'todo',
                tag VARCHAR(50),
                vendedor VARCHAR(100) NULL,
                prazo DATE NULL,
                aprovado TINYINT DEFAULT 0,
                standby TINYINT DEFAULT 0,
                data_finalizacao DATE NULL,
                observacao TEXT NULL,
                caminho_arquivos TEXT NULL,
                data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
            )
        `);
        console.log('✅ Tabela tarefas criada/verificada');

        // 2.1. Garantir coluna vendedor em bancos já existentes
        try {
            const [cols] = await db.query(`
                SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'tarefas'
                  AND COLUMN_NAME = 'vendedor'
            `);
            if (cols.length === 0) {
                await db.query(`ALTER TABLE tarefas ADD COLUMN vendedor VARCHAR(100) NULL AFTER tag`);
                console.log('✅ Coluna vendedor adicionada em tarefas');
            } else {
                console.log('✅ Coluna vendedor já existe');
            }
        } catch (e) {
            console.error('⚠️ Erro ao verificar/criar coluna vendedor:', e.message);
        }

        // 2.2. Garantir coluna caminho_arquivos em bancos já existentes
        try {
            const [cols2] = await db.query(`
                SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'tarefas'
                  AND COLUMN_NAME = 'caminho_arquivos'
            `);
            if (cols2.length === 0) {
                await db.query(`ALTER TABLE tarefas ADD COLUMN caminho_arquivos TEXT NULL AFTER observacao`);
                console.log('✅ Coluna caminho_arquivos adicionada em tarefas');
            } else {
                console.log('✅ Coluna caminho_arquivos já existe');
            }
        } catch (e) {
            console.error('⚠️ Erro ao verificar/criar coluna caminho_arquivos:', e.message);
        }

        // 2.3. Garantir coluna standby em bancos já existentes
        try {
            const [cols3] = await db.query(`
                SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'tarefas'
                  AND COLUMN_NAME = 'standby'
            `);
            if (cols3.length === 0) {
                await db.query(`ALTER TABLE tarefas ADD COLUMN standby TINYINT DEFAULT 0 AFTER aprovado`);
                console.log('✅ Coluna standby adicionada em tarefas');
            } else {
                console.log('✅ Coluna standby já existe');
            }
        } catch (e) {
            console.error('⚠️ Erro ao verificar/criar coluna standby:', e.message);
        }

        // 3. Tabela de subtarefas
        await db.query(`
            CREATE TABLE IF NOT EXISTS subtarefas (
                id INT PRIMARY KEY AUTO_INCREMENT,
                tarefa_id INT NOT NULL,
                texto TEXT NOT NULL,
                concluida TINYINT DEFAULT 0,
                FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE
            )
        `);
        console.log('✅ Tabela subtarefas criada/verificada');

        // 4. Tabela de responsáveis
        await db.query(`
            CREATE TABLE IF NOT EXISTS tarefa_responsaveis (
                id INT PRIMARY KEY AUTO_INCREMENT,
                tarefa_id INT NOT NULL,
                usuario_id INT NOT NULL,
                FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
                UNIQUE KEY unique_responsavel (tarefa_id, usuario_id)
            )
        `);
        console.log('✅ Tabela tarefa_responsaveis criada/verificada');

        // 5. Tabela de configurações globais (temas natalino e ano novo)
        await db.query(`
            CREATE TABLE IF NOT EXISTS configuracoes (
                chave VARCHAR(50) PRIMARY KEY,
                valor VARCHAR(255) NOT NULL,
                atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Tabela configuracoes criada/verificada');

        // 5.1. Valor inicial do tema natalino (se não existir)
        await db.query(`
            INSERT IGNORE INTO configuracoes (chave, valor) VALUES ('tema_natal', 'false')
        `);
        console.log('✅ Configuração tema_natal inicializada');

        // 5.2. Valor inicial do tema de Ano Novo (se não existir)
        await db.query(`
            INSERT IGNORE INTO configuracoes (chave, valor) VALUES ('tema_ano_novo', 'false')
        `);
        console.log('✅ Configuração tema_ano_novo inicializada');

        // 6. Verificar/Criar admin padrão
        const [rows] = await db.query('SELECT * FROM usuarios WHERE is_admin = 1 LIMIT 1');

        if (rows.length === 0) {
            const bcrypt = require('bcryptjs');
            const salt = bcrypt.genSaltSync(10);
            const senhaHash = bcrypt.hashSync('admin123', salt);

            await db.query(
                'INSERT INTO usuarios (nome, email, senha, is_admin, status) VALUES (?, ?, ?, ?, ?)',
                ['Administrador', 'admin@admin.com', senhaHash, 1, 'aprovado']
            );
            console.log('✅ Usuário admin criado!');
            console.log('   Email: admin@admin.com');
            console.log('   Senha: admin123');
        } else {
            console.log('✅ Admin já existe:', rows[0].email);
        }

        console.log('✅ Banco de dados inicializado com sucesso!');
        return true;
    } catch (error) {
        console.error('❌ Erro ao inicializar banco:', error.message);
        console.error('❌ Detalhes:', error);
        return false;
    }
}

// Inicializar
inicializarBanco().catch(err => {
    console.error('❌ Falha ao inicializar banco:', err.message);
});

module.exports = db;