/* ============================================================
   natal.js — Toggle do tema natalino do VolControl
   ------------------------------------------------------------
   - Liga/desliga o tema adicionando/removendo a classe "natal"
     no <body>.
   - Salva a preferência no localStorage.
   - Cria automaticamente o botão 🎄/🎅 no header (se existir).
   - Aplica o tema o mais cedo possível para evitar "flash".
   - Funciona em todas as páginas (index, assistencia, admin,
     login, cadastro, recuperar, resetar).
   ============================================================ */

(function () {
    'use strict';

    const STORAGE_KEY = 'volcontrol_natal_theme';
    const BUTTON_ID = 'natalToggleBtn';

    // ------------------------------------------------------------
    //  Utilidades
    // ------------------------------------------------------------

    function getPreferencia() {
        try {
            return localStorage.getItem(STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    }

    function setPreferencia(ativo) {
        try {
            localStorage.setItem(STORAGE_KEY, String(ativo));
        } catch {
            // localStorage indisponível (modo privado, etc.) — ignora
        }
    }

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

    function toggle() {
        const novo = !getPreferencia();
        setPreferencia(novo);
        aplicarTema(novo);
    }

    // ------------------------------------------------------------
    //  Aplicação imediata (evita flash)
    // ------------------------------------------------------------

    // Se o <body> já existe (script no final do body), aplica já.
    // Se não, espera o DOMContentLoaded.
    if (document.body) {
        aplicarTema(getPreferencia());
    } else {
        document.addEventListener('DOMContentLoaded', function () {
            aplicarTema(getPreferencia());
        });
    }

    // ------------------------------------------------------------
    //  Criação automática do botão no header
    // ------------------------------------------------------------

    function criarBotao() {
        // Não duplica se já existir no HTML
        if (document.getElementById(BUTTON_ID)) return;

        // Procura o container de botões do header
        const headerRight = document.querySelector('.header-right');
        if (!headerRight) return; // páginas de login/cadastro não têm header

        const btn = document.createElement('button');
        btn.id = BUTTON_ID;
        btn.type = 'button';
        btn.className = 'btn btn-outline btn-sm';
        btn.addEventListener('click', toggle);

        // Insere antes do botão "Sair" (se existir), senão no final
        const logoutBtn = headerRight.querySelector('#logoutBtn');
        if (logoutBtn && logoutBtn.parentElement === headerRight) {
            headerRight.insertBefore(btn, logoutBtn);
        } else {
            headerRight.appendChild(btn);
        }

        // Aplica o estado atual ao botão recém-criado
        aplicarTema(getPreferencia());
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', criarBotao);
    } else {
        criarBotao();
    }

    // ------------------------------------------------------------
    //  API global (para uso manual / debug)
    // ------------------------------------------------------------

    window.toggleNatalTheme = toggle;
    window.isNatalThemeActive = getPreferencia;
    window.setNatalTheme = function (ativo) {
        setPreferencia(!!ativo);
        aplicarTema(!!ativo);
    };

    // ------------------------------------------------------------
    //  Sincroniza entre abas abertas
    // ------------------------------------------------------------

    window.addEventListener('storage', function (e) {
        if (e.key === STORAGE_KEY) {
            aplicarTema(getPreferencia());
        }
    });
})();