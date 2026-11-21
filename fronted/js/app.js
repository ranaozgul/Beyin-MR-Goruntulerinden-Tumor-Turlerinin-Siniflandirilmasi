document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('drop-zone');
    const imageInput = document.getElementById('image-input');
    const previewContainer = document.getElementById('preview-container');
    const rawImagePreview = document.getElementById('raw-image-preview');
    const btnAnalyze = document.getElementById('btn-analyze');
    const errorBanner = document.getElementById('error-banner');
    const reportContent = document.getElementById('report-content');
    
    const analysisDate = document.getElementById('analysis-date');
    const displayOriginal = document.getElementById('display-original');
    const displayGradcam = document.getElementById('display-gradcam');
    const predictedClass = document.getElementById('predicted-class');
    const confidenceScore = document.getElementById('confidence-score');
    const processingTime = document.getElementById('processing-time');
    const medicalInfoText = document.getElementById('medical-info-text');
    const btnDownloadPdf = document.getElementById('btn-download-pdf');

    let selectedFile = null;

    // 1. Görsel Seçimi ve Buton Sıfırlama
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

    // 2. Backend API İsteği ve HTTP 400 Hata Yönetimi
    btnAnalyze.addEventListener('click', async () => {
        if (!selectedFile) return;

        const formData = new FormData();
        formData.append('file', selectedFile);

        btnAnalyze.innerText = "⏳ Yapay Zekâ Analiz Ediyor...";
        btnAnalyze.disabled = true;
        errorBanner.classList.add('hidden');

        try {
            const response = await fetch('http://127.0.0.1:8000/predict', {
                method: 'POST',
                body: formData
            });
            
            // HTTP 400 (Geçersiz MR) ve diğer sunucu hatalarını yakalama
            if (!response.ok) {
                let errorMessage = "Yüklenen görüntü analiz için uygun değil.";
                try {
                    const errorData = await response.json();
                    if (errorData.detail) {
                        errorMessage = errorData.detail;
                    }
                } catch (parseError) {
                    errorMessage = `Sunucu hatası oluştu (Kod: ${response.status})`;
                }

                // Önceki analiz kartını gizle ve backend hata mesajını göster
                reportContent.classList.add('hidden');
                showError(errorMessage);

                btnAnalyze.innerText = "🚀 Analizi Başlat";
                btnAnalyze.disabled = false;
                btnAnalyze.classList.remove('btn-success');
                return;
            }
            
            // HTTP 200 Başarılı Yanıt
            const data = await response.json();

            // Analiz tarihini ve görselleri güncelle
            analysisDate.innerText = new Date().toLocaleString('tr-TR');
            displayOriginal.src = rawImagePreview.src;
            displayGradcam.src = data.gradcam_url || rawImagePreview.src;
            
            // Tahmin, Güven Oranı ve İşlem Süresi (islem_suresi_ms)
            predictedClass.innerText = data.tahmin;
            confidenceScore.innerText = `%${(data.guven_orani * 100).toFixed(1)}`;
            processingTime.innerText = data.islem_suresi_ms !== undefined 
                ? `${Number(data.islem_suresi_ms).toFixed(1)} ms` 
                : '-';
            
            // Tümör türüne göre tıbbi bilgilendirme (FR-5)
            if (data.tahmin === "Glioma") {
                medicalInfoText.innerText = "Glioma, beyin ve omurilikteki glial hücrelerden kaynaklanan bir tümör türüdür. Kesin değerlendirme ve tedavi planı için beyin cerrahisi veya nöroloji uzmanına başvurulmalıdır.";
            } else if (data.tahmin === "Meningioma") {
                medicalInfoText.innerText = "Meningioma, beyni ve omuriliği çevreleyen zarlardan (meninks) gelişen ve çoğunlukla iyi huylu seyreden bir tümör türüdür. Uzman hekim takibi gerektirir.";
            } else if (data.tahmin === "Pituitary") {
                medicalInfoText.innerText = "Pituitary (Hipofiz) tümörü, beyin tabanındaki hipofiz bezinde gelişen ve hormonal dengesizliklere yol açabilen bir kitledir. Endokrinoloji ve beyin cerrahisi değerlendirmesi önerilir.";
            } else {
                medicalInfoText.innerText = "Model değerlendirmesine göre görüntüde tümör bulgusuna rastlanmamıştır. Klinik şikayetleriniz varsa uzman hekim muayenesi önerilir.";
            }
            
            // Sonuç kartını görünür yap
            reportContent.classList.remove('hidden');

            btnAnalyze.innerText = "🔄 Yeniden Analiz Et";
            btnAnalyze.disabled = false;
            btnAnalyze.classList.add('btn-success');

        } catch (error) {
            reportContent.classList.add('hidden');
            showError("Backend API ile bağlantı kurulamadı. Sunucunun (127.0.0.1:8000) çalıştığından emin olun.");
            btnAnalyze.innerText = "🚀 Analizi Başlat";
            btnAnalyze.disabled = false;
            btnAnalyze.classList.remove('btn-success');
        }
    });

    // 3. PDF Raporu Oluşturma (FR-6)
    btnDownloadPdf.addEventListener('click', () => {
        const tarihDamgasi = new Date().toISOString().slice(0, 10);
        const opt = {
            margin:       0.4,
            filename:     `N3uro_MR_Analiz_Raporu_${tarihDamgasi}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: 'a4', orientation: 'portrait' }
        };
        html2pdf().set(opt).from(reportContent).save();
    });

    function showError(message) {
        errorBanner.innerText = `⚠️ ${message}`;
        errorBanner.classList.remove('hidden');
    }
});