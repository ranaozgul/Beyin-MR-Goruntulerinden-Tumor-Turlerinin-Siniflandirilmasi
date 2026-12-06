(function () {
    const rawUser = sessionStorage.getItem('n3uro_user');
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';

    // 1. Oturum yoksa giriş ekranına yönlendir
    if (!rawUser) {
        if (currentPage !== 'login.html') {
            window.location.replace('login.html');
        }
        return;
    }

    const user = JSON.parse(rawUser);

    // 2. Hasta rolü yeni analiz ekranına (index.html) erişemez
    if (user.role === 'patient' && currentPage === 'index.html') {
        window.location.replace('timeline.html');
        return;
    }

    // 3. Sayfa yüklendiğinde üst menüyü role göre düzenle
    document.addEventListener('DOMContentLoaded', () => {
        const navAnalysisLink = document.getElementById('nav-analysis-link');
        const userRoleBadge = document.getElementById('user-role-badge');
        const btnLogout = document.getElementById('btn-logout');

        if (user.role === 'patient') {
            if (navAnalysisLink) navAnalysisLink.style.display = 'none';
            if (userRoleBadge) userRoleBadge.innerText = `🧑‍💼 Hasta: ${user.patient_id}`;
        } else {
            if (userRoleBadge) userRoleBadge.innerText = `👨‍⚕️ ${user.name}`;
        }

        if (btnLogout) {
            btnLogout.addEventListener('click', () => {
                sessionStorage.removeItem('n3uro_user');
                window.location.href = 'login.html';
            });
        }
    });
})();