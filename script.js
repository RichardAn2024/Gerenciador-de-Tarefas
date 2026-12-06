/* ============================================================
   script.js - Lógica completa do Dashboard 
   (COM GANTT, FILTROS, NOTIFICAÇÕES, VENDEDOR, CAMINHO E STANDBY)
   ============================================================ */

// --- Estado ---
let tarefas = [];
let currentFilter = 'all';
let currentResponsavelFilter = 'all';
let currentSearchTerm = '';
let currentSort = 'nenhum';
let editingTaskId = null;
let usuariosDisponiveis = [];
let usuarioLogado = null;

// --- Paginação ---
let currentPage = 1;
const tasksPerColumn = 10;
let totalPages = 1;

// --- Gantt ---
let ganttChartInstance = null;

// --- Referências DOM ---
const openCreateBtn = document.getElementById('openCreateBtn');
const clearAllBtn = document.getElementById('clearAllBtn');
const logoutBtn = document.getElementById('logoutBtn');
const userName = document.getElementById('userName');
const adminLink = document.getElementById('adminLink');

const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const sortBy = document.getElementById('sortBy');
const filterStatus = document.getElementById('filterStatus');

// --- Modal de Criação ---
const createModal = document.getElementById('createModal');
const createTitle = document.getElementById('createTitle');
const createTag = document.getElementById('createTag');
const createVendedor = document.getElementById('createVendedor');
const createResponsaveis = document.getElementById('createResponsaveis');
const createPrazo = document.getElementById('createPrazo');
const createObservacao = document.getElementById('createObservacao');
const createCaminhoArquivos = document.getElementById('createCaminhoArquivos');
const subtaskList = document.getElementById('subtaskList');
const addSubtaskBtn = document.getElementById('addSubtaskBtn');
const saveCreateBtn = document.getElementById('saveCreateBtn');
const cancelCreateBtn = document.getElementById('cancelCreateBtn');
const closeCreateModalBtn = document.getElementById('closeCreateModalBtn');

// --- Modal de Edição ---
const editModal = document.getElementById('editModal');
const editTitle = document.getElementById('editTitle');
const editTag = document.getElementById('editTag');
const editVendedor = document.getElementById('editVendedor');
const editResponsaveis = document.getElementById('editResponsaveis');
const editPrazo = document.getElementById('editPrazo');
const editObservacao = document.getElementById('editObservacao');
const editCaminhoArquivos = document.getElementById('editCaminhoArquivos');
const editSubtaskList = document.getElementById('editSubtaskList');
const addEditSubtaskBtn = document.getElementById('addEditSubtaskBtn');
const saveEditBtn = document.getElementById('saveEditBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const closeModalBtn = document.getElementById('closeModalBtn');

const filterResponsavel = document.getElementById('filterResponsavel');

// --- Modal de Confirmação ---
const confirmModal = document.getElementById('confirmModal');
const confirmTitle = document.getElementById('confirmTitle');
const confirmMessage = document.getElementById('confirmMessage');
const confirmActionBtn = document.getElementById('confirmActionBtn');
const cancelConfirmBtn = document.getElementById('cancelConfirmBtn');
const closeConfirmBtn = document.getElementById('closeConfirmBtn');

// --- Notificações ---
const notificationBtn = document.getElementById('notificationBtn');
const notificationBadge = document.getElementById('notificationBadge');
const notificationModal = document.getElementById('notificationModal');
const closeNotificationModalBtn = document.getElementById('closeNotificationModalBtn');
const notificationList = document.getElementById('notificationList');
const markAsReadBtn = document.getElementById('markAsReadBtn');

let notificacoesGlobais = [];

// --- Status ---
const statusMap = {
    todo: { listId: 'list-todo', countId: 'count-todo', label: 'A Fazer' },
    doing: { listId: 'list-doing', countId: 'count-doing', label: 'Em Andamento' },
    approval: { listId: 'list-approval', countId: 'count-approval', label: 'Aguardando Aprovação' },
    done: { listId: 'list-done', countId: 'count-done', label: 'Concluído' },
};

// ============================================================
//  INICIALIZAÇÃO
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    const token = verificarAutenticacao();
    if (!token) return;

    usuarioLogado = getUsuario();
    if (usuarioLogado) {
        userName.textContent = `👤 ${usuarioLogado.nome}`;
        if (usuarioLogado.isAdmin) adminLink.style.display = 'inline-flex';
    }

    await carregarUsuarios();
    await carregarTarefasDoServidor();
    configurarEventos();

    setTimeout(() => {
        if (usuarioLogado) verificarNotificacoes();
    }, 1000);
});

// ============================================================
//  CARREGAR USUÁRIOS
// ============================================================

async function carregarUsuarios() {
    try {
        usuariosDisponiveis = await listarUsuarios();
        popularSelectResponsaveis(createResponsaveis);
        popularSelectResponsaveis(editResponsaveis);
        popularFilterResponsavel();
    } catch (error) {
        console.error('Erro ao carregar usuários:', error);
    }
}

function popularSelectResponsaveis(select) {
    if (!select) return;
    while (select.options.length > 1) select.remove(1);

    if (usuarioLogado) {
        const optionEu = document.createElement('option');
        optionEu.value = usuarioLogado.id;
        optionEu.textContent = `👤 Eu (${usuarioLogado.nome})`;
        optionEu.style.fontWeight = 'bold';
        optionEu.style.color = '#F57C00';
        select.appendChild(optionEu);
    }

    usuariosDisponiveis.forEach(usuario => {
        if (usuarioLogado && usuario.id === usuarioLogado.id) return;
        const option = document.createElement('option');
        option.value = usuario.id;
        option.textContent = `${usuario.nome} (${usuario.email})`;
        select.appendChild(option);
    });
}

function popularFilterResponsavel() {
    if (!filterResponsavel) return;
    while (filterResponsavel.options.length > 1) filterResponsavel.remove(1);

    if (usuarioLogado) {
        const optionEu = document.createElement('option');
        optionEu.value = usuarioLogado.id;
        optionEu.textContent = `👤 Eu (${usuarioLogado.nome})`;
        optionEu.style.fontWeight = 'bold';
        optionEu.style.color = '#F57C00';
        filterResponsavel.appendChild(optionEu);
    }

    usuariosDisponiveis.forEach(usuario => {
        if (usuarioLogado && usuario.id === usuarioLogado.id) return;
        const option = document.createElement('option');
        option.value = usuario.id;
        option.textContent = `${usuario.nome}`;
        filterResponsavel.appendChild(option);
    });
}

// ============================================================
//  CARREGAR TAREFAS
// ============================================================

async function carregarTarefasDoServidor() {
    try {
        tarefas = await carregarTarefas();
        render();
    } catch (error) {
        console.error('Erro ao carregar tarefas:', error);
        alert('Erro ao carregar tarefas. Verifique o servidor.');
    }
}

// ============================================================
//  ORDENAÇÃO
// ============================================================

function sortTasks(tasks) {
    if (currentSort === 'nenhum') return tasks;

    const sortFunctions = {
        'criacao_asc': (a, b) => new Date(a.data_criacao) - new Date(b.data_criacao),
        'criacao_desc': (a, b) => new Date(b.data_criacao) - new Date(a.data_criacao),
        'prazo_asc': (a, b) => {
            if (!a.prazo && !b.prazo) return 0;
            if (!a.prazo) return 1;
            if (!b.prazo) return -1;
            return new Date(a.prazo) - new Date(b.prazo);
        },
        'prazo_desc': (a, b) => {
            if (!a.prazo && !b.prazo) return 0;
            if (!a.prazo) return 1;
            if (!b.prazo) return -1;
            return new Date(b.prazo) - new Date(a.prazo);
        },
        'titulo_asc': (a, b) => a.titulo.localeCompare(b.titulo),
        'titulo_desc': (a, b) => b.titulo.localeCompare(a.titulo),
        'status_asc': (a, b) => {
            const order = { 'todo': 0, 'doing': 1, 'approval': 2, 'done': 3 };
            return (order[a.status] || 0) - (order[b.status] || 0);
        },
        'status_desc': (a, b) => {
            const order = { 'todo': 0, 'doing': 1, 'approval': 2, 'done': 3 };
            return (order[b.status] || 0) - (order[a.status] || 0);
        }
    };

    const sortFn = sortFunctions[currentSort] || sortFunctions['criacao_desc'];
    return [...tasks].sort(sortFn);
}

// ============================================================
//  VISIBILIDADE DOS CABEÇALHOS
// ============================================================

function updateColumnHeadersVisibility() {
    const hasStatusFilter = currentFilter !== 'all';
    document.querySelectorAll('.column').forEach(column => {
        const columnStatus = column.dataset.status;
        const header = column.querySelector('.column-header');
        if (!header) return;

        header.style.display = (hasStatusFilter && columnStatus !== currentFilter) ? 'none' : 'flex';
    });
}

// ============================================================
//  RENDERIZAÇÃO
// ============================================================

function render() {
    let filtered = tarefas;

    if (currentFilter === 'standby') {
        // Filtro especial: mostra apenas tarefas que estão em standby
        filtered = filtered.filter(t => t.standby === 1);
    } else if (currentFilter !== 'all') {
        filtered = filtered.filter(t => t.status === currentFilter);
    }

    if (currentResponsavelFilter !== 'all') {
        filtered = filtered.filter(t => (t.responsaveis_ids || []).includes(parseInt(currentResponsavelFilter)));
    }

    if (currentSearchTerm.trim() !== '') {
        const term = currentSearchTerm.toLowerCase().trim();
        filtered = filtered.filter(t => t.titulo.toLowerCase().includes(term));
    }

    filtered = sortTasks(filtered);
    const paginatedTasks = getPaginatedTasks(filtered);

    for (const status of ['todo', 'doing', 'approval', 'done']) {
        document.getElementById(statusMap[status].listId).innerHTML = '';
    }

    const hasStatusFilter = currentFilter !== 'all';

    if (hasStatusFilter && filtered.length > 0) {
        const columns = ['todo', 'doing', 'approval', 'done'];
        const tasksPerCol = Math.ceil(filtered.length / columns.length);

        columns.forEach((status, index) => {
            const list = document.getElementById(statusMap[status].listId);
            const tasksForColumn = filtered.slice(index * tasksPerCol, Math.min((index + 1) * tasksPerCol, filtered.length));

            if (tasksForColumn.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'empty-state';
                empty.textContent = 'Nenhuma tarefa aqui';
                list.appendChild(empty);
                return;
            }
            tasksForColumn.forEach(task => list.appendChild(createTaskCard(task)));
        });
    } else {
        for (const status of ['todo', 'doing', 'approval', 'done']) {
            const list = document.getElementById(statusMap[status].listId);
            const tasksInStatus = paginatedTasks.filter(t => t.status === status);

            if (tasksInStatus.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'empty-state';
                empty.textContent = currentSearchTerm.trim() !== '' ? `Nenhuma tarefa encontrada` : 'Nenhuma tarefa aqui';
                list.appendChild(empty);
                continue;
            }
            tasksInStatus.forEach(task => list.appendChild(createTaskCard(task)));
        }
    }

    updateColumnHeadersVisibility();
    renderPagination(filtered.length);
    updateCounters();
    updateStats();

    const panel = document.getElementById('curtainPanel');
    if (panel && panel.classList.contains('open')) {
        renderGantt();
    }
}

// ============================================================
//  PAGINAÇÃO
// ============================================================

function getPaginatedTasks(filteredTasks) {
    const tasksByStatus = {
        todo: filteredTasks.filter(t => t.status === 'todo'),
        doing: filteredTasks.filter(t => t.status === 'doing'),
        approval: filteredTasks.filter(t => t.status === 'approval'),
        done: filteredTasks.filter(t => t.status === 'done')
    };

    const maxTasksPerColumn = Math.max(
        tasksByStatus.todo.length, tasksByStatus.doing.length,
        tasksByStatus.approval.length, tasksByStatus.done.length
    );

    totalPages = Math.ceil(maxTasksPerColumn / tasksPerColumn) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIndex = (currentPage - 1) * tasksPerColumn;
    const endIndex = startIndex + tasksPerColumn;

    const result = [];
    for (const status of ['todo', 'doing', 'approval', 'done']) {
        result.push(...(tasksByStatus[status] || []).slice(startIndex, endIndex));
    }
    return result;
}

function renderPagination(totalTasks) {
    const containers = [
        { container: document.getElementById('paginationContainerTop'), info: document.getElementById('paginationInfoTop'), prevBtn: document.getElementById('prevPageBtnTop'), nextBtn: document.getElementById('nextPageBtnTop'), pageNumbers: document.getElementById('pageNumbersTop') },
        { container: document.getElementById('paginationContainerBottom'), info: document.getElementById('paginationInfoBottom'), prevBtn: document.getElementById('prevPageBtnBottom'), nextBtn: document.getElementById('nextPageBtnBottom'), pageNumbers: document.getElementById('pageNumbersBottom') }
    ];

    if (totalTasks === 0) {
        containers.forEach(c => { if (c.container) c.container.style.display = 'none'; });
        return;
    }

    containers.forEach(c => { if (c.container) c.container.style.display = 'flex'; });

    containers.forEach(c => {
        if (!c.info) return;
        c.info.textContent = `Página ${currentPage} de ${totalPages}`;
        if (c.prevBtn) c.prevBtn.disabled = currentPage <= 1;
        if (c.nextBtn) c.nextBtn.disabled = currentPage >= totalPages;

        if (c.pageNumbers) {
            c.pageNumbers.innerHTML = '';
            let startPage = Math.max(1, currentPage - 3);
            let endPage = Math.min(totalPages, currentPage + 3);
            if (currentPage <= 3) endPage = Math.min(totalPages, 7);
            if (currentPage >= totalPages - 2) startPage = Math.max(1, totalPages - 6);
            addPageNumbersToContainer(c.pageNumbers, startPage, endPage);
        }
    });
}

function addPageNumbersToContainer(container, startPage, endPage) {
    if (!container) return;
    if (startPage > 1) {
        addPageNumberToContainer(container, 1);
        if (startPage > 2) {
            const dots = document.createElement('span');
            dots.textContent = '…';
            dots.style.cssText = 'padding: 4px 8px; color: #8c929a;';
            container.appendChild(dots);
        }
    }
    for (let i = startPage; i <= endPage; i++) addPageNumberToContainer(container, i);
    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            const dots = document.createElement('span');
            dots.textContent = '…';
            dots.style.cssText = 'padding: 4px 8px; color: #8c929a;';
            container.appendChild(dots);
        }
        addPageNumberToContainer(container, totalPages);
    }
}

function addPageNumberToContainer(container, page) {
    const btn = document.createElement('button');
    btn.className = `page-number-btn${page === currentPage ? ' active' : ''}`;
    btn.textContent = page;
    btn.addEventListener('click', () => { currentPage = page; render(); });
    container.appendChild(btn);
}

// ============================================================
//  CRIAÇÃO DO CARD (COM STANDBY)
// ============================================================

function createTaskCard(task) {
    const card = document.createElement('div');
    card.className = 'task-card';
    if (task.aprovado === 1) card.classList.add('aprovada');
    card.draggable = true;
    card.dataset.id = task.id;

    const borderColors = { todo: '#F57C00', doing: '#F57C00', approval: '#F57C00', done: '#00a86b' };
    card.style.borderLeftColor = borderColors[task.status] || '#F57C00';

    if (task.status === 'approval') card.style.background = '#fffde7';

    const isOverdue = task.prazo && task.status !== 'done' && new Date(task.prazo) < new Date();
    if (isOverdue) {
        card.style.borderLeftColor = '#ff4d4f';
        card.style.borderLeftWidth = '6px';
    }

    const title = document.createElement('div');
    title.className = 'task-title';
    title.textContent = task.titulo;

    if (task.aprovado === 1) {
        const stamp = document.createElement('span');
        stamp.className = 'stamp-approved';
        stamp.textContent = '✅ APROVADO';
        title.appendChild(stamp);
    }

    if (isOverdue) title.innerHTML += ' <span style="color:#ff4d4f;font-size:12px;">🔴 ATRASADA</span>';

    // --- INDICADOR VISUAL DE STANDBY ---
    if (task.standby === 1) {
        card.style.opacity = '0.7';
        card.style.background = '#f5f5f5';
        title.innerHTML += ' <span style="font-size: 10px; background: #F57C00; color: white; padding: 2px 6px; border-radius: 4px; margin-left: 6px;">⏸️ STAND BY</span>';
    }

    card.appendChild(title);

    if (task.criador_nome) {
        const criadorEl = document.createElement('div');
        criadorEl.className = 'task-criador';
        const isEu = usuarioLogado && task.criador_id === usuarioLogado.id;
        const texto = isEu ? `Eu (${task.criador_nome})` : task.criador_nome;
        criadorEl.innerHTML = `👤 <strong>Criador:</strong> ${texto}`;
        if (isEu) {
            criadorEl.style.background = '#e3edff';
            criadorEl.style.border = '1px solid #F57C00';
            criadorEl.style.padding = '2px 10px';
            criadorEl.style.borderRadius = '12px';
            criadorEl.style.display = 'inline-block';
            criadorEl.style.marginBottom = '4px';
        } else {
            criadorEl.style.cssText = 'font-size: 12px; color: #6b6f76; margin-bottom: 4px;';
        }
        card.appendChild(criadorEl);
    }

    if (task.responsaveis_nomes && task.responsaveis_nomes.length > 0) {
        const responsavelEl = document.createElement('div');
        responsavelEl.className = 'task-responsavel';
        const nomes = task.responsaveis_nomes.map(nome => {
            const isEu = usuarioLogado && task.responsaveis_ids.includes(usuarioLogado.id);
            return isEu ? `Eu (${nome})` : nome;
        }).join(', ');
        responsavelEl.innerHTML = `👤 <strong>Responsáveis:</strong> ${nomes}`;
        responsavelEl.style.background = '#fff3e0';
        responsavelEl.style.border = '1px solid #F57C00';
        responsavelEl.style.padding = '4px 10px';
        responsavelEl.style.borderRadius = '12px';
        responsavelEl.style.display = 'inline-block';
        responsavelEl.style.marginBottom = '4px';
        card.appendChild(responsavelEl);
    }

    // --- VENDEDOR ---
    if (task.vendedor) {
        const vendedorEl = document.createElement('div');
        vendedorEl.className = 'task-vendedor';
        vendedorEl.innerHTML = `👔 <strong>Vendedor:</strong> ${task.vendedor}`;
        vendedorEl.style.cssText = 'font-size: 12px; color: #4527a0; background: #ede7f6; border: 1px solid #b39ddb; padding: 2px 10px; border-radius: 12px; display: inline-block; margin-bottom: 4px; margin-left: 4px;';
        card.appendChild(vendedorEl);
    }

    // --- TAG ---
    if (task.tag) {
        const tagEl = document.createElement('div');
        tagEl.className = 'task-tag';
        const icons = { urgent: '🔴', important: '🟡', tranquilo: '🔵' };
        const tagName = task.tag === 'tranquilo' ? 'Tranquilo' : task.tag.charAt(0).toUpperCase() + task.tag.slice(1);
        tagEl.innerHTML = `🏷️ <strong>Tag:</strong> ${icons[task.tag] || ''} ${tagName}`;
        tagEl.style.cssText = 'font-size: 12px; color: #4a4a4a; background: #eef2f7; border: 1px solid #d0d4da; padding: 2px 10px; border-radius: 12px; display: inline-block; margin-bottom: 4px; margin-left: 4px;';
        card.appendChild(tagEl);
    }

    const dateEl = document.createElement('div');
    dateEl.className = 'task-date';
    dateEl.innerHTML = `📅 Criado: ${formatarData(task.data_criacao)}`;
    card.appendChild(dateEl);

    if (task.prazo) {
        const prazoEl = document.createElement('div');
        prazoEl.className = 'task-date task-prazo';
        const dataPrazo = new Date(task.prazo);
        const hoje = new Date();
        const isVencido = task.status !== 'done' && dataPrazo < hoje;
        const emoji = isVencido ? '🔴' : '📅';
        prazoEl.innerHTML = `${emoji} Prazo: ${formatarData(task.prazo)}`;
        if (isVencido) {
            prazoEl.style.color = '#ff4d4f';
            prazoEl.style.fontWeight = 'bold';
        } else {
            prazoEl.style.color = '#F57C00';
        }
        card.appendChild(prazoEl);
    }

    if (task.status === 'done' && task.data_finalizacao) {
        const finalizadoEl = document.createElement('div');
        finalizadoEl.className = 'task-date task-finalizado';
        let dataFormatada = task.data_finalizacao;
        if (dataFormatada.includes('-')) {
            const p = dataFormatada.split('T')[0].split('-');
            dataFormatada = `${p[2]}/${p[1]}/${p[0]}`;
        }
        finalizadoEl.innerHTML = `✅ Finalizado em: ${dataFormatada}`;
        finalizadoEl.style.cssText = 'color: #2e7d32; font-weight: bold; background: #e8f5e9; padding: 4px 10px; border-radius: 4px; display: inline-block; margin-bottom: 6px; font-size: 12px;';
        card.appendChild(finalizadoEl);
    }

    if (task.observacao) {
        const obsEl = document.createElement('div');
        obsEl.className = 'task-observacao';
        obsEl.innerHTML = `📝 <strong>Obs:</strong> ${task.observacao}`;
        obsEl.style.cssText = 'font-size: 12px; color: #555; background: #f9f9f9; padding: 6px 10px; border-radius: 6px; margin-bottom: 6px; white-space: pre-wrap; border-left: 2px solid #F57C00;';
        card.appendChild(obsEl);
    }

    if (task.caminho_arquivos) {
        const caminhoEl = document.createElement('div');
        caminhoEl.className = 'task-caminho';
        caminhoEl.innerHTML = `📁 <strong>Caminho:</strong> ${task.caminho_arquivos}`;
        caminhoEl.style.cssText = 'font-size: 12px; color: #555; background: #f0f7ff; padding: 6px 10px; border-radius: 6px; margin-bottom: 6px; white-space: pre-wrap; border-left: 2px solid #2196F3; word-break: break-all;';
        card.appendChild(caminhoEl);
    }

    const subtasksEl = document.createElement('div');
    subtasksEl.className = 'task-subtasks';
    if (task.subtarefas && task.subtarefas.length > 0) {
        const doneCount = task.subtarefas.filter(s => s.concluida).length;
        const countInfo = document.createElement('div');
        countInfo.style.cssText = 'font-size: 11px; color: #8c929a; margin-bottom: 4px;';
        countInfo.textContent = `📋 ${doneCount}/${task.subtarefas.length} concluídas`;
        subtasksEl.appendChild(countInfo);

        task.subtarefas.forEach(subtask => {
            const item = document.createElement('div');
            item.className = 'subtask-item';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = subtask.concluida === 1;
            checkbox.addEventListener('change', () => toggleSubtask(task.id, subtask.id));
            const text = document.createElement('span');
            text.className = 'subtask-text' + (subtask.concluida ? ' done' : '');
            text.textContent = subtask.texto;
            item.appendChild(checkbox);
            item.appendChild(text);
            subtasksEl.appendChild(item);
        });
        card.appendChild(subtasksEl);
    }

    const meta = document.createElement('div');
    meta.className = 'task-meta';

    const tagsContainer = document.createElement('div');
    tagsContainer.className = 'task-tags';

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const editBtn = document.createElement('button');
    editBtn.innerHTML = '✏️';
    editBtn.className = 'edit-btn';
    editBtn.addEventListener('click', (e) => { e.stopPropagation(); openEditModal(task.id); });

    const backBtn = document.createElement('button');
    backBtn.innerHTML = '⬅️';
    backBtn.addEventListener('click', (e) => { e.stopPropagation(); moveTask(task.id, -1); });

    const forwardBtn = document.createElement('button');
    forwardBtn.innerHTML = '➡️';
    forwardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (task.status === 'approval' && task.aprovado === 0) {
            alert('⚠️ Esta tarefa precisa ser aprovada antes de avançar!');
            return;
        }
        moveTask(task.id, 1);
    });

    if (task.status === 'approval' && task.aprovado === 0) {
        const approveBtn = document.createElement('button');
        approveBtn.innerHTML = '✅';
        approveBtn.className = 'approve-btn';
        approveBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm('Aprovar esta tarefa?')) {
                try {
                    await aprovarTarefa(task.id);
                    task.aprovado = 1;
                    render();
                } catch (error) { alert(error.message); }
            }
        });
        actions.appendChild(approveBtn);
    }

    // --- BOTÃO DE STANDBY ---
    const standbyBtn = document.createElement('button');
    standbyBtn.innerHTML = task.standby === 1 ? '▶️' : '⏸️';
    standbyBtn.title = task.standby === 1 ? 'Retomar tarefa' : 'Colocar em Standby';
    standbyBtn.className = 'standby-btn';

    if (task.standby === 1) {
        standbyBtn.style.color = '#F57C00';
    } else {
        standbyBtn.style.color = '#2196F3';
    }

    standbyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        alternarStandby(task.id);
    });

    actions.appendChild(standbyBtn);

    const deleteBtn = document.createElement('button');
    deleteBtn.innerHTML = '🗑️';
    deleteBtn.className = 'delete-btn';
    deleteBtn.addEventListener('click', (e) => { e.stopPropagation(); confirmarExclusao(task.id); });

    actions.appendChild(editBtn);
    actions.appendChild(backBtn);
    actions.appendChild(forwardBtn);
    actions.appendChild(deleteBtn);

    meta.appendChild(tagsContainer);
    meta.appendChild(actions);
    card.appendChild(meta);

    card.addEventListener('dragstart', handleDragStart);
    card.addEventListener('dragend', handleDragEnd);

    return card;
}

// ============================================================
//  DRAG & DROP
// ============================================================

let draggedTaskId = null;

function handleDragStart(e) {
    draggedTaskId = parseInt(this.dataset.id);
    this.style.opacity = '0.5';
    e.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd(e) {
    this.style.opacity = '1';
    document.querySelectorAll('.column').forEach(col => col.classList.remove('drag-over'));
}

document.querySelectorAll('.column').forEach(column => {
    column.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; column.classList.add('drag-over'); });
    column.addEventListener('dragleave', () => column.classList.remove('drag-over'));
    column.addEventListener('drop', async (e) => {
        e.preventDefault();
        column.classList.remove('drag-over');
        if (draggedTaskId !== null) await moveTask(draggedTaskId, 0, column.dataset.status);
        draggedTaskId = null;
    });
});

// ============================================================
//  MANIPULAÇÃO
// ============================================================

async function moveTask(id, direction, targetStatus = null) {
    const task = tarefas.find(t => t.id === id);
    if (!task) return;

    if (task.status === 'approval' && direction > 0 && task.aprovado === 0) {
        alert('⚠️ Esta tarefa precisa ser aprovada antes de avançar!');
        return;
    }

    let newStatus = targetStatus;
    if (!newStatus) {
        const statusOrder = ['todo', 'doing', 'approval', 'done'];
        const currentIndex = statusOrder.indexOf(task.status);
        const newIndex = currentIndex + direction;
        if (newIndex < 0 || newIndex >= statusOrder.length) return;
        newStatus = statusOrder[newIndex];
    }

    try {
        if (task.status === 'approval' && newStatus === 'doing' && task.aprovado === 1) {
            await desaprovarTarefa(id);
            task.aprovado = 0;
        }
        await atualizarStatusTarefa(id, newStatus);
        task.status = newStatus;
        await carregarTarefasDoServidor();
    } catch (error) { alert(error.message); }
}

async function alternarStandby(taskId) {
    const task = tarefas.find(t => t.id === taskId);
    if (!task) return;

    const novoStandby = task.standby === 1 ? 0 : 1;
    try {
        await alternarStandbyTarefa(taskId, novoStandby);
        task.standby = novoStandby;
        render();
    } catch (error) {
        alert(error.message);
    }
}

async function verificarEAtualizarStatusTarefa(taskId) {
    const task = tarefas.find(t => t.id === taskId);
    if (!task || !task.subtarefas || task.subtarefas.length === 0) return;

    const todasConcluidas = task.subtarefas.every(s => s.concluida === 1);
    const algumaConcluida = task.subtarefas.some(s => s.concluida === 1);
    let novoStatus = null;

    if (todasConcluidas && task.status !== 'approval' && task.status !== 'done') novoStatus = 'approval';
    else if (todasConcluidas && task.status === 'approval') novoStatus = 'done';
    else if (algumaConcluida && task.status === 'todo') novoStatus = 'doing';
    else if (!algumaConcluida && (task.status === 'doing' || task.status === 'approval')) novoStatus = 'todo';

    if (novoStatus && novoStatus !== task.status) {
        try {
            await atualizarStatusTarefa(taskId, novoStatus);
            task.status = novoStatus;
            await carregarTarefasDoServidor();
        } catch (error) { console.error('Erro ao atualizar status:', error); }
    }
}

async function toggleSubtask(taskId, subtaskId) {
    const task = tarefas.find(t => t.id === taskId);
    if (!task) return;
    const subtask = task.subtarefas.find(s => s.id === subtaskId);
    if (!subtask) return;

    const novaConcluida = subtask.concluida ? 0 : 1;
    try {
        await alternarSubtarefa(subtaskId, novaConcluida);
        subtask.concluida = novaConcluida;
        await verificarEAtualizarStatusTarefa(taskId);
        render();
    } catch (error) { alert(error.message); }
}

// ============================================================
//  MODAIS E FUNÇÕES AUXILIARES
// ============================================================

function openCreateModal() {
    createTitle.value = '';
    createTag.value = '';
    if (createVendedor) createVendedor.value = '';
    Array.from(createResponsaveis.options).forEach(opt => opt.selected = false);
    createPrazo.value = '';
    createObservacao.value = '';
    if (createCaminhoArquivos) createCaminhoArquivos.value = '';
    subtaskList.innerHTML = '';
    createModal.classList.add('active');
    document.body.classList.add('modal-open');
    createTitle.focus();
}

function closeCreateModal() {
    createModal.classList.remove('active');
    document.body.classList.remove('modal-open');
}

function addSubtaskInput(container) {
    const row = document.createElement('div');
    row.className = 'subtask-input-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Digite a subtarefa...';
    input.className = 'subtask-input';
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-subtask-btn';
    removeBtn.textContent = '✕';
    removeBtn.type = 'button';
    removeBtn.addEventListener('click', () => row.remove());
    row.appendChild(input);
    row.appendChild(removeBtn);
    container.appendChild(row);
    setTimeout(() => input.focus(), 50);
}

function getSubtasksFromContainer(container) {
    const subtasks = [];
    container.querySelectorAll('.subtask-input-row').forEach(row => {
        const text = row.querySelector('input[type="text"]').value.trim();
        if (text) subtasks.push({ texto: text, concluida: 0 });
    });
    return subtasks;
}

function loadSubtasksIntoContainer(container, subtasks) {
    container.innerHTML = '';
    if (subtasks && subtasks.length > 0) {
        subtasks.forEach(subtask => {
            const row = document.createElement('div');
            row.className = 'subtask-input-row';
            const input = document.createElement('input');
            input.type = 'text';
            input.value = subtask.texto;
            input.className = 'subtask-input';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = subtask.concluida === 1;
            checkbox.style.cssText = 'width: 16px; height: 16px; accent-color: #F57C00; cursor: pointer;';
            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-subtask-btn';
            removeBtn.textContent = '✕';
            removeBtn.type = 'button';
            removeBtn.addEventListener('click', () => row.remove());
            row.appendChild(checkbox);
            row.appendChild(input);
            row.appendChild(removeBtn);
            container.appendChild(row);
        });
    }
}

function getEditSubtasks() {
    const subtasks = [];
    editSubtaskList.querySelectorAll('.subtask-input-row').forEach(row => {
        const checkbox = row.querySelector('input[type="checkbox"]');
        const text = row.querySelector('input[type="text"]').value.trim();
        if (text) subtasks.push({ texto: text, concluida: checkbox && checkbox.checked ? 1 : 0 });
    });
    return subtasks;
}

async function createTask() {
    const titulo = createTitle.value.trim();
    if (!titulo) return alert('Digite um título.');
    const tag = createTag.value;
    const vendedor = createVendedor ? (createVendedor.value || null) : null;
    const responsaveis = Array.from(createResponsaveis.selectedOptions).map(opt => parseInt(opt.value)).filter(id => !isNaN(id) && id > 0);
    const prazo = createPrazo.value || null;
    const observacao = createObservacao.value.trim() || null;
    const caminho_arquivos = createCaminhoArquivos ? (createCaminhoArquivos.value.trim() || null) : null;
    const subtarefas = getSubtasksFromContainer(subtaskList);

    try {
        await criarTarefa(titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos);
        await carregarTarefasDoServidor();
        closeCreateModal();
        render();
    } catch (error) { alert(error.message); }
}

function openEditModal(taskId) {
    const task = tarefas.find(t => t.id === taskId);
    if (!task) return;
    editingTaskId = taskId;
    editTitle.value = task.titulo;
    editTag.value = task.tag || '';
    if (editVendedor) editVendedor.value = task.vendedor || '';
    Array.from(editResponsaveis.options).forEach(opt => opt.selected = (task.responsaveis_ids || []).includes(parseInt(opt.value)));
    editPrazo.value = task.prazo || '';
    editObservacao.value = task.observacao || '';
    if (editCaminhoArquivos) editCaminhoArquivos.value = task.caminho_arquivos || '';
    loadSubtasksIntoContainer(editSubtaskList, task.subtarefas || []);
    editModal.classList.add('active');
    document.body.classList.add('modal-open');
    editTitle.focus();
}

function closeEditModal() {
    editModal.classList.remove('active');
    document.body.classList.remove('modal-open');
    editingTaskId = null;
}

async function salvarEdicaoComVerificacao() {
    if (editingTaskId === null) return;
    const titulo = editTitle.value.trim();
    if (!titulo) return alert('O título não pode ficar vazio.');
    const tag = editTag.value;
    const vendedor = editVendedor ? (editVendedor.value || null) : null;
    const responsaveis = Array.from(editResponsaveis.selectedOptions).map(opt => parseInt(opt.value)).filter(id => !isNaN(id) && id > 0);
    const prazo = editPrazo.value || null;
    const observacao = editObservacao.value.trim() || null;
    const caminho_arquivos = editCaminhoArquivos ? (editCaminhoArquivos.value.trim() || null) : null;
    const subtarefas = getEditSubtasks();

    try {
        await atualizarTarefa(editingTaskId, titulo, tag, subtarefas, responsaveis, prazo, observacao, vendedor, caminho_arquivos);
        await carregarTarefasDoServidor();
        closeEditModal();
        render();
    } catch (error) { alert(error.message); }
}

let pendingDeleteId = null;

function confirmarExclusao(taskId) {
    pendingDeleteId = taskId;
    confirmTitle.textContent = '🗑️ Excluir Tarefa';
    confirmMessage.textContent = 'Tem certeza que deseja excluir esta tarefa permanentemente?';
    confirmModal.classList.add('active');
    document.body.classList.add('modal-open');
    confirmActionBtn.onclick = executarExclusao;
}

async function executarExclusao() {
    if (pendingDeleteId === null) return;
    try {
        await deletarTarefa(pendingDeleteId);
        await carregarTarefasDoServidor();
        closeConfirmModal();
        render();
    } catch (error) { alert(error.message); }
}

function closeConfirmModal() {
    confirmModal.classList.remove('active');
    document.body.classList.remove('modal-open');
    pendingDeleteId = null;
}

async function clearAllTasks() {
    if (tarefas.length === 0) return;
    confirmTitle.textContent = '⚠️ Limpar Todas as Tarefas';
    confirmMessage.textContent = `Tem certeza que deseja excluir TODAS as ${tarefas.length} tarefas?`;
    confirmModal.classList.add('active');
    document.body.classList.add('modal-open');
    confirmActionBtn.onclick = async () => {
        try {
            for (const task of tarefas) await deletarTarefa(task.id);
            await carregarTarefasDoServidor();
            closeConfirmModal();
            render();
        } catch (error) { alert(error.message); }
    };
}

function updateCounters() {
    for (const status of ['todo', 'doing', 'approval', 'done']) {
        const count = tarefas.filter(t => t.status === status).length;
        const el = document.getElementById(statusMap[status].countId);
        if (el) el.textContent = count;
    }
}

function updateStats() {
    const total = tarefas.length;
    const done = tarefas.filter(t => t.status === 'done').length;
    const pending = total - done;
    const hoje = new Date();
    const overdue = tarefas.filter(t => t.prazo && t.status !== 'done' && new Date(t.prazo) < hoje).length;

    document.getElementById('totalTasks').textContent = total;
    document.getElementById('completedTasks').textContent = done;
    document.getElementById('pendingTasks').textContent = pending;
    document.getElementById('overdueTasks').textContent = overdue;
}

function formatarData(dataStr) {
    if (!dataStr) return 'Sem data';
    if (dataStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const partes = dataStr.split('-');
        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }
    try {
        const data = new Date(dataStr);
        if (isNaN(data.getTime())) return dataStr;
        const dia = String(data.getDate()).padStart(2, '0');
        const mes = String(data.getMonth() + 1).padStart(2, '0');
        const ano = data.getFullYear();
        return `${dia}/${mes}/${ano}`;
    } catch { return dataStr; }
}

// ============================================================
//  LÓGICA DE NOTIFICAÇÕES
// ============================================================

async function verificarNotificacoes() {
    if (!usuarioLogado) return;

    try {
        const lastCleanKey = `lastClean_${usuarioLogado.id}`;
        const lastClean = localStorage.getItem(lastCleanKey);
        const now = new Date();
        let diasParaBuscar = 30;

        if (lastClean) {
            const diffTime = Math.abs(now - new Date(lastClean));
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            if (diffDays >= 7) {
                localStorage.setItem(lastCleanKey, now.toISOString());
                diasParaBuscar = 1;
            }
        } else {
            localStorage.setItem(lastCleanKey, now.toISOString());
        }

        const response = await apiRequest(`/notificacoes?dias=${diasParaBuscar}`);
        notificacoesGlobais = await response.json();

        const lastReadKey = `lastRead_${usuarioLogado.id}`;
        const lastRead = localStorage.getItem(lastReadKey);

        let unreadCount = 0;
        if (!lastRead) {
            unreadCount = notificacoesGlobais.length;
        } else {
            unreadCount = notificacoesGlobais.filter(n =>
                n.tipo === 'update' || new Date(n.data) > new Date(lastRead)
            ).length;
        }

        if (unreadCount > 0) {
            notificationBadge.textContent = unreadCount;
            notificationBadge.style.display = 'block';
        } else {
            notificationBadge.style.display = 'none';
        }

        renderNotificacoes(lastRead);
    } catch (error) {
        console.error('Erro ao buscar notificações:', error);
    }
}

function renderNotificacoes(lastRead) {
    if (!notificationList) return;
    notificationList.innerHTML = '';

    if (notificacoesGlobais.length === 0) {
        notificationList.innerHTML = '<p style="text-align:center; color:#8c929a; padding: 20px;">Nenhuma notificação por aqui.</p>';
        return;
    }

    notificacoesGlobais.forEach(n => {
        const isUnread = n.tipo === 'update' || !lastRead || new Date(n.data) > new Date(lastRead);

        const item = document.createElement('div');
        item.className = `notification-item ${isUnread ? 'notification-unread' : ''}`;

        const dataFormatada = formatarDataHora(n.data);

        item.innerHTML = `
            <div class="notification-icon ${n.tipo === 'update' ? 'update' : ''}">${n.icon}</div>
            <div class="notification-content">
                <div class="notification-title">${n.titulo}</div>
                <div class="notification-message">${n.mensagem}</div>
                <div class="notification-date">${dataFormatada}</div>
            </div>
        `;
        notificationList.appendChild(item);
    });
}

function formatarDataHora(dataStr) {
    if (!dataStr) return '';
    const d = new Date(dataStr);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ============================================================
//  CORTINA LATERAL E GANTT
// ============================================================

function toggleCurtain() {
    const tab = document.getElementById('curtainTab');
    const panel = document.getElementById('curtainPanel');

    if (tab && panel) {
        tab.classList.toggle('open');
        panel.classList.toggle('open');

        if (panel.classList.contains('open')) {
            let rendered = false;
            const onEnd = () => {
                if (rendered) return;
                rendered = true;
                panel.removeEventListener('transitionend', onEnd);
                renderGantt();
            };
            panel.addEventListener('transitionend', onEnd);

            setTimeout(() => {
                if (!rendered && panel.classList.contains('open')) {
                    rendered = true;
                    renderGantt();
                }
            }, 600);
        }
    }
}

document.addEventListener('click', (e) => {
    const panel = document.getElementById('curtainPanel');
    const tab = document.getElementById('curtainTab');

    if (panel && panel.classList.contains('open')) {
        if (!panel.contains(e.target) && !tab.contains(e.target)) {
            toggleCurtain();
        }
    }
});

function renderGantt() {
    const ganttContainer = document.getElementById('ganttContainer');
    if (!ganttContainer) return;

    ganttContainer.innerHTML = '';

    const tarefasComPrazo = tarefas.filter(t => t.prazo);

    if (tarefasComPrazo.length === 0) {
        ganttContainer.innerHTML = '<p style="text-align:center; padding: 40px; color:#8c929a;">Nenhuma tarefa com prazo definido para exibir no Gantt.</p>';
        return;
    }

    let minDate = null;
    let maxDate = null;

    tarefasComPrazo.forEach(t => {
        const ini = t.data_criacao ? new Date(t.data_criacao.split('T')[0]) : new Date();
        const fim = new Date(t.prazo);
        if (!minDate || ini < minDate) minDate = ini;
        if (!maxDate || fim > maxDate) maxDate = fim;
    });

    minDate = new Date(minDate);
    minDate.setDate(minDate.getDate() - 1);
    maxDate = new Date(maxDate);
    maxDate.setDate(maxDate.getDate() + 1);

    const diasTotais = Math.ceil((maxDate - minDate) / (1000 * 60 * 60 * 24)) + 1;

    const larguraDisponivel = ganttContainer.clientWidth || window.innerWidth;
    const alturaDisponivel = ganttContainer.clientHeight || (window.innerHeight - 100);

    const larguraListaNomes = 200;
    const larguraParaBarras = Math.max(larguraDisponivel - larguraListaNomes - 20, 300);

    let columnWidth = Math.floor(larguraParaBarras / diasTotais);
    if (columnWidth < 18) columnWidth = 18;

    const headerHeight = 50;
    const barHeight = 24;
    const padding = 20;
    const espacoParaBarras = Math.max(alturaDisponivel - headerHeight - (padding * 2), 100);
    const linhaMinima = 38;
    const linhasQueCabem = Math.max(Math.floor(espacoParaBarras / linhaMinima), 1);

    let barHeightFinal = barHeight;
    let paddingFinal = padding;
    if (tarefasComPrazo.length > linhasQueCabem) {
        const fator = espacoParaBarras / (tarefasComPrazo.length * linhaMinima);
        barHeightFinal = Math.max(Math.floor(barHeight * fator), 14);
        paddingFinal = Math.max(Math.floor(padding * fator), 6);
    }

    const tasksForGantt = tarefasComPrazo.map(t => {
        const dataInicio = t.data_criacao ? t.data_criacao.split('T')[0] : new Date().toISOString().split('T')[0];
        const dataFim = t.prazo;

        let cor = '#F57C00';
        if (t.status === 'done') cor = '#4CAF50';
        if (t.status === 'approval') cor = '#2196F3';
        if (t.status === 'doing') cor = '#FF9800';

        return {
            id: String(t.id),
            name: t.titulo.length > 25 ? t.titulo.substring(0, 25) + '...' : t.titulo,
            start: dataInicio,
            end: dataFim,
            progress: t.status === 'done' ? 100 : (t.status === 'doing' ? 50 : 0),
            styles: {
                'bar': `fill: ${cor};`,
                'bar-progress': `fill: #388E3C;`
            }
        };
    });

    ganttChartInstance = new Gantt("#ganttContainer", tasksForGantt, {
        header_height: headerHeight,
        column_width: columnWidth,
        step: 24,
        view_modes: ['Day', 'Week', 'Month'],
        bar_height: barHeightFinal,
        bar_corner_radius: 3,
        arrow_curve: 5,
        padding: paddingFinal,
        view_mode: 'Day',
        date_format: 'YYYY-MM-DD',
        on_click: function (task) {
            if (confirm(`Deseja editar a tarefa: ${task.name}?`)) {
                toggleCurtain();
                openEditModal(parseInt(task.id));
            }
        }
    });

    setTimeout(() => {
        const wrapper = ganttContainer.querySelector('.gantt-container');
        if (wrapper) {
            wrapper.style.width = '100%';
            wrapper.style.height = '100%';
            wrapper.style.overflowX = 'hidden';
            wrapper.style.overflowY = 'auto';
        }
    }, 50);
}

// ============================================================
//  CONFIGURAR EVENTOS
// ============================================================

function configurarEventos() {
    openCreateBtn.addEventListener('click', openCreateModal);
    saveCreateBtn.addEventListener('click', createTask);
    cancelCreateBtn.addEventListener('click', closeCreateModal);
    closeCreateModalBtn.addEventListener('click', closeCreateModal);
    createModal.addEventListener('click', (e) => { if (e.target === createModal) closeCreateModal(); });
    createTitle.addEventListener('keypress', (e) => { if (e.key === 'Enter') createTask(); });
    addSubtaskBtn.addEventListener('click', () => addSubtaskInput(subtaskList));

    saveEditBtn.addEventListener('click', salvarEdicaoComVerificacao);
    cancelEditBtn.addEventListener('click', closeEditModal);
    closeModalBtn.addEventListener('click', closeEditModal);
    editModal.addEventListener('click', (e) => { if (e.target === editModal) closeEditModal(); });
    editTitle.addEventListener('keypress', (e) => { if (e.key === 'Enter') salvarEdicaoComVerificacao(); });
    addEditSubtaskBtn.addEventListener('click', () => addSubtaskInput(editSubtaskList));

    cancelConfirmBtn.addEventListener('click', closeConfirmModal);
    closeConfirmBtn.addEventListener('click', closeConfirmModal);
    confirmModal.addEventListener('click', (e) => { if (e.target === confirmModal) closeConfirmModal(); });

    clearAllBtn.addEventListener('click', clearAllTasks);

    logoutBtn.addEventListener('click', () => {
        confirmTitle.textContent = '🚪 Sair';
        confirmMessage.textContent = 'Tem certeza que deseja sair?';
        confirmModal.classList.add('active');
        document.body.classList.add('modal-open');
        confirmActionBtn.onclick = () => { logout(); closeConfirmModal(); };
    });

    searchInput.addEventListener('input', (e) => { currentSearchTerm = e.target.value; currentPage = 1; render(); });
    clearSearchBtn.addEventListener('click', () => { searchInput.value = ''; currentSearchTerm = ''; currentPage = 1; render(); searchInput.focus(); });
    if (sortBy) sortBy.addEventListener('change', () => { currentSort = sortBy.value; currentPage = 1; render(); });

    if (filterStatus) {
        filterStatus.addEventListener('change', () => {
            currentFilter = filterStatus.value;
            currentPage = 1;
            render();
        });
    }

    if (filterResponsavel) {
        filterResponsavel.addEventListener('change', () => {
            currentResponsavelFilter = filterResponsavel.value;
            currentPage = 1;
            render();
        });
    }

    document.querySelectorAll('#prevPageBtnTop, #prevPageBtnBottom').forEach(btn => {
        if (btn) btn.addEventListener('click', () => { if (currentPage > 1) { currentPage--; render(); } });
    });
    document.querySelectorAll('#nextPageBtnTop, #nextPageBtnBottom').forEach(btn => {
        if (btn) btn.addEventListener('click', () => { if (currentPage < totalPages) { currentPage++; render(); } });
    });

    if (notificationBtn) {
        notificationBtn.addEventListener('click', () => {
            notificationModal.classList.add('active');
            document.body.classList.add('modal-open');
            verificarNotificacoes();
        });
    }

    if (closeNotificationModalBtn) {
        closeNotificationModalBtn.addEventListener('click', () => {
            notificationModal.classList.remove('active');
            document.body.classList.remove('modal-open');
        });
    }

    if (notificationModal) {
        notificationModal.addEventListener('click', (e) => {
            if (e.target === notificationModal) {
                notificationModal.classList.remove('active');
                document.body.classList.remove('modal-open');
            }
        });
    }

    if (markAsReadBtn) {
        markAsReadBtn.addEventListener('click', () => {
            const now = new Date().toISOString();
            localStorage.setItem(`lastRead_${usuarioLogado.id}`, now);
            notificationBadge.style.display = 'none';
            renderNotificacoes(now);
            notificationModal.classList.remove('active');
            document.body.classList.remove('modal-open');
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (createModal.classList.contains('active')) closeCreateModal();
            if (editModal.classList.contains('active')) closeEditModal();
            if (confirmModal.classList.contains('active')) closeConfirmModal();
            if (notificationModal && notificationModal.classList.contains('active')) {
                notificationModal.classList.remove('active');
                document.body.classList.remove('modal-open');
            }
        }
    });
}

window.carregarTarefasDoServidor = carregarTarefasDoServidor;
window.render = render;
window.verificarEAtualizarStatusTarefa = verificarEAtualizarStatusTarefa;
window.toggleCurtain = toggleCurtain;