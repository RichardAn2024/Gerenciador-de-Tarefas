/* ============================================================
   natal.js — Tema natalino GLOBAL
   ------------------------------------------------------------
   - Todos os usuários autenticados veem o estado atual
     (GET /api/config/tema-natal).
   - Apenas o admin vê o botão 🎄/🎅 e pode alterar
     (PATCH /api/config/tema-natal).
   - O estado é persistido no MySQL (tabela configuracoes).
   ============================================================ */

(function () {
    'use strict';

    const BUTTON_ID = 'natalToggleBtn';

    // ------------------------------------------------------------
    //  Helpers
    // ------------------------------------------------------------

    function isAdmin() {
        try {
            const u = localStorage.getItem('usuario');
            if (!u) return false;
            const usuario = JSON.parse(u);
            return usuario && usuario.isAdmin === true;
        } catch {
            return false;
        }
    }

    function getToken() {
        return localStorage.getItem('token');
    }

    // ------------------------------------------------------------
    //  API
    // ------------------------------------------------------------

    async function fetchEstadoGlobal() {
        try {
            const response = await fetch(`${API_URL}/config/tema-natal`, {
                headers: { 'Authorization': `Bearer ${getToken()}` }
            });
            if (!response.ok) return false;
            const data = await response.json();
            return data.ativo === true;
        } catch {
            return false;
        }
    }

    async function salvarEstadoGlobal(ativo) {
        try {
            const response = await fetch(`${API_URL}/config/tema-natal`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getToken()}`
                },
                body: JSON.stringify({ ativo })
            });
            return response.ok;
        } catch {
            return false;
        }
    }

    // ------------------------------------------------------------
    //  Aplicar tema
    // ------------------------------------------------------------

    function aplicarTema(ativo) {
        if (!document.body) return;

        document.body.classList.toggle('natal', ativo);

        const btn = document.getElementById(BUTTON_ID);
        if (btn) {
            btn.textContent = ativo ? '🎅' : '🎄';
            btn.title = ativo ? 'Desativar tema natalino' : 'Ativar tema natalino';
            btn.setAttribute('aria-pressed', String(ativo));
        }
    }

    // ------------------------------------------------------------
    //  Toggle (só admin)
    // ------------------------------------------------------------

    async function toggle() {
        if (!isAdmin()) return;

        const atual = document.body.classList.contains('natal');
        const novo = !atual;

        // Desabilita botão enquanto salva
        const btn = document.getElementById(BUTTON_ID);
        if (btn) btn.disabled = true;

        const ok = await salvarEstadoGlobal(novo);

        if (btn) btn.disabled = false;

        if (ok) {
            aplicarTema(novo);
        } else {
            alert('Erro ao salvar o tema natalino. Tente novamente.');
        }
    }

    // ------------------------------------------------------------
    //  Botão (só admin)
    // ------------------------------------------------------------

    function criarBotao() {
        if (!isAdmin()) return;
        if (document.getElementById(BUTTON_ID)) return;

        const headerRight = document.querySelector('.header-right');
        if (!headerRight) return;

        const btn = document.createElement('button');
        btn.id = BUTTON_ID;
        btn.type = 'button';
        btn.className = 'btn btn-outline btn-sm';
        btn.addEventListener('click', toggle);

        const logoutBtn = headerRight.querySelector('#logoutBtn');
        if (logoutBtn && logoutBtn.parentElement === headerRight) {
            headerRight.insertBefore(btn, logoutBtn);
        } else {
            headerRight.appendChild(btn);
        }

        // Aplica o estado atual ao botão
        aplicarTema(document.body.classList.contains('natal'));
    }

    // ------------------------------------------------------------
    //  Inicialização
    // ------------------------------------------------------------

    async function init() {
        // Busca estado global e aplica para TODOS (admin ou não)
        const ativo = await fetchEstadoGlobal();
        aplicarTema(ativo);

        // Só admin cria o botão
        criarBotao();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // ------------------------------------------------------------
    //  Sincroniza entre abas (via evento storage)
    // ------------------------------------------------------------

    window.addEventListener('storage', async function (e) {
        if (e.key === 'volcontrol_natal_theme') {
            const ativo = await fetchEstadoGlobal();
            aplicarTema(ativo);
        }
    });

    // ------------------------------------------------------------
    //  API global (debug / uso manual)
    // ------------------------------------------------------------

    window.toggleNatalTheme = toggle;
    window.isNatalThemeActive = function () {
        return document.body.classList.contains('natal');
    };
    window.setNatalTheme = async function (ativo) {
        if (!isAdmin()) return;
        const ok = await salvarEstadoGlobal(!!ativo);
        if (ok) aplicarTema(!!ativo);
    };
})();