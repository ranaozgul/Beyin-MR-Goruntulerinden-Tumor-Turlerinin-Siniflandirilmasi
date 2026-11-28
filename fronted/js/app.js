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

    let selectedFile = null;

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

        // Form Doğrulama: Protokol No ve Ad Soyad Zorunlu
        if (!patientId || !patientName) {
            showError("Analize başlamadan önce 'Hasta Protokol No' ve 'Hasta Adı Soyadı' alanlarını doldurmalısınız.");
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

            // Hasta Künyesini Rapor Kartına İşleme
            analysisDate.innerText = new Date().toLocaleString('tr-TR');
            repPatientId.innerText = patientId;
            repPatientName.innerText = patientName;
            repPatientMeta.innerText = `${patientAge ? patientAge + ' Yaş' : 'Yaş Belirtilmedi'} / ${patientGender}`;
            repClinicalNote.innerText = clinicalNote || "Klinik not girilmedi.";

            // Görseller ve Model Çıktıları
            displayOriginal.src = rawImagePreview.src;
            displayGradcam.src = data.gradcam_url || rawImagePreview.src;

            predictedClass.innerText = data.tahmin;
            confidenceScore.innerText = `%${(data.guven_orani * 100).toFixed(1)}`;
            processingTime.innerText = data.islem_suresi_ms !== undefined
                ? `${Number(data.islem_suresi_ms).toFixed(1)} ms`
                : '-';

            // Düşük Güven Skoru (Edge-Case) Uyarısı Kontrolü
            if (data.low_confidence_warning || data.guven_orani < 0.70) {
                if (data.warning_message) {
                    lowConfidenceBanner.innerHTML = `⚠️ <strong>Uzman Değerlendirmesi Uyarısı:</strong> ${data.warning_message}`;
                }
                lowConfidenceBanner.classList.remove('hidden');
            } else {
                lowConfidenceBanner.classList.add('hidden');
            }

            // Tümör Türüne Göre Tıbbi Bilgilendirme
            if (data.tahmin === "Glioma") {
                medicalInfoText.innerText = "Glioma, beyin ve omurilikteki glial hücrelerden kaynaklanan bir tümör türüdür. Kesin değerlendirme ve tedavi planı için beyin cerrahisi veya nöroloji uzmanına başvurulmalıdır.";
            } else if (data.tahmin === "Meningioma") {
                medicalInfoText.innerText = "Meningioma, beyni ve omuriliği çevreleyen zarlardan (meninks) gelişen ve çoğunlukla iyi huylu seyreden bir tümör türüdür. Uzman hekim takibi gerektirir.";
            } else if (data.tahmin === "Pituitary") {
                medicalInfoText.innerText = "Pituitary (Hipofiz) tümörü, beyin tabanındaki hipofiz bezinde gelişen ve hormonal dengesizliklere yol açabilen bir kitledir. Endokrinoloji ve beyin cerrahisi değerlendirmesi önerilir.";
            } else {
                medicalInfoText.innerText = "Model değerlendirmesine göre görüntüde tümör bulgusuna rastlanmamıştır. Klinik şikayetleriniz varsa uzman hekim muayenesi önerilir.";
            }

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

    // 3. Hasta Bilgili PDF Raporu İndirme (FR-6)
    btnDownloadPdf.addEventListener('click', () => {
        const cleanPatientId = (patientIdInput.value.trim() || 'Hasta').replace(/[^a-zA-Z0-9_-]/g, '_');
        const tarihDamgasi = new Date().toISOString().slice(0, 10);
        const opt = {
            margin:       0.35,
            filename:     `N3uro_Rapor_${cleanPatientId}_${tarihDamgasi}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: 'a4', orientation: 'portrait' }
        };
        html2pdf().set(opt).from(reportContent).save();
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