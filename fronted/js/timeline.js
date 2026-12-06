document.addEventListener('DOMContentLoaded', () => {
    const rawUser = sessionStorage.getItem('n3uro_user');
    if (!rawUser) return;
    const currentUser = JSON.parse(rawUser);

    const pageTitle = document.getElementById('timeline-page-title');
    const pageDesc = document.getElementById('timeline-page-desc');
    const doctorSearchSection = document.getElementById('doctor-search-section');
    const patientLockNotice = document.getElementById('patient-lock-notice');

    const searchInput = document.getElementById('search-patient-id');
    const btnSearch = document.getElementById('btn-search-history');
    const patientHeaderInfo = document.getElementById('patient-header-info');
    const compareToolbar = document.getElementById('compare-toolbar');
    const selectedCountText = document.getElementById('selected-count-text');
    const btnCompare = document.getElementById('btn-compare');
    const comparisonPanel = document.getElementById('comparison-panel');
    const comparisonGrid = document.getElementById('comparison-grid');
    const comparisonSummary = document.getElementById('comparison-summary');
    const btnCloseCompare = document.getElementById('btn-close-compare');
    const timelineContainer = document.getElementById('timeline-container');

    let currentRecords = [];
    let selectedIndices = [];
    let activePatientId = '';

    // ROL BAZLI EKRAN YAPILANDIRMASI
    if (currentUser.role === 'doctor') {
        doctorSearchSection.classList.remove('hidden');
        patientLockNotice.classList.add('hidden');
        timelineContainer.innerHTML = `
            <p style="color: var(--text-muted); text-align: center; padding: 1.5rem 0;">
                Sorgulama yapmak için yukarıdaki kutuya T.C. Kimlik veya Hasta Protokol No yazıp <strong>Geçmişi Getir</strong> butonuna tıklayınız.
            </p>
        `;

        btnSearch.addEventListener('click', () => {
            fetchPatientHistory(searchInput.value.trim());
        });

        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') fetchPatientHistory(searchInput.value.trim());
        });
    } else {
        // HASTA ROLÜ: Arama kutusu tamamen kapalı, yalnızca kendi kayıtları otomatik çekilir
        doctorSearchSection.classList.add('hidden');
        patientLockNotice.classList.remove('hidden');
        pageTitle.innerText = "Geçmiş MR Analizlerim ve Kontrol Karşılaştırması";
        pageDesc.innerText = "Adınıza kayıtlı tüm beyin MR tarama geçmişiniz aşağıda kronolojik sırayla listelenmektedir.";

        fetchPatientHistory(currentUser.patient_id);
    }

    async function fetchPatientHistory(patientId) {
        if (!patientId) {
            timelineContainer.innerHTML = `<div class="alert-banner">⚠️ Lütfen sorgulamak için bir T.C. Kimlik / Protokol No giriniz.</div>`;
            return;
        }

        // Güvenlik Kontrolü: Hasta başka bir ID sorgulayamaz
        if (currentUser.role === 'patient' && patientId !== currentUser.patient_id) {
            timelineContainer.innerHTML = `<div class="alert-banner">⛔ Yetkisiz Erişim: Yalnızca kendi analiz kayıtlarınızı görüntüleyebilirsiniz.</div>`;
            return;
        }

        activePatientId = patientId;
        selectedIndices = [];
        updateCompareToolbar();
        comparisonPanel.classList.add('hidden');
        patientHeaderInfo.classList.add('hidden');
        timelineContainer.innerHTML = `<p style="color: var(--text-muted);">⏳ <strong>${patientId}</strong> numaralı kayda ait geçmiş analizler getiriliyor...</p>`;

        try {
            const response = await fetch(`http://127.0.0.1:8000/history/${encodeURIComponent(patientId)}`);

            if (!response.ok) {
                throw new Error("Hasta kayıtları sunucudan alınamadı.");
            }

            const historyData = await response.json();
            currentRecords = Array.isArray(historyData) ? historyData : (historyData.records || []);

            if (currentRecords.length === 0) {
                compareToolbar.classList.add('hidden');
                timelineContainer.innerHTML = `
                    <p style="color: var(--text-muted); text-align: center; padding: 2rem 0;">
                        <strong>${patientId}</strong> numarasına ait geçmiş analiz kaydı bulunamadı.
                    </p>
                `;
                return;
            }

            const first = currentRecords[0];
            patientHeaderInfo.innerHTML = `
                <div><strong>T.C. / Protokol No:</strong> ${first.patient_id || patientId}</div>
                <div><strong>Hasta Adı:</strong> ${first.patient_name || currentUser.name || 'Belirtilmedi'}</div>
                <div><strong>Yaş / Cinsiyet:</strong> ${first.patient_age ? first.patient_age + ' Yaş' : '-'} / ${first.patient_gender || '-'}</div>
                <div><strong>Toplam Kayıt:</strong> ${currentRecords.length} Analiz</div>
            `;
            patientHeaderInfo.classList.remove('hidden');

            if (currentRecords.length >= 2) {
                compareToolbar.classList.remove('hidden');
            } else {
                compareToolbar.classList.add('hidden');
            }

            renderTimelineList(currentRecords);

        } catch (error) {
            console.error("Hasta geçmişi hatası:", error);
            compareToolbar.classList.add('hidden');
            timelineContainer.innerHTML = `
                <div class="alert-banner">
                    ⚠️ Geçmiş kayıtlar çekilirken hata oluştu. Backend (/history/{patient_id}) bağlantısını kontrol ediniz.
                </div>
            `;
        }
    }

    function renderTimelineList(records) {
        timelineContainer.innerHTML = '';

        records.forEach((item, index) => {
            const dateFormatted = item.created_at
                ? new Date(item.created_at).toLocaleString('tr-TR')
                : 'Tarih Belirtilmedi';

            const predictedClass = item.predicted_class || item.tahmin || 'Bilinmiyor';
            const confidenceRaw = item.confidence_score ?? item.guven_orani ?? 0;
            const confidencePercent = (confidenceRaw > 1 ? confidenceRaw : confidenceRaw * 100).toFixed(1);

            const itemCard = document.createElement('div');
            itemCard.style.cssText = `
                border-left: 4px solid var(--accent);
                background: rgba(255, 255, 255, 0.03);
                padding: 1.1rem 1.25rem;
                margin-bottom: 1rem;
                border-radius: 0 8px 8px 0;
                border-top: 1px solid var(--border-color);
                border-right: 1px solid var(--border-color);
                border-bottom: 1px solid var(--border-color);
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 1rem;
            `;

            itemCard.innerHTML = `
                <div>
                    <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.4rem;">
                        <h4 style="margin: 0; color: var(--text-main);">Kayıt #${item.id || (index + 1)}</h4>
                        <span style="font-size: 0.85rem; color: var(--text-muted);">📅 ${dateFormatted}</span>
                    </div>
                    <p style="margin: 0.25rem 0;">
                        Teşhis: <strong style="color: var(--accent);">${predictedClass}</strong> — Güven Skoru: <strong>%${confidencePercent}</strong>
                    </p>
                    <p style="margin: 0.25rem 0; font-size: 0.85rem; color: var(--text-muted);">
                        Klinik Not: ${item.clinical_note || 'Belirtilmedi'}
                    </p>
                </div>

                ${records.length >= 2 ? `
                <label style="display: flex; align-items: center; gap: 0.45rem; cursor: pointer; font-size: 0.88rem; color: var(--accent);">
                    <input type="checkbox" class="compare-checkbox" data-index="${index}" style="width: 17px; height: 17px; cursor: pointer;">
                    Karşılaştır
                </label>
                ` : ''}
            `;

            timelineContainer.appendChild(itemCard);
        });

        const checkboxes = document.querySelectorAll('.compare-checkbox');
        checkboxes.forEach(cb => {
            cb.addEventListener('change', (e) => {
                const idx = Number(e.target.dataset.index);
                if (e.target.checked) {
                    if (selectedIndices.length >= 2) {
                        e.target.checked = false;
                        alert("Karşılaştırma için en fazla 2 analiz kaydı seçebilirsiniz.");
                        return;
                    }
                    selectedIndices.push(idx);
                } else {
                    selectedIndices = selectedIndices.filter(i => i !== idx);
                }
                updateCompareToolbar();
            });
        });
    }

    function updateCompareToolbar() {
        selectedCountText.innerText = `Karşılaştırma için 2 kayıt seçiniz (${selectedIndices.length}/2 seçildi)`;
        btnCompare.disabled = selectedIndices.length !== 2;
    }

    btnCompare.addEventListener('click', async () => {
        if (selectedIndices.length !== 2) return;

        const sorted = selectedIndices
            .map(i => currentRecords[i])
            .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));

        const [older, newer] = sorted;

        const olderConf = Number(((older.confidence_score ?? older.guven_orani ?? 0) > 1
            ? (older.confidence_score ?? older.guven_orani)
            : (older.confidence_score ?? older.guven_orani) * 100).toFixed(1));

        const newerConf = Number(((newer.confidence_score ?? newer.guven_orani ?? 0) > 1
            ? (newer.confidence_score ?? newer.guven_orani)
            : (newer.confidence_score ?? newer.guven_orani) * 100).toFixed(1));

        const olderClass = older.predicted_class || older.tahmin || '-';
        const newerClass = newer.predicted_class || newer.tahmin || '-';

        comparisonGrid.innerHTML = `
            <div class="compare-col">
                <h4 style="margin-top: 0; color: var(--text-muted);">Önceki Kontrol (${older.created_at ? new Date(older.created_at).toLocaleDateString('tr-TR') : 'Kayıt 1'})</h4>
                <p><strong>Sınıf:</strong> ${olderClass} | <strong>Güven:</strong> %${olderConf}</p>
                <p style="font-size: 0.85rem; color: var(--text-muted);">Not: ${older.clinical_note || '-'}</p>
                ${older.gradcam_url ? `<img src="${older.gradcam_url}" alt="Önceki Grad-CAM">` : `<p style="color: var(--text-muted); font-size: 0.85rem;">Görsel kaydı mevcut değil.</p>`}
            </div>

            <div class="compare-col">
                <h4 style="margin-top: 0; color: var(--accent);">Sonraki Kontrol (${newer.created_at ? new Date(newer.created_at).toLocaleDateString('tr-TR') : 'Kayıt 2'})</h4>
                <p><strong>Sınıf:</strong> ${newerClass} | <strong>Güven:</strong> %${newerConf}</p>
                <p style="font-size: 0.85rem; color: var(--text-muted);">Not: ${newer.clinical_note || '-'}</p>
                ${newer.gradcam_url ? `<img src="${newer.gradcam_url}" alt="Sonraki Grad-CAM">` : `<p style="color: var(--text-muted); font-size: 0.85rem;">Görsel kaydı mevcut değil.</p>`}
            </div>
        `;

        let summaryText = null;
        if (older.id && newer.id && activePatientId) {
            try {
                const compareRes = await fetch(
                    `http://127.0.0.1:8000/compare/${encodeURIComponent(activePatientId)}?first_id=${older.id}&second_id=${newer.id}`
                );
                if (compareRes.ok) {
                    const compareData = await compareRes.json();
                    summaryText = compareData.summary || compareData.ozet || compareData.comparison_summary || compareData.message || (typeof compareData === 'string' ? compareData : null);
                }
            } catch (err) {
                console.warn("Compare endpoint yanıt vermedi, yerel özet kullanılıyor:", err);
            }
        }

        if (summaryText) {
            comparisonSummary.innerHTML = `📊 <strong>Karşılaştırma Özeti:</strong> ${summaryText}`;
        } else {
            const diff = (newerConf - olderConf).toFixed(1);
            const diffSign = diff > 0 ? `+${diff}` : `${diff}`;
            comparisonSummary.innerHTML = olderClass === newerClass
                ? `📊 <strong>Karşılaştırma Özeti:</strong> Her iki kontrolde de <strong>${newerClass}</strong> sınıfı tespit edilmiştir. Model güven oranındaki değişim: <strong>%${diffSign}</strong>.`
                : `📊 <strong>Karşılaştırma Özeti:</strong> Önceki kontrolde <strong>${olderClass} (%${olderConf})</strong> saptanırken, sonraki kontrolde <strong>${newerClass} (%${newerConf})</strong> sınıfına geçiş gözlemlenmiştir. Uzman hekim değerlendirmesi önerilir.`;
        }

        comparisonPanel.classList.remove('hidden');
        comparisonPanel.scrollIntoView({ behavior: 'smooth' });
    });

    btnCloseCompare.addEventListener('click', () => {
        comparisonPanel.classList.add('hidden');
    });
});