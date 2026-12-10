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

    // Sınıf Bazlı Detaylı Tıbbi Bilgilendirme Kataloğu
    const MEDICAL_INFO_CATALOG = {
        Glioma: {
            title: "Glioma (Glial Hücre Kaynaklı Beyin Tümörü)",
            definition: "Beyin ve omurilikteki sinir hücrelerini (nöronları) destekleyen, besleyen ve koruyan glial hücrelerden (astrosit, oligodendrosit veya ependimal hücreler) köken alan birincil merkezi sinir sistemi tümörüdür. Düşük veya yüksek dereceli alt tipleri bulunur.",
            location: "Çoğunlukla beyin yarım kürelerinde (frontal, temporal, parietal ve oksipital loblar) yerleşim gösterir; daha nadir olarak beyin sapı, beyincik ve optik sinir yollarında da görülebilir.",
            symptoms: "Sabahları şiddetlenen baş ağrısı, epileptik nöbetler, bulantı-kusma, kol veya bacakta güçsüzlük/uyuşma, konuşma güçlüğü, hafıza veya kişilik değişiklikleri ve denge kaybı yaygın belirtiler arasındadır.",
            guidance: "Kesin dereceleme (biyopsi/patoloji), kontrastlı ileri MR görüntüleme ve cerrahi/onkolojik tedavi planlaması için Beyin ve Sinir Cerrahisi ile Nöroloji uzmanlarının değerlendirmesi gereklidir."
        },
        Meningioma: {
            title: "Meningioma (Beyin Zarı Kaynaklı Tümör)",
            definition: "Beyni ve omuriliği dıştan saran koruyucu zar katmanlarından (meninksler, özellikle araknoid hücreler) gelişen tümör türüdür. Büyük çoğunluğu iyi huylu (benign, WHO Derece I) ve yavaş büyüme eğilimindedir.",
            location: "Kafatası iç yüzeyi ile beyin yüzeyi arasındaki meninks zarlarında (parasagittal bölge, serebral konveksite, kafa tabanı, sfenoid kanat veya olfaktor oluk çevresi) konumlanır.",
            symptoms: "Kitle büyüyüp beyin dokusuna veya kafa sinirlerine baskı yaptığında; giderek artan baş ağrısı, görme bulanıklığı veya çift görme, kulak çınlaması, koku alma duyusunda azalma ve uzuvlarda kuvvetsizlik görülebilir.",
            guidance: "Tümörün boyutuna ve bası derecesine göre düzenli radyolojik takip veya mikrocerrahi/radyocerrahi seçenekleri için Beyin ve Sinir Cerrahisi uzmanına başvurulmalıdır."
        },
        Pituitary: {
            title: "Pituitary Adenoma (Hipofiz Bezi Tümörü)",
            definition: "Beynin alt kısmında yer alan hipofiz bezindeki (pituitary gland) hücrelerin kontrolsüz çoğalmasıyla oluşan, çoğunlukla iyi huylu (adenom) seyreden kitledir.",
            location: "Beyin tabanında, burun boşluğunun hemen arkasında yer alan 'sella turcica' adlı kemik yuvadaki hipofiz bezinde oluşur ve görme siniri çaprazına (optik kiazma) komşudur.",
            symptoms: "Görme sinirine bası yapması durumunda yan görüş alanlarında daralma ve baş ağrısı; hormon dengesizliğine bağlı olarak kilo değişimleri, aşırı yorgunluk, adet düzensizliği veya hormonal bozukluklar ortaya çıkabilir.",
            guidance: "Detaylı kan hormon panelleri ve görme alanı muayenesi ile birlikte Endokrinoloji ve Beyin ve Sinir Cerrahisi uzmanlarının ortak değerlendirmesi önerilir."
        },
        NoTumor: {
            title: "Tümör Bulgusu Saptanmadı (Normal / Sağlıklı MR Kesiti)",
            definition: "Yapay zekâ modelinin mevcut MR kesiti üzerinde yaptığı değerlendirmede; Glioma, Meningioma veya Hipofiz tümörü sınıflarına ait belirgin bir kitle ya da patolojik odak bulgusuna rastlanmamıştır.",
            location: "İncelenen beyin parankimi, ventriküler sistem ve çevre zar yapıları normal anatomik dağılımla uyumlu görünmektedir.",
            symptoms: "Görüntüde kitle bulgusu saptanmamış olsa da; şiddetli baş ağrısı, baş dönmesi veya nörolojik şikayetler damarsal, migrenöz veya farklı nörolojik nedenlerden kaynaklanabilir.",
            guidance: "Klinik şikayetleriniz devam ediyorsa tüm MR serilerinin Radyoloji ve Nöroloji uzmanı tarafından incelenmesi önerilir."
        }
    };

    function getMedicalInfoByClass(className) {
        const normalized = (className || "").toLowerCase().replace(/[\s_-]/g, "");
        if (normalized.includes("glioma")) return MEDICAL_INFO_CATALOG.Glioma;
        if (normalized.includes("meningioma")) return MEDICAL_INFO_CATALOG.Meningioma;
        if (normalized.includes("pituitary")) return MEDICAL_INFO_CATALOG.Pituitary;
        return MEDICAL_INFO_CATALOG.NoTumor;
    }

    function urlToDataURL(url) {
        return new Promise((resolve) => {
            if (!url) return resolve("");
            if (url.startsWith("data:")) return resolve(url);

            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
                try {
                    const canvas = document.createElement("canvas");
                    canvas.width = img.naturalWidth || 256;
                    canvas.height = img.naturalHeight || 256;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0);
                    resolve(canvas.toDataURL("image/jpeg", 0.95));
                } catch (e) {
                    resolve(url);
                }
            };
            img.onerror = () => resolve(url);
            img.src = url;
        });
    }

    // Sayfa Kaydırmasından Bağımsız, Tam Ortalanmış Tek Sayfa A4 PDF Raporu
    async function downloadHistoryRecordPdf(item, index, btnElement) {
        const originalBtnText = btnElement.innerText;
        btnElement.innerText = "⏳ PDF Hazırlanıyor...";
        btnElement.disabled = true;

        try {
            const patientId = item.patient_id || activePatientId || "Belirtilmedi";
            const patientName = item.patient_name || currentUser.name || "Belirtilmedi";
            const patientMeta = `${item.patient_age ? item.patient_age + " Yaş" : "Yaş Belirtilmedi"} / ${item.patient_gender || "Belirtilmedi"}`;
            const clinicalNote = item.clinical_note || "Klinik not girilmedi.";
            const dateFormatted = item.created_at
                ? new Date(item.created_at).toLocaleString("tr-TR")
                : "Tarih Belirtilmedi";

            const predictedClass = item.predicted_class || item.tahmin || "Bilinmiyor";
            const confidenceRaw = item.confidence_score ?? item.guven_orani ?? 0;
            const confidenceNum = Number((confidenceRaw > 1 ? confidenceRaw : confidenceRaw * 100).toFixed(1));
            const isLowConf = Boolean(item.low_confidence_warning || confidenceNum < 70);
            const warningText = item.warning_message || "Model tahmin olasılığı eşik değerin (%70) altındadır. Radyolojik doğrulama önerilir.";

            const procTimeRaw = item.islem_suresi_ms ?? item.processing_time_ms;
            const procTimeText = procTimeRaw !== undefined && procTimeRaw !== null
                ? `${Number(procTimeRaw).toFixed(1)} ms`
                : `Kayıt #${item.id || (index + 1)}`;

            const medInfo = getMedicalInfoByClass(predictedClass);
            const gradcamDataUrl = await urlToDataURL(item.gradcam_url);
            const originalUrl = item.original_url || item.image_url || "";
            const originalDataUrl = originalUrl ? await urlToDataURL(originalUrl) : "";

            const cleanPatientId = String(patientId).replace(/[^a-zA-Z0-9_-]/g, "_");
            const dateSlug = item.created_at
                ? new Date(item.created_at).toISOString().slice(0, 10)
                : new Date().toISOString().slice(0, 10);

            const visualsHtml = originalDataUrl
                ? `
                    <table style="width: 100%; border-collapse: collapse; text-align: center;">
                        <tr>
                            <td style="width: 50%; border: 1px solid #cbd5e1; padding: 6px; background: #ffffff;">
                                <div style="font-size: 8.5pt; font-weight: 600; color: #334155; margin-bottom: 4px;">Orijinal Beyin MR Kesiti</div>
                                <img src="${originalDataUrl}" style="width: 145px; height: 145px; object-fit: contain; border: 1px solid #e2e8f0;" />
                            </td>
                            <td style="width: 50%; border: 1px solid #cbd5e1; padding: 6px; background: #ffffff;">
                                <div style="font-size: 8.5pt; font-weight: 600; color: #334155; margin-bottom: 4px;">Grad-CAM Odak Isı Haritası (XAI)</div>
                                ${gradcamDataUrl
                                    ? `<img src="${gradcamDataUrl}" style="width: 145px; height: 145px; object-fit: contain; border: 1px solid #e2e8f0;" />`
                                    : `<div style="padding: 35px 0; color: #64748b; font-size: 8.5pt;">Görsel kaydı bulunamadı.</div>`}
                            </td>
                        </tr>
                    </table>
                `
                : `
                    <div style="border: 1px solid #cbd5e1; padding: 8px; text-align: center; background: #ffffff;">
                        <div style="font-size: 8.5pt; font-weight: 600; color: #334155; margin-bottom: 4px;">Grad-CAM Odak Isı Haritası (XAI)</div>
                        ${gradcamDataUrl
                            ? `<img src="${gradcamDataUrl}" style="width: 155px; height: 155px; object-fit: contain; border: 1px solid #e2e8f0;" />`
                            : `<div style="padding: 20px 0; color: #64748b; font-size: 8.5pt;">Bu geçmiş kayıt için Grad-CAM görseli bulunmamaktadır.</div>`}
                    </div>
                `;

            const pdfDocumentHtml = `
                <div style="width: 182mm; max-width: 100%; box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background: #ffffff; padding: 4px 8px; line-height: 1.38; font-size: 9.5pt;">
                    
                    <!-- 1. KURUMSAL BAŞLIK -->
                    <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f4c81; padding-bottom: 6px; margin-bottom: 10px;">
                        <div>
                            <div style="font-size: 15pt; font-weight: 700; color: #0f4c81;">N3uro AI</div>
                            <div style="font-size: 9.5pt; font-weight: 600; color: #334155;">Beyin MR Tümör Sınıflandırma ve XAI Geçmiş Analiz Raporu</div>
                        </div>
                        <div style="text-align: right; font-size: 8.2pt; color: #475569; padding-left: 10px;">
                            <div><strong>Analiz Tarihi:</strong> ${dateFormatted}</div>
                            <div><strong>Kayıt / Süre:</strong> #${item.id || (index + 1)} (${procTimeText})</div>
                        </div>
                    </div>

                    <!-- 2. HASTA BİLGİLERİ TABLOSU -->
                    <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 8.8pt;">
                        <tr>
                            <td style="width: 22%; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 7px; font-weight: 600;">T.C. / Protokol No</td>
                            <td style="width: 28%; border: 1px solid #cbd5e1; padding: 5px 7px;">${patientId}</td>
                            <td style="width: 22%; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 7px; font-weight: 600;">Hasta Adı Soyadı</td>
                            <td style="width: 28%; border: 1px solid #cbd5e1; padding: 5px 7px;">${patientName}</td>
                        </tr>
                        <tr>
                            <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 7px; font-weight: 600;">Yaş / Cinsiyet</td>
                            <td style="border: 1px solid #cbd5e1; padding: 5px 7px;">${patientMeta}</td>
                            <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 7px; font-weight: 600;">Model Mimarisi</td>
                            <td style="border: 1px solid #cbd5e1; padding: 5px 7px;">ResNet18 + Grad-CAM</td>
                        </tr>
                        <tr>
                            <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 5px 7px; font-weight: 600;">Klinik Ön Not</td>
                            <td colspan="3" style="border: 1px solid #cbd5e1; padding: 5px 7px;">${clinicalNote}</td>
                        </tr>
                    </table>

                    <!-- 3. TESPİT SONUCU ÖZETİ -->
                    <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #0f4c81; padding: 7px 10px; margin-bottom: 10px;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <span style="font-size: 8.5pt; color: #475569; text-transform: uppercase; font-weight: 600;">Yapay Zekâ Sınıflandırma Sonucu:</span>
                                <div style="font-size: 12pt; font-weight: 700; color: #0f4c81; margin-top: 1px;">${predictedClass}</div>
                            </div>
                            <div style="text-align: right;">
                                <span style="font-size: 8.5pt; color: #475569; font-weight: 600;">Model Güven Skoru</span>
                                <div style="font-size: 12pt; font-weight: 700; color: #0f172a; margin-top: 1px;">%${confidenceNum}</div>
                            </div>
                        </div>
                        ${isLowConf ? `
                        <div style="margin-top: 6px; padding-top: 5px; border-top: 1px dashed #f59e0b; color: #92400e; font-size: 8.3pt;">
                            <strong>Uyarı:</strong> ${warningText}
                        </div>
                        ` : ''}
                    </div>

                    <!-- 4. GÖRÜNTÜLEME VE GRAD-CAM BULGULARI -->
                    <div style="margin-bottom: 10px;">
                        <div style="font-size: 9.5pt; font-weight: 700; color: #0f4c81; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-bottom: 6px;">
                            1. Görüntüleme ve Açıklanabilir Yapay Zekâ (Grad-CAM) Bulguları
                        </div>
                        ${visualsHtml}
                        <div style="font-size: 7.8pt; color: #64748b; margin-top: 3px;">
                            * Isı haritasındaki kırmızı ve sarı tonlu bölgeler, derin öğrenme modelinin karar üretirken en yoğun odaklandığı anatomik alanları temsil etmektedir.
                        </div>
                    </div>

                    <!-- 5. KLİNİK ÖN BİLGİLENDİRME -->
                    <div style="margin-bottom: 8px;">
                        <div style="font-size: 9.5pt; font-weight: 700; color: #0f4c81; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-bottom: 6px;">
                            2. Klinik Ön Bilgilendirme: ${medInfo.title}
                        </div>

                        <div style="margin-bottom: 5px;">
                            <strong style="color: #0f172a; font-size: 8.8pt;">• Tanımı ve Yapısı:</strong>
                            <p style="margin: 1px 0 0 10px; font-size: 8.5pt; color: #334155; text-align: left;">${medInfo.definition}</p>
                        </div>

                        <div style="margin-bottom: 5px;">
                            <strong style="color: #0f172a; font-size: 8.8pt;">• Anatomik Konumu:</strong>
                            <p style="margin: 1px 0 0 10px; font-size: 8.5pt; color: #334155; text-align: left;">${medInfo.location}</p>
                        </div>

                        <div style="margin-bottom: 5px;">
                            <strong style="color: #0f172a; font-size: 8.8pt;">• Yaygın Klinik Belirtiler:</strong>
                            <p style="margin: 1px 0 0 10px; font-size: 8.5pt; color: #334155; text-align: left;">${medInfo.symptoms}</p>
                        </div>

                        <div style="margin-bottom: 4px;">
                            <strong style="color: #0f172a; font-size: 8.8pt;">• Önerilen Klinik Yaklaşım:</strong>
                            <p style="margin: 1px 0 0 10px; font-size: 8.5pt; color: #334155; text-align: left;">${medInfo.guidance}</p>
                        </div>
                    </div>

                    <!-- 6. REFERANS VE YASAL UYARI -->
                    <div style="border-top: 1px solid #cbd5e1; padding-top: 5px; margin-top: 6px; font-size: 7.8pt; color: #475569;">
                        <div style="margin-bottom: 2px;"><strong>Referans:</strong> Dünya Sağlık Örgütü (WHO) Merkezi Sinir Sistemi Tümörleri Sınıflandırması temel alınarak bilgilendirme amacıyla hazırlanmıştır.</div>
                        <div style="color: #991b1b;"><strong>Yasal Uyarı:</strong> Bu belge yapay zekâ destekli karar destek sistemi çıktısıdır; kesin tıbbi tanı veya uzman hekim değerlendirmesinin yerine geçmez.</div>
                    </div>

                </div>
            `;

            const opt = {
                margin:       [8, 10, 8, 10],
                filename:     `N3uro_Gecmis_Rapor_${cleanPatientId}_Kayit${item.id || (index + 1)}_${dateSlug}.pdf`,
                image:        { type: "jpeg", quality: 0.98 },
                html2canvas:  { scale: 2, useCORS: true, backgroundColor: "#ffffff", scrollX: 0, scrollY: 0 },
                jsPDF:        { unit: "mm", format: "a4", orientation: "portrait" }
            };

            await html2pdf().set(opt).from(pdfDocumentHtml).save();
        } finally {
            btnElement.innerText = originalBtnText;
            btnElement.disabled = false;
        }
    }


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
        doctorSearchSection.classList.add('hidden');
        patientLockNotice.classList.remove('hidden');
        pageTitle.innerText = "Geçmiş MR Analizlerim ve Kontrol Karşılaştırması";
        pageDesc.innerText = "Adınıza kayıtlı tüm beyin MR tarama geçmişiniz aşağıda kronolojik sırayla listelenmektedir. Detayları görmek veya PDF rapor indirmek için kaydın üzerine tıklayınız.";

        fetchPatientHistory(currentUser.patient_id);
    }

    async function fetchPatientHistory(patientId) {
        if (!patientId) {
            timelineContainer.innerHTML = `<div class="alert-banner">⚠️ Lütfen sorgulamak için bir T.C. Kimlik / Protokol No giriniz.</div>`;
            return;
        }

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
            const confidenceNum = Number((confidenceRaw > 1 ? confidenceRaw : confidenceRaw * 100).toFixed(1));
            const isLowConfidence = item.low_confidence_warning || confidenceNum < 70;
            const procTime = item.islem_suresi_ms ?? item.processing_time_ms;
            const medInfo = getMedicalInfoByClass(predictedClass);

            const itemCard = document.createElement('div');
            itemCard.className = 'timeline-card';

            itemCard.innerHTML = `
                <!-- ÜST ÖZET SATIRI -->
                <div class="timeline-card-summary">
                    <div>
                        <div style="display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.4rem;">
                            <h4 style="margin: 0; color: var(--text-main);">Kayıt #${item.id || (index + 1)}</h4>
                            <span style="font-size: 0.85rem; color: var(--text-muted);">📅 ${dateFormatted}</span>
                        </div>
                        <p style="margin: 0.25rem 0;">
                            Teşhis: <strong style="color: var(--accent);">${predictedClass}</strong> — Güven Skoru: <strong>%${confidenceNum}</strong>
                        </p>
                        <p style="margin: 0.25rem 0; font-size: 0.85rem; color: var(--text-muted);">
                            Klinik Not: ${item.clinical_note || 'Belirtilmedi'}
                        </p>
                    </div>

                    <div class="timeline-card-actions">
                        <span class="detail-toggle-hint">Detayları Gör ▾</span>
                        ${records.length >= 2 ? `
                        <label class="compare-label" style="display: flex; align-items: center; gap: 0.45rem; cursor: pointer; font-size: 0.88rem; color: var(--accent);">
                            <input type="checkbox" class="compare-checkbox" data-index="${index}" style="width: 17px; height: 17px; cursor: pointer;">
                            Karşılaştır
                        </label>
                        ` : ''}
                    </div>
                </div>

                <!-- TIKLANINCA AÇILAN DETAY ÇEKMECESİ -->
                <div class="timeline-details-drawer hidden">
                    ${isLowConfidence ? `
                    <div class="warning-box">
                        ⚠️ <strong>Düşük Güven Skoru Uyarısı:</strong> ${item.warning_message || 'Model tahmin olasılığı %70 eşiğinin altındadır. Radyolojik doğrulama önerilir.'}
                    </div>
                    ` : ''}

                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 0.95rem;">
                        <div class="timeline-meta-pills" style="margin-bottom: 0;">
                            <span class="meta-pill">🆔 Kayıt ID: #${item.id || (index + 1)}</span>
                            <span class="meta-pill">🎯 Sınıf: ${predictedClass}</span>
                            <span class="meta-pill">📊 Güven: %${confidenceNum}</span>
                            ${procTime !== undefined && procTime !== null ? `<span class="meta-pill">⚡ İşlem Süresi: ${Number(procTime).toFixed(1)} ms</span>` : ''}
                        </div>
                        <button type="button" class="btn-secondary btn-record-pdf">📄 PDF Raporu İndir</button>
                    </div>

                    <div class="timeline-details-grid">
                        <div class="timeline-visual-box">
                            <h5>Grad-CAM Odak Haritası (XAI)</h5>
                            ${item.gradcam_url
                                ? `<img src="${item.gradcam_url}" alt="Grad-CAM Isı Haritası">`
                                : `<p style="color: var(--text-muted); font-size: 0.85rem; padding: 2rem 0;">Bu kayıt için Grad-CAM görseli bulunmuyor.</p>`}
                            <small style="display: block; margin-top: 0.5rem; color: var(--text-muted); font-size: 0.76rem;">
                                Kırmızı/sarı bölgeler modelin karar verirken en yoğun odaklandığı alanları gösterir.
                            </small>
                        </div>

                        <div class="medical-details" style="margin-top: 0;">
                            <span class="med-title-badge">📋 ${medInfo.title}</span>
                            <div class="med-item">
                                <strong>📝 Hekim / Hasta Klinik Notu</strong>
                                ${item.clinical_note || 'Bu analiz için klinik not girilmemiş.'}
                            </div>
                            <div class="med-item">
                                <strong>🔬 Tanımı ve Yapısı</strong>
                                ${medInfo.definition}
                            </div>
                            <div class="med-item">
                                <strong>📍 Anatomik Konumu</strong>
                                ${medInfo.location}
                            </div>
                            <div class="med-item">
                                <strong>🩺 Yaygın Klinik Belirtiler</strong>
                                ${medInfo.symptoms}
                            </div>
                            <div class="med-item">
                                <strong>🏥 Önerilen Klinik Yaklaşım</strong>
                                ${medInfo.guidance}
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const drawer = itemCard.querySelector('.timeline-details-drawer');
            const toggleHint = itemCard.querySelector('.detail-toggle-hint');
            const btnRecordPdf = itemCard.querySelector('.btn-record-pdf');

            btnRecordPdf.addEventListener('click', (e) => {
                e.stopPropagation();
                downloadHistoryRecordPdf(item, index, btnRecordPdf);
            });

            itemCard.addEventListener('click', (e) => {
                if (e.target.closest('.compare-label')) return;

                const isHidden = drawer.classList.contains('hidden');
                if (isHidden) {
                    drawer.classList.remove('hidden');
                    itemCard.classList.add('expanded');
                    toggleHint.innerText = 'Gizle ▴';
                } else {
                    drawer.classList.add('hidden');
                    itemCard.classList.remove('expanded');
                    toggleHint.innerText = 'Detayları Gör ▾';
                }
            });

            drawer.addEventListener('click', (e) => {
                e.stopPropagation();
            });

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