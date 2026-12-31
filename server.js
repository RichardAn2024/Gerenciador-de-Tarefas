// server.js - Versão com MySQL (persistente) + edição de usuários pelo admin
//             + autenticação JWT real + temas natalino e ano novo globais
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');
const bcrypt = require('bcryptjs');
const { autenticar, adminApenas, gerarToken, verificarToken } = require('./auth-backend');
const app = express();
const PORT = process.env.PORT || 8080;

console.log('🚀 Iniciando servidor VolControl...');

// ============================================================
//  MIDDLEWARE
// ============================================================

app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

const codigosRecuperacao = {};

// ============================================================
//  FUNÇÕES AUXILIARES DO BANCO
// ============================================================

async function testDbConnection() {
    try {
        await db.query('SELECT 1+1 as test');
        console.log('✅ Conexão com o banco OK!');
        return true;
    } catch (error) {
        console.error('❌ Erro na conexão com o banco:', error.message);
        return false;
    }
}

async function getUsuarioByEmail(email) {
    const [rows] = await db.query('SELECT * FROM usuarios WHERE email = ?', [email]);
    return rows && rows.length > 0 ? rows[0] : null;
}

async function getUsuarioById(id) {
    const [rows] = await db.query('SELECT * FROM usuarios WHERE id = ?', [id]);
    return rows && rows.length > 0 ? rows[0] : null;
}

async function getAllUsuarios() {
    const [rows] = await db.query(`
        SELECT id, nome, email, is_admin, status, criado_em,
               (SELECT COUNT(*) FROM tarefas WHERE usuario_id = usuarios.id) as total_tarefas
        FROM usuarios
        ORDER BY criado_em DESC
    `);
    return rows || [];
}

async function createUsuario(nome, email, senha) {
    const salt = bcrypt.genSaltSync(10);
    const senhaHash = bcrypt.hashSync(senha, salt);
    const [result] = await db.query(
        'INSERT INTO usuarios (nome, email, senha, is_admin, status) VALUES (?, ?, ?, ?, ?)',
        [nome, email, senhaHash, 0, 'pendente']
    );
    return result.insertId;
}

async function updateUsuarioStatus(id, status) {
    await db.query('UPDATE usuarios SET status = ? WHERE id = ?', [status, id]);
}

async function deleteUsuario(id) {
    await db.query('DELETE FROM usuarios WHERE id = ?', [id]);
}

async function updateUsuario(id, nome, email, senha) {
    const [existe] = await db.query(
        'SELECT id FROM usuarios WHERE email = ? AND id != ?',
        [email, id]
    );
    if (existe.length > 0) {
        throw new Error('Este email já está em uso por outro usuário');
    }

    if (senha && senha.trim() !== '') {
        const senhaHash = bcrypt.hashSync(senha, bcrypt.genSaltSync(10));
        await db.query(
            'UPDATE usuarios SET nome = ?, email = ?, senha = ? WHERE id = ?',
            [nome, email, senhaHash, id]
        );
    } else {
        await db.query(
            'UPDATE usuarios SET nome = ?, email = ? WHERE id = ?',
            [nome, email, id]
        );
    }
}

// ============================================================
//  GET TAREFAS
// ============================================================

async function getTarefas() {
    try {
        const [rows] = await db.query(`
            SELECT t.*, t.aprovado, t.observacao, t.vendedor, t.caminho_arquivos, t.standby,
                   u.nome as criador_nome,
                   GROUP_CONCAT(DISTINCT r.usuario_id) as responsaveis_ids,
                   GROUP_CONCAT(DISTINCT u2.nome) as responsaveis_nomes
            FROM tarefas t
            LEFT JOIN usuarios u ON t.usuario_id = u.id
            LEFT JOIN tarefa_responsaveis r ON t.id = r.tarefa_id
            LEFT JOIN usuarios u2 ON r.usuario_id = u2.id
            WHERE t.tag != 'assistencia' OR t.tag IS NULL
            GROUP BY t.id
            ORDER BY t.data_criacao DESC
        `);

        for (const tarefa of rows || []) {
            const [subtasks] = await db.query('SELECT * FROM subtarefas WHERE tarefa_id = ?', [tarefa.id]);
            tarefa.subtarefas = subtasks || [];
            tarefa.responsaveis_ids = tarefa.responsaveis_ids ? tarefa.responsaveis_ids.split(',').map(Number) : [];
            tarefa.responsaveis_nomes = tarefa.responsaveis_nomes ? tarefa.responsaveis_nomes.split(',') : [];

            if (tarefa.prazo) {
                const data = new Date(tarefa.prazo);
                if (!isNaN(data.getTime())) {
                    tarefa.prazo = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
                }
            }

            if (tarefa.data_finalizacao) {
                const dataFin = new Date(tarefa.data_finalizacao);
                if (!isNaN(dataFin.getTime())) {
                    tarefa.data_finalizacao = `${dataFin.getFullYear()}-${String(dataFin.getMonth() + 1).padStart(2, '0')}-${String(dataFin.getDate()).padStart(2, '0')}`;
                } else {
                    tarefa.data_finalizacao = String(tarefa.data_finalizacao).split('T')[0];
                }
            } else {
                tarefa.data_finalizacao = null;
            }
        }
        return rows || [];
    } catch (error) {
        console.error('❌ Erro em getTarefas:', error.message);
        return [];
    }
}

async function getTarefasAssistencia() {
    try {
        const [rows] = await db.query(`
            SELECT t.*, t.aprovado, t.observacao, t.vendedor, t.caminho_arquivos, t.standby,
                   u.nome as criador_nome,
                   GROUP_CONCAT(DISTINCT r.usuario_id) as responsaveis_ids,
                   GROUP_CONCAT(DISTINCT u2.nome) as responsaveis_nomes
            FROM tarefas t
            LEFT JOIN usuarios u ON t.usuario_id = u.id
            LEFT JOIN tarefa_responsaveis r ON t.id = r.tarefa_id
            LEFT JOIN usuarios u2 ON r.usuario_id = u2.id
            WHERE t.tag = 'assistencia'
            GROUP BY t.id
            ORDER BY t.data_criacao DESC
        `);

        for (const tarefa of rows || []) {
            const [subtasks] = await db.query('SELECT * FROM subtarefas WHERE tarefa_id = ?', [tarefa.id]);
            tarefa.subtarefas = subtasks || [];
            tarefa.responsaveis_ids = tarefa.responsaveis_ids ? tarefa.responsaveis_ids.split(',').map(Number) : [];
            tarefa.responsaveis_nomes = tarefa.responsaveis_nomes ? tarefa.responsaveis_nomes.split(',') : [];

            if (tarefa.prazo) {
                const data = new Date(tarefa.prazo);
                if (!isNaN(data.getTime())) {
                    tarefa.prazo = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
                }
            }

            if (tarefa.data_finalizacao) {
                const dataFin = new Date(tarefa.data_finalizacao);
                if (!isNaN(dataFin.getTime())) {
                    tarefa.data_finalizacao = `${dataFin.getFullYear()}-${String(dataFin.getMonth() + 1).padStart(2, '0')}-${String(dataFin.getDate()).padStart(2, '0')}`;
                } else {
                    tarefa.data_finalizacao = String(tarefa.data_finalizacao).split('T')[0];
                }
            } else {
                tarefa.data_finalizacao = null;
            }
        }
        return rows || [];
    } catch (error) {
        console.error('❌ Erro em getTarefasAssistencia:', error.message);
        return [];
    }
}

// ============================================================
//  CREATE / UPDATE / STATUS
// ============================================================

async function createTarefa(usuario_id, titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos) {
    let prazoFormatado = prazo ? (prazo.includes('T') ? prazo.split('T')[0] : prazo) : null;
    const [result] = await db.query(
        'INSERT INTO tarefas (usuario_id, titulo, tag, prazo, aprovado, observacao, vendedor, caminho_arquivos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [usuario_id, titulo, tag || '', prazoFormatado, 0, observacao || null, vendedor || null, caminho_arquivos || null]
    );
    const tarefaId = result.insertId;

    for (const sub of (subtarefas || [])) {
        await db.query('INSERT INTO subtarefas (tarefa_id, texto, concluida) VALUES (?, ?, ?)', [tarefaId, sub.texto, sub.concluida || 0]);
    }
    for (const respId of (responsaveis || [])) {
        await db.query('INSERT INTO tarefa_responsaveis (tarefa_id, usuario_id) VALUES (?, ?)', [tarefaId, respId]);
    }
    return tarefaId;
}

async function updateTarefa(id, titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos) {
    let prazoFormatado = prazo ? (prazo.includes('T') ? prazo.split('T')[0] : prazo) : null;
    await db.query(
        'UPDATE tarefas SET titulo = ?, tag = ?, prazo = ?, observacao = ?, vendedor = ?, caminho_arquivos = ? WHERE id = ?',
        [titulo, tag || '', prazoFormatado, observacao || null, vendedor || null, caminho_arquivos || null, id]
    );
    await db.query('DELETE FROM subtarefas WHERE tarefa_id = ?', [id]);
    for (const sub of (subtarefas || [])) {
        await db.query('INSERT INTO subtarefas (tarefa_id, texto, concluida) VALUES (?, ?, ?)', [id, sub.texto, sub.concluida || 0]);
    }
    await db.query('DELETE FROM tarefa_responsaveis WHERE tarefa_id = ?', [id]);
    for (const respId of (responsaveis || [])) {
        await db.query('INSERT INTO tarefa_responsaveis (tarefa_id, usuario_id) VALUES (?, ?)', [id, respId]);
    }
}

async function updateTarefaStatus(id, status) {
    try {
        if (status === 'done') {
            const agora = new Date();
            const dataBrasil = new Date(agora.getTime() - (3 * 60 * 60 * 1000));
            const dataFormatada = `${dataBrasil.getFullYear()}-${String(dataBrasil.getMonth() + 1).padStart(2, '0')}-${String(dataBrasil.getDate()).padStart(2, '0')}`;

            await db.query('UPDATE tarefas SET status = ?, data_finalizacao = ? WHERE id = ?', [status, dataFormatada, id]);
        } else {
            await db.query('UPDATE tarefas SET status = ?, data_finalizacao = NULL WHERE id = ?', [status, id]);
        }
    } catch (error) {
        console.error('❌ Erro em updateTarefaStatus:', error.message);
        throw error;
    }
}

async function deleteTarefa(id) { await db.query('DELETE FROM tarefas WHERE id = ?', [id]); }
async function toggleSubtarefa(id, concluida) { await db.query('UPDATE subtarefas SET concluida = ? WHERE id = ?', [concluida, id]); }

function getUsuarioIdFromToken(authHeader) {
    if (!authHeader) return null;
    try {
        const token = authHeader.split(' ')[1];
        const decoded = verificarToken(token);
        return decoded ? decoded.id : null;
    } catch {
        return null;
    }
}

// ============================================================
//  ROTAS DE AUTENTICAÇÃO E ADMIN
// ============================================================

app.post('/api/login', async (req, res) => {
    try {
        const { email, senha } = req.body;
        const usuario = await getUsuarioByEmail(email);
        if (!usuario) return res.status(401).json({ erro: 'Email ou senha incorretos' });
        if (usuario.status === 'pendente') return res.status(401).json({ erro: 'Aguardando aprovação do administrador.' });
        if (usuario.status === 'rejeitado') return res.status(401).json({ erro: 'Seu cadastro foi rejeitado.' });
        if (!bcrypt.compareSync(senha, usuario.senha)) return res.status(401).json({ erro: 'Email ou senha incorretos' });

        const token = gerarToken(usuario.id, usuario.email, usuario.is_admin === 1 ? 1 : 0);

        res.json({
            mensagem: 'Login bem-sucedido!',
            token: token,
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, isAdmin: usuario.is_admin === 1, status: usuario.status }
        });
    } catch (error) { res.status(500).json({ erro: 'Erro interno' }); }
});

app.post('/api/cadastro', async (req, res) => {
    try {
        const { nome, email, senha } = req.body;
        if (await getUsuarioByEmail(email)) return res.status(400).json({ erro: 'Email já cadastrado' });
        await createUsuario(nome, email, senha);
        res.json({ mensagem: 'Cadastro realizado! Aguarde aprovação.', pendente: true });
    } catch (error) { res.status(500).json({ erro: 'Erro interno' }); }
});

app.get('/api/usuarios', autenticar, async (req, res) => { res.json(await getAllUsuarios()); });
app.get('/api/admin/usuarios', autenticar, adminApenas, async (req, res) => { res.json(await getAllUsuarios()); });
app.patch('/api/admin/usuarios/:id/aprovar', autenticar, adminApenas, async (req, res) => { await updateUsuarioStatus(parseInt(req.params.id), 'aprovado'); res.json({ mensagem: 'Aprovado!' }); });
app.patch('/api/admin/usuarios/:id/rejeitar', autenticar, adminApenas, async (req, res) => { await updateUsuarioStatus(parseInt(req.params.id), 'rejeitado'); res.json({ mensagem: 'Rejeitado!' }); });
app.delete('/api/admin/usuarios/:id', autenticar, adminApenas, async (req, res) => { await deleteUsuario(parseInt(req.params.id)); res.json({ mensagem: 'Deletado!' }); });

app.put('/api/admin/usuarios/:id', autenticar, adminApenas, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { nome, email, senha } = req.body;

        if (isNaN(id) || id <= 0) return res.status(400).json({ erro: 'ID inválido' });
        if (!nome || !nome.trim() || !email || !email.trim()) return res.status(400).json({ erro: 'Nome e email são obrigatórios' });
        if (senha && senha.length < 6) return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres' });
        if (id === 1) return res.status(403).json({ erro: 'Não é possível editar o administrador principal' });

        const usuario = await getUsuarioById(id);
        if (!usuario) return res.status(404).json({ erro: 'Usuário não encontrado' });

        await updateUsuario(id, nome.trim(), email.trim(), senha);
        res.json({ mensagem: 'Usuário atualizado com sucesso!' });
    } catch (error) {
        console.error('Erro ao atualizar usuário:', error.message);
        res.status(400).json({ erro: error.message || 'Erro ao atualizar usuário' });
    }
});

// ============================================================
//  ROTAS DE TAREFAS
// ============================================================

app.get('/api/tarefas', autenticar, async (req, res) => { res.json(await getTarefas()); });
app.get('/api/tarefas/assistencia', autenticar, async (req, res) => { res.json(await getTarefasAssistencia()); });

app.post('/api/tarefas', autenticar, async (req, res) => {
    const { titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos } = req.body;
    const usuarioId = req.usuarioId;
    const id = await createTarefa(usuarioId, titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos);
    res.json({ id, mensagem: 'Tarefa criada!' });
});

app.post('/api/tarefas/assistencia', autenticar, async (req, res) => {
    const { titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos } = req.body;
    const usuarioId = req.usuarioId;
    const id = await createTarefa(usuarioId, titulo, 'assistencia', subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos);
    res.json({ id, mensagem: 'Tarefa criada!' });
});

app.put('/api/tarefas/:id', autenticar, async (req, res) => {
    const { titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos } = req.body;
    await updateTarefa(parseInt(req.params.id), titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos);
    res.json({ mensagem: 'Tarefa atualizada!' });
});

app.patch('/api/tarefas/:id/status', autenticar, async (req, res) => {
    await updateTarefaStatus(parseInt(req.params.id), req.body.status);
    res.json({ mensagem: 'Status atualizado!' });
});

app.patch('/api/tarefas/:id/aprovar', autenticar, async (req, res) => {
    await db.query('UPDATE tarefas SET aprovado = 1 WHERE id = ?', [parseInt(req.params.id)]);
    res.json({ mensagem: 'Aprovada!' });
});

app.patch('/api/tarefas/:id/desaprovar', autenticar, async (req, res) => {
    await db.query('UPDATE tarefas SET aprovado = 0 WHERE id = ?', [parseInt(req.params.id)]);
    res.json({ mensagem: 'Aprovação removida!' });
});

app.patch('/api/tarefas/:id/standby', autenticar, async (req, res) => {
    try {
        const { standby } = req.body;
        await db.query('UPDATE tarefas SET standby = ? WHERE id = ?', [standby, parseInt(req.params.id)]);
        res.json({ mensagem: 'Standby atualizado!' });
    } catch (error) {
        console.error('Erro ao atualizar standby:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

app.patch('/api/subtarefas/:id', autenticar, async (req, res) => {
    await toggleSubtarefa(parseInt(req.params.id), req.body.concluida);
    res.json({ mensagem: 'Subtarefa atualizada!' });
});

app.delete('/api/tarefas/:id', autenticar, async (req, res) => {
    await deleteTarefa(parseInt(req.params.id));
    res.json({ mensagem: 'Tarefa deletada!' });
});

// ============================================================
//  ROTA DE NOTIFICAÇÕES
// ============================================================

app.get('/api/notificacoes', autenticar, async (req, res) => {
    try {
        const dias = parseInt(req.query.dias) || 30;

        const [ultimasTarefas] = await db.query(`
            SELECT t.id, t.titulo, t.data_criacao, u.nome as criador_nome 
            FROM tarefas t 
            LEFT JOIN usuarios u ON t.usuario_id = u.id 
            WHERE t.data_criacao >= DATE_SUB(NOW(), INTERVAL ? DAY)
            ORDER BY t.id DESC LIMIT 5
        `, [dias]);

        const notificacoes = [];

        ultimasTarefas.forEach(t => {
            notificacoes.push({
                id: `task-${t.id}`,
                tipo: 'nova_tarefa',
                titulo: 'Nova Tarefa Adicionada',
                mensagem: `A tarefa "${t.titulo}" foi criada por ${t.criador_nome || 'um usuário'}.`,
                data: t.data_criacao,
                icon: '📋'
            });
        });

        notificacoes.push({
            id: 'update-2',
            tipo: 'update',
            titulo: 'Atualização do Sistema 🚀',
            mensagem: 'Sistema de notificações semanais e trava de rolagem implementados com sucesso!',
            data: new Date().toISOString(),
            icon: '✨'
        });

        notificacoes.sort((a, b) => new Date(b.data) - new Date(a.data));

        res.json(notificacoes);
    } catch (error) {
        console.error('❌ Erro ao buscar notificações:', error);
        res.status(500).json({ erro: 'Erro ao carregar notificações' });
    }
});

// ============================================================
//  RECUPERAÇÃO DE SENHA
// ============================================================

app.post('/api/recuperar', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) return res.status(400).json({ erro: 'Email é obrigatório' });

        const usuario = await getUsuarioByEmail(email);
        if (!usuario) {
            return res.json({ mensagem: 'Se este email estiver cadastrado, você receberá um código.' });
        }

        const codigo = Math.floor(100000 + Math.random() * 900000).toString();
        codigosRecuperacao[email] = {
            codigo,
            expiraEm: Date.now() + 15 * 60 * 1000
        };

        res.json({
            mensagem: 'Código gerado! Copie e use na próxima tela.',
            codigo: codigo
        });
    } catch (error) {
        console.error('❌ Erro em /api/recuperar:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

app.post('/api/resetar-senha', async (req, res) => {
    try {
        const { email, codigo, novaSenha } = req.body;

        if (!email || !codigo || !novaSenha) {
            return res.status(400).json({ erro: 'Email, código e nova senha são obrigatórios' });
        }
        if (novaSenha.length < 6) {
            return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres' });
        }

        const reg = codigosRecuperacao[email];
        if (!reg || reg.codigo !== codigo || Date.now() > reg.expiraEm) {
            return res.status(400).json({ erro: 'Código inválido ou expirado' });
        }

        const senhaHash = bcrypt.hashSync(novaSenha, bcrypt.genSaltSync(10));
        await db.query('UPDATE usuarios SET senha = ? WHERE email = ?', [senhaHash, email]);

        delete codigosRecuperacao[email];

        res.json({ mensagem: 'Senha redefinida com sucesso!' });
    } catch (error) {
        console.error('❌ Erro em /api/resetar-senha:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

// ============================================================
//  CONFIGURAÇÕES GLOBAIS (temas natalino e ano novo)
// ============================================================

// GET — tema natalino (qualquer usuário autenticado)
app.get('/api/config/tema-natal', autenticar, async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT valor FROM configuracoes WHERE chave = 'tema_natal'"
        );
        const ativo = rows.length > 0 && rows[0].valor === 'true';
        res.json({ ativo });
    } catch (error) {
        console.error('❌ Erro ao ler tema natal:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

// PATCH — tema natalino (apenas admin, com exclusividade)
app.patch('/api/config/tema-natal', autenticar, adminApenas, async (req, res) => {
    try {
        const { ativo } = req.body;
        const valor = ativo ? 'true' : 'false';

        await db.query(
            `INSERT INTO configuracoes (chave, valor) VALUES ('tema_natal', ?)
             ON DUPLICATE KEY UPDATE valor = ?`,
            [valor, valor]
        );

        // Exclusividade: se ativou natal, desativa ano novo
        if (ativo) {
            await db.query(
                `INSERT INTO configuracoes (chave, valor) VALUES ('tema_ano_novo', 'false')
                 ON DUPLICATE KEY UPDATE valor = 'false'`
            );
        }

        res.json({ ativo: !!ativo, mensagem: 'Tema natalino atualizado!' });
    } catch (error) {
        console.error('❌ Erro ao salvar tema natal:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

// GET — tema de Ano Novo (qualquer usuário autenticado)
app.get('/api/config/tema-ano-novo', autenticar, async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT valor FROM configuracoes WHERE chave = 'tema_ano_novo'"
        );
        const ativo = rows.length > 0 && rows[0].valor === 'true';
        res.json({ ativo });
    } catch (error) {
        console.error('❌ Erro ao ler tema ano novo:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

// PATCH — tema de Ano Novo (apenas admin, com exclusividade)
app.patch('/api/config/tema-ano-novo', autenticar, adminApenas, async (req, res) => {
    try {
        const { ativo } = req.body;
        const valor = ativo ? 'true' : 'false';

        await db.query(
            `INSERT INTO configuracoes (chave, valor) VALUES ('tema_ano_novo', ?)
             ON DUPLICATE KEY UPDATE valor = ?`,
            [valor, valor]
        );

        // Exclusividade: se ativou ano novo, desativa natal
        if (ativo) {
            await db.query(
                `INSERT INTO configuracoes (chave, valor) VALUES ('tema_natal', 'false')
                 ON DUPLICATE KEY UPDATE valor = 'false'`
            );
        }

        res.json({ ativo: !!ativo, mensagem: 'Tema de Ano Novo atualizado!' });
    } catch (error) {
        console.error('❌ Erro ao salvar tema ano novo:', error);
        res.status(500).json({ erro: 'Erro interno' });
    }
});

// ============================================================
//  ESTATÍSTICAS
// ============================================================

app.get('/api/admin/estatisticas', autenticar, adminApenas, async (req, res) => {
    const [u] = await db.query('SELECT COUNT(*) as total FROM usuarios');
    const [t] = await db.query('SELECT COUNT(*) as total FROM tarefas');
    const [s] = await db.query('SELECT COUNT(*) as total FROM subtarefas');
    const [p] = await db.query('SELECT COUNT(*) as total FROM usuarios WHERE status = "pendente"');
    res.json({ total_usuarios: u[0].total, total_tarefas: t[0].total, total_subtarefas: s[0].total, usuarios_pendentes: p[0].total });
});

// ============================================================
//  ROTAS DAS PÁGINAS E INICIALIZAÇÃO
// ============================================================

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/login.html', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/cadastro.html', (req, res) => res.sendFile(path.join(__dirname, 'cadastro.html')));
app.get('/admin.html', (req, res) => res.sendFile(path.join(__dirname, 'admin.html')));
app.get('/assistencia.html', (req, res) => res.sendFile(path.join(__dirname, 'assistencia.html')));
app.get('/recuperar.html', (req, res) => res.sendFile(path.join(__dirname, 'recuperar.html')));
app.get('/resetar.html', (req, res) => res.sendFile(path.join(__dirname, 'resetar.html')));

app.get('/api/health', async (req, res) => {
    try { await db.query('SELECT 1+1'); res.json({ status: 'ok', db: 'conectado' }); }
    catch (error) { res.status(500).json({ status: 'erro', erro: error.message }); }
});

app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

(async function init() {
    if (!await testDbConnection()) process.exit(1);
})();

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 VolControl Server rodando na porta ${PORT}`);
    console.log(`🗄️ Usando MySQL como banco de dados!`);
});