document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('drop-zone');
    const imageInput = document.getElementById('image-input');
    const previewContainer = document.getElementById('preview-container');
    const rawImagePreview = document.getElementById('raw-image-preview');
    const btnAnalyze = document.getElementById('btn-analyze');
    const errorBanner = document.getElementById('error-banner');
    const reportContent = document.getElementById('report-content');
    const lowConfidenceBanner = document.getElementById('low-confidence-banner');

    // Hasta Bilgi Alanları
    const patientIdInput = document.getElementById('patient-id');
    const patientNameInput = document.getElementById('patient-name');
    const patientAgeInput = document.getElementById('patient-age');
    const patientGenderInput = document.getElementById('patient-gender');
    const clinicalNoteInput = document.getElementById('clinical-note');

    // Rapor Alanları
    const analysisDate = document.getElementById('analysis-date');
    const repPatientId = document.getElementById('rep-patient-id');
    const repPatientName = document.getElementById('rep-patient-name');
    const repPatientMeta = document.getElementById('rep-patient-meta');
    const repClinicalNote = document.getElementById('rep-clinical-note');
    const displayOriginal = document.getElementById('display-original');
    const displayGradcam = document.getElementById('display-gradcam');
    const predictedClass = document.getElementById('predicted-class');
    const confidenceScore = document.getElementById('confidence-score');
    const processingTime = document.getElementById('processing-time');
    const medicalInfoText = document.getElementById('medical-info-text');
    const btnDownloadPdf = document.getElementById('btn-download-pdf');

    // Sınıf Bazlı Detaylı Tıbbi Bilgilendirme Kataloğu (FR-5)
    const MEDICAL_INFO_CATALOG = {
        Glioma: {
            title: "Glioma (Glial Hücre Kaynaklı Beyin Tümörü)",
            definition: "Beyin ve omurilikteki sinir hücrelerini (nöronları) destekleyen, besleyen ve koruyan glial hücrelerden (astrosit, oligodendrosit veya ependimal hücreler) köken alan birincil merkezi sinir sistemi tümörüdür. Düşük dereceli (yavaş büyüyen) veya yüksek dereceli (hızlı ilerleyen ve çevre dokuya yayılım gösterebilen) alt tipleri bulunur.",
            location: "Çoğunlukla beyin yarım kürelerinde (frontal, temporal, parietal ve oksipital loblar) yerleşim gösterir; daha nadir olarak beyin sapı, beyincik ve optik sinir yollarında da görülebilir.",
            symptoms: "Tümörün yerleştiği beyin bölgesine ve kafa içi basınç artışına bağlı olarak; sabahları şiddetlenen baş ağrısı, epileptik nöbetler, bulantı-kusma, kol veya bacakta güçsüzlük/uyuşma, konuşma güçlüğü, hafıza veya kişilik değişiklikleri ve denge kaybı yaygın belirtiler arasındadır.",
            guidance: "Kesin dereceleme (biyopsi/patoloji), kontrastlı ileri MR görüntüleme ve cerrahi/onkolojik tedavi planlaması için Beyin ve Sinir Cerrahisi ile Nöroloji uzmanlarının değerlendirmesi gereklidir."
        },
        Meningioma: {
            title: "Meningioma (Beyin Zarı Kaynaklı Tümör)",
            definition: "Beyni ve omuriliği dıştan saran koruyucu zar katmanlarından (meninksler, özellikle araknoid hücreler) gelişen tümör türüdür. Büyük çoğunluğu iyi huylu (benign, WHO Derece I) ve yavaş büyüme eğilimindedir; beyin dokusunun içinden değil dışından büyüyerek komşu dokulara bası yapar.",
            location: "Kafatası iç yüzeyi ile beyin yüzeyi arasındaki meninks zarlarında (parasagittal bölge, serebral konveksite, kafa tabanı, sfenoid kanat veya olfaktor oluk çevresi) konumlanır.",
            symptoms: "Yavaş büyüdüğü için erken dönemde belirti vermeyebilir. Kitle büyüyüp beyin dokusuna veya kafa sinirlerine baskı yaptığında; giderek artan baş ağrısı, görme bulanıklığı veya çift görme, işitme kaybı/kulak çınlaması, koku alma duyusunda azalma, odaklanma güçlüğü ve uzuvlarda kuvvetsizlik görülebilir.",
            guidance: "Tümörün boyutuna ve bası derecesine göre düzenli radyolojik takip veya mikrocerrahi/radyocerrahi seçenekleri için Beyin ve Sinir Cerrahisi uzmanına başvurulmalıdır."
        },
        Pituitary: {
            title: "Pituitary Adenoma (Hipofiz Bezi Tümörü)",
            definition: "Beynin alt kısmında yer alan ve vücudun hormonal dengesini yöneten hipofiz bezindeki (pituitary gland) hücrelerin kontrolsüz çoğalmasıyla oluşan kitledir. Büyük oranda iyi huylu (adenom) seyreder; hormon salgılayan (fonksiyonel) veya hormon salgılamayan (non-fonksiyonel) tipleri vardır.",
            location: "Beyin tabanında, burun boşluğunun hemen arkasında yer alan 'sella turcica' (Türk eyeri) adlı kemik yuvadaki hipofiz bezinde oluşur ve hemen üzerindeki görme siniri çaprazına (optik kiazma) komşudur.",
            symptoms: "Görme sinirine bası yapması durumunda özellikle yan görüş alanlarında daralma (bitemporal hemianopsi) ve baş ağrısı görülür. Hormon dengesizliğine bağlı olarak ise açıklanamayan kilo değişimleri, aşırı yorgunluk, adet düzensizliği, süt gelmesi (galaktore), el-ayaklarda büyüme veya stres/tiroid hormonu bozuklukları ortaya çıkabilir.",
            guidance: "Detaylı kan hormon panelleri ve görme alanı muayenesi ile birlikte Endokrinoloji ve Beyin ve Sinir Cerrahisi uzmanlarının ortak değerlendirmesi önerilir."
        },
        NoTumor: {
            title: "Tümör Bulgusu Saptanmadı (Normal / Sağlıklı MR Kesiti)",
            definition: "Yapay zekâ modelinin mevcut MR kesiti üzerinde yaptığı değerlendirmede; Glioma, Meningioma veya Hipofiz tümörü sınıflarına ait belirgin bir kitle ya da patolojik odak bulgusuna rastlanmamıştır.",
            location: "İncelenen beyin parankimi, ventriküler sistem ve çevre zar yapıları modelin eğitim verisindeki normal anatomik dağılımla uyumlu görünmektedir.",
            symptoms: "Görüntüde kitle bulgusu saptanmamış olsa da; şiddetli baş ağrısı, baş dönmesi, görme bozukluğu veya nörolojik şikayetler yalnızca tümörlerden değil, damarsal, migrenöz veya farklı nörolojik nedenlerden kaynaklanabilir.",
            guidance: "Bu sonuç yalnızca yüklenen tek bir 2D MR kesiti için ön tarama niteliğindedir. Klinik şikayetleriniz devam ediyorsa tüm MR serilerinin (T1, T2, FLAIR, kontrastlı kesitler) Radyoloji ve Nöroloji uzmanı tarafından incelenmesi gerekir."
        }
    };

    let selectedFile = null;
    let lastReportSnapshot = null;

    // 1. Görsel Seçimi
    dropZone.addEventListener('click', () => imageInput.click());

    imageInput.addEventListener('change', (e) => {
        handleFileSelect(e.target.files[0]);
    });

    function handleFileSelect(file) {
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            reportContent.classList.add('hidden');
            showError("Lütfen geçerli bir görsel dosyası (PNG, JPG, JPEG) seçin.");
            return;
        }

        selectedFile = file;
        errorBanner.classList.add('hidden');

        const reader = new FileReader();
        reader.onload = (e) => {
            rawImagePreview.src = e.target.result;
            previewContainer.classList.remove('hidden');

            btnAnalyze.innerText = "🚀 Analizi Başlat";
            btnAnalyze.disabled = false;
            btnAnalyze.classList.remove('btn-success');
        };
        reader.readAsDataURL(file);
    }

    // 2. Hasta Bilgisi Doğrulama ve Backend API İsteği
    btnAnalyze.addEventListener('click', async () => {
        const patientId = patientIdInput.value.trim();
        const patientName = patientNameInput.value.trim();
        const patientAge = patientAgeInput.value.trim();
        const patientGender = patientGenderInput.value;
        const clinicalNote = clinicalNoteInput.value.trim();

        if (!patientId || !patientName) {
            showError("Analize başlamadan önce 'T.C. Kimlik / Protokol No' ve 'Hasta Adı Soyadı' alanlarını doldurmalısınız.");
            return;
        }

        if (!selectedFile) {
            showError("Lütfen analiz edilecek beyin MR görüntüsünü yükleyin.");
            return;
        }

        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('patient_id', patientId);
        formData.append('patient_name', patientName);
        if (patientAge) formData.append('patient_age', patientAge);
        formData.append('patient_gender', patientGender);
        formData.append('clinical_note', clinicalNote || "Belirtilmedi");

        btnAnalyze.innerText = "⏳ Yapay Zekâ Analiz Ediyor...";
        btnAnalyze.disabled = true;
        errorBanner.classList.add('hidden');

        try {
            const response = await fetch('http://127.0.0.1:8000/predict', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                let errorMessage = "Yüklenen görüntü analiz için uygun değil.";
                try {
                    const errorData = await response.json();
                    if (errorData.detail) errorMessage = errorData.detail;
                } catch (parseError) {
                    errorMessage = `Sunucu hatası oluştu (Kod: ${response.status})`;
                }

                reportContent.classList.add('hidden');
                showError(errorMessage);
                resetAnalyzeButton();
                return;
            }

            const data = await response.json();

            const formattedDate = new Date().toLocaleString('tr-TR');
            const formattedMeta = `${patientAge ? patientAge + ' Yaş' : 'Yaş Belirtilmedi'} / ${patientGender}`;
            const formattedNote = clinicalNote || "Klinik not girilmedi.";
            const formattedConf = `%${(data.guven_orani * 100).toFixed(1)}`;
            const formattedProcTime = data.islem_suresi_ms !== undefined
                ? `${Number(data.islem_suresi_ms).toFixed(1)} ms`
                : '-';

            // Hasta Künyesini Rapor Kartına İşleme
            analysisDate.innerText = formattedDate;
            repPatientId.innerText = patientId;
            repPatientName.innerText = patientName;
            repPatientMeta.innerText = formattedMeta;
            repClinicalNote.innerText = formattedNote;

            // Görseller ve Model Çıktıları
            displayOriginal.src = rawImagePreview.src;
            displayGradcam.src = data.gradcam_url || rawImagePreview.src;

            predictedClass.innerText = data.tahmin;
            confidenceScore.innerText = formattedConf;
            processingTime.innerText = formattedProcTime;

            // Düşük Güven Skoru (Edge-Case) Uyarısı Kontrolü
            const isLowConf = Boolean(data.low_confidence_warning || data.guven_orani < 0.70);
            const warningText = data.warning_message || "Model tahmin olasılığı eşik değerin (%70) altındadır. Meningeal sınır veya anatomik geçiş nedeniyle radyolojik doğrulama önerilir.";

            if (isLowConf) {
                lowConfidenceBanner.innerHTML = `⚠️ <strong>Uzman Değerlendirmesi Uyarısı:</strong> ${warningText}`;
                lowConfidenceBanner.classList.remove('hidden');
            } else {
                lowConfidenceBanner.classList.add('hidden');
            }

            // Tümör Türüne Göre Detaylı Tıbbi Bilgilendirme Kartı Oluşturma
            const normalizedClass = (data.tahmin || "").toLowerCase().replace(/[\s_-]/g, "");
            let infoKey = "NoTumor";
            if (normalizedClass.includes("glioma")) infoKey = "Glioma";
            else if (normalizedClass.includes("meningioma")) infoKey = "Meningioma";
            else if (normalizedClass.includes("pituitary")) infoKey = "Pituitary";

            const info = MEDICAL_INFO_CATALOG[infoKey];
            medicalInfoText.innerHTML = `
                <span class="med-title-badge">📋 ${info.title}</span>
                <div class="med-item">
                    <strong>🔬 Tanımı ve Yapısı</strong>
                    ${info.definition}
                </div>
                <div class="med-item">
                    <strong>📍 Anatomik Konumu (Nerede Oluşur?)</strong>
                    ${info.location}
                </div>
                <div class="med-item">
                    <strong>🩺 Yaygın Klinik Belirtiler</strong>
                    ${info.symptoms}
                </div>
                <div class="med-item">
                    <strong>🏥 Önerilen Klinik Yaklaşım</strong>
                    ${info.guidance}
                </div>
            `;

            // Temiz Belge Formatında PDF Üretimi İçin Verileri Sakla
            lastReportSnapshot = {
                date: formattedDate,
                patientId,
                patientName,
                patientMeta: formattedMeta,
                clinicalNote: formattedNote,
                predictedClass: data.tahmin,
                confidenceScore: formattedConf,
                processingTime: formattedProcTime,
                isLowConf,
                warningText,
                info
            };

            reportContent.classList.remove('hidden');
            btnAnalyze.innerText = "🔄 Yeniden Analiz Et";
            btnAnalyze.disabled = false;
            btnAnalyze.classList.add('btn-success');

        } catch (error) {
            reportContent.classList.add('hidden');
            showError("Backend API ile bağlantı kurulamadı. Sunucunun (127.0.0.1:8000) çalıştığından emin olun.");
            resetAnalyzeButton();
        }
    });

    // Görseli PDF içinde kaybolmaması için güvenli Base64 formatına çeviren yardımcı fonksiyon
    function imageElementToDataURL(imgEl) {
        try {
            if (!imgEl || !imgEl.src) return "";
            if (imgEl.src.startsWith("data:")) return imgEl.src;
            const canvas = document.createElement("canvas");
            canvas.width = imgEl.naturalWidth || 256;
            canvas.height = imgEl.naturalHeight || 256;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(imgEl, 0, 0);
            return canvas.toDataURL("image/jpeg", 0.95);
        } catch (e) {
            return imgEl ? imgEl.src : "";
        }
    }

    // 3. Metin Tabanlı, Sayfa Geçişi Düzenli Resmi A4 PDF Raporu İndirme (FR-6)
    btnDownloadPdf.addEventListener('click', () => {
        if (!lastReportSnapshot) return;

        const r = lastReportSnapshot;
        const originalDataUrl = imageElementToDataURL(displayOriginal);
        const gradcamDataUrl = imageElementToDataURL(displayGradcam);
        const cleanPatientId = (r.patientId || 'Hasta').replace(/[^a-zA-Z0-9_-]/g, '_');
        const tarihDamgasi = new Date().toISOString().slice(0, 10);

        const pdfDocumentHtml = `
            <div style="width: 182mm; max-width: 100%; box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background: #ffffff; padding: 4px 8px; line-height: 1.38; font-size: 9.5pt;">
                
                <!-- 1. KURUMSAL BAŞLIK -->
                <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f4c81; padding-bottom: 8px; margin-bottom: 12px; page-break-inside: avoid;">
                    <div>
                        <div style="font-size: 16pt; font-weight: 700; color: #0f4c81; letter-spacing: 0.3px;">N3uro AI</div>
                        <div style="font-size: 10pt; font-weight: 600; color: #334155;">Beyin MR Tümör Sınıflandırma ve XAI Ön Değerlendirme Raporu</div>
                    </div>
                    <div style="text-align: right; font-size: 8.5pt; color: #475569;">
                        <div><strong>Rapor Tarihi:</strong> ${r.date}</div>
                        <div><strong>İşlem Süresi:</strong> ${r.processingTime}</div>
                    </div>
                </div>

                <!-- 2. HASTA BİLGİLERİ TABLOSU -->
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9.2pt; page-break-inside: avoid;">
                    <tr>
                        <td style="width: 22%; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 600;">T.C. / Protokol No</td>
                        <td style="width: 28%; border: 1px solid #cbd5e1; padding: 6px 8px;">${r.patientId}</td>
                        <td style="width: 22%; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 600;">Hasta Adı Soyadı</td>
                        <td style="width: 28%; border: 1px solid #cbd5e1; padding: 6px 8px;">${r.patientName}</td>
                    </tr>
                    <tr>
                        <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 600;">Yaş / Cinsiyet</td>
                        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">${r.patientMeta}</td>
                        <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 600;">Model Mimarisi</td>
                        <td style="border: 1px solid #cbd5e1; padding: 6px 8px;">ResNet18 + Grad-CAM</td>
                    </tr>
                    <tr>
                        <td style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 600;">Klinik Ön Not</td>
                        <td colspan="3" style="border: 1px solid #cbd5e1; padding: 6px 8px;">${r.clinicalNote}</td>
                    </tr>
                </table>

                <!-- 3. TESPİT SONUCU ÖZETİ -->
                <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #0f4c81; padding: 8px 12px; margin-bottom: 12px; page-break-inside: avoid;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <span style="font-size: 9pt; color: #475569; text-transform: uppercase; font-weight: 600;">Yapay Zekâ Sınıflandırma Sonucu:</span>
                            <div style="font-size: 13pt; font-weight: 700; color: #0f4c81; margin-top: 2px;">${r.predictedClass}</div>
                        </div>
                        <div style="text-align: right;">
                            <span style="font-size: 9pt; color: #475569; font-weight: 600;">Model Güven Skoru</span>
                            <div style="font-size: 13pt; font-weight: 700; color: #0f172a; margin-top: 2px;">${r.confidenceScore}</div>
                        </div>
                    </div>
                    ${r.isLowConf ? `
                    <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed #f59e0b; color: #92400e; font-size: 8.8pt;">
                        <strong>Uyarı:</strong> ${r.warningText}
                    </div>
                    ` : ''}
                </div>

                <!-- 4. GÖRÜNTÜLEME VE GRAD-CAM BULGULARI -->
                <div style="margin-bottom: 12px; page-break-inside: avoid;">
                    <div style="font-size: 10pt; font-weight: 700; color: #0f4c81; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin-bottom: 8px;">
                        1. Görüntüleme ve Açıklanabilir Yapay Zekâ (Grad-CAM) Bulguları
                    </div>
                    <table style="width: 100%; border-collapse: collapse; text-align: center;">
                        <tr>
                            <td style="width: 50%; border: 1px solid #cbd5e1; padding: 8px; background: #ffffff;">
                                <div style="font-size: 8.8pt; font-weight: 600; color: #334155; margin-bottom: 5px;">Orijinal Beyin MR Kesiti</div>
                                <img src="${originalDataUrl}" style="width: 170px; height: 170px; object-fit: contain; border: 1px solid #e2e8f0;" />
                            </td>
                            <td style="width: 50%; border: 1px solid #cbd5e1; padding: 8px; background: #ffffff;">
                                <div style="font-size: 8.8pt; font-weight: 600; color: #334155; margin-bottom: 5px;">Grad-CAM Odak Isı Haritası (XAI)</div>
                                <img src="${gradcamDataUrl}" style="width: 170px; height: 170px; object-fit: contain; border: 1px solid #e2e8f0;" />
                            </td>
                        </tr>
                    </table>
                    <div style="font-size: 8pt; color: #64748b; margin-top: 4px;">
                        * Isı haritasındaki kırmızı ve sarı tonlu bölgeler, derin öğrenme modelinin karar üretirken en yoğun odaklandığı anatomik alanları temsil etmektedir.
                    </div>
                </div>

                <!-- 5. KLİNİK ÖN BİLGİLENDİRME (METİN BÖLÜMÜ) -->
                <div style="margin-bottom: 10px;">
                    <div style="font-size: 10pt; font-weight: 700; color: #0f4c81; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin-bottom: 8px; page-break-after: avoid;">
                        2. Klinik Ön Bilgilendirme: ${r.info.title}
                    </div>

                    <div style="margin-bottom: 7px; page-break-inside: avoid;">
                        <strong style="color: #0f172a; font-size: 9.2pt;">• Tanımı ve Yapısı:</strong>
                        <p style="margin: 2px 0 0 10px; font-size: 9pt; color: #334155; text-align: justify;">${r.info.definition}</p>
                    </div>

                    <div style="margin-bottom: 7px; page-break-inside: avoid;">
                        <strong style="color: #0f172a; font-size: 9.2pt;">• Anatomik Konumu:</strong>
                        <p style="margin: 2px 0 0 10px; font-size: 9pt; color: #334155; text-align: justify;">${r.info.location}</p>
                    </div>

                    <div style="margin-bottom: 7px; page-break-inside: avoid;">
                        <strong style="color: #0f172a; font-size: 9.2pt;">• Yaygın Klinik Belirtiler:</strong>
                        <p style="margin: 2px 0 0 10px; font-size: 9pt; color: #334155; text-align: justify;">${r.info.symptoms}</p>
                    </div>

                    <div style="margin-bottom: 6px; page-break-inside: avoid;">
                        <strong style="color: #0f172a; font-size: 9.2pt;">• Önerilen Klinik Yaklaşım:</strong>
                        <p style="margin: 2px 0 0 10px; font-size: 9pt; color: #334155; text-align: justify;">${r.info.guidance}</p>
                    </div>
                </div>

                <!-- 6. REFERANS VE YASAL UYARI -->
                <div style="border-top: 1px solid #cbd5e1; padding-top: 7px; margin-top: 8px; font-size: 8pt; color: #475569; page-break-inside: avoid;">
                    <div style="margin-bottom: 3px;"><strong>Referans:</strong> Dünya Sağlık Örgütü (WHO) Merkezi Sinir Sistemi Tümörleri Sınıflandırması temel alınarak bilgilendirme amacıyla hazırlanmıştır.</div>
                    <div style="color: #991b1b;"><strong>Yasal Uyarı:</strong> Bu belge yapay zekâ destekli karar destek sistemi çıktısıdır; kesin tıbbi tanı veya uzman hekim değerlendirmesinin yerine geçmez.</div>
                </div>

            </div>
        `;

        const opt = {
            margin:       [8, 10, 8, 10],
            filename:     `N3uro_Rapor_${cleanPatientId}_${tarihDamgasi}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0, windowWidth: 794 },
            jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };


        html2pdf().set(opt).from(pdfDocumentHtml).save();
    });

    function resetAnalyzeButton() {
        btnAnalyze.innerText = "🚀 Analizi Başlat";
        btnAnalyze.disabled = false;
        btnAnalyze.classList.remove('btn-success');
    }

    function showError(message) {
        errorBanner.innerText = `⚠️ ${message}`;
        errorBanner.classList.remove('hidden');
    }
});