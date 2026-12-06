# 🧠 N3uro

### Explainable AI Powered Brain MRI Tumor Classification System

<p align="center">
  **Beyin MR Görüntülerinden Derin Öğrenme ile Tümör Sınıflandırılması**
  <br/>
  Fırat Üniversitesi · Bilgisayar Mühendisliği · Tasarım Dersi Projesi
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/PyTorch-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Deep%20Learning-ResNet18-7B61FF?style=flat-square" />
  <img src="https://img.shields.io/badge/XAI-Grad--CAM-00BFA6?style=flat-square" />
  <img src="https://img.shields.io/badge/Status-Academic%20Project-8A63D2?style=flat-square" />
</p>

---

## 🌌 Proje Hakkında

**N3uro**, beyin MR görüntülerini derin öğrenme yöntemleriyle analiz ederek tümör sınıflandırması gerçekleştiren ve modelin karar mekanizmasını Grad-CAM ısı haritalarıyla görselleştiren web tabanlı bir karar destek sistemidir.

Proje, yalnızca sınıflandırma sonucu üretmeyi değil, aynı zamanda modelin tahmininde etkili olan görüntü bölgelerini görünür hâle getirmeyi amaçlayan **Açıklanabilir Yapay Zekâ (Explainable AI - XAI)** yaklaşımını temel alır.

Transfer Learning yöntemiyle eğitilmiş ResNet18 mimarisi kullanılarak dört farklı sınıfta sınıflandırma gerçekleştirilir. FastAPI tabanlı backend, web arayüzü ve Supabase veritabanı entegrasyonu sayesinde analiz sonuçları kaydedilir, hasta geçmişi takip edilir ve farklı tarihlerdeki görüntüler karşılaştırılabilir.

> **Our Goal:** Making deep learning predictions more interpretable through visual explanations.

## 🎯 Projenin Temel Hedefleri

| Hedef | Açıklama |
|---|---|
| 🧠 Akıllı Sınıflandırma | Beyin MR görüntülerinden tümör türlerini belirlemek |
| 🔬 Transfer Learning | Önceden eğitilmiş CNN mimarilerinden yararlanmak |
| 🔥 Explainable AI | Grad-CAM ile modelin dikkat bölgelerini göstermek |
| 🏥 Hasta Takibi | Hastaların analiz geçmişlerini kronolojik olarak incelemek |
| 📊 Karşılaştırmalı Analiz | Farklı tarihlerdeki MR ve ısı haritalarını karşılaştırmak |
| 📄 Raporlama | Analiz sonuçlarını PDF formatında sunmak |

---

## 🚀 Sistem Özellikleri

### 01 · 🖼️ MRI Image Processing

- OpenCV ve NumPy ile görüntü ön işleme.
- Model giriş boyutuna uygun yeniden boyutlandırma.
- Görüntü renk ve doku kontrolleri.
- En-boy oranı ve merkez bölge yoğunluğu doğrulaması.
- MR dışı ve ekran görüntüsü niteliğindeki geçersiz girdilerin reddedilmesi.
- Geçersiz görüntüler için HTTP 400 yanıtı.

### 02 · 🧠 Deep Learning Classification

Projede Transfer Learning yaklaşımıyla eğitilmiş **ResNet18** mimarisi kullanılmaktadır.

Modelin sınıflandırdığı dört kategori:

| Sınıf | Açıklama |
|---|---|
| Glioma | Gliom tümörü |
| Meningioma | Menenjiyom |
| No Tumor | Tümör bulunmayan görüntü |
| Pituitary | Hipofiz tümörü |

Model ağırlıkları `model.pth` dosyasında saklanmaktadır.

### 03 · 🔥 Explainable AI - Grad-CAM

Grad-CAM, modelin tahmininde etkili olan görüntü bölgelerini ısı haritası biçiminde görselleştirir.

- Tahmin üzerinde etkili olan bölgelerin belirlenmesi.
- Isı haritasının orijinal MR görüntüsüyle birleştirilmesi.
- Sınıflandırma sonucunun görsel olarak yorumlanması.
- Analiz sonuçlarıyla birlikte Grad-CAM çıktılarının saklanması.
- Farklı tarihli ısı haritalarının karşılaştırılması.

### 04 · 👨‍⚕️ Role-Based Access Control

Sistemde iki farklı kullanıcı rolü bulunmaktadır.

**Yetkili Hekim**

- Hekim hesabıyla giriş yapma.
- Hasta kayıtlarını oluşturma ve yönetme.
- MR görüntülerini analiz etme.
- Hasta analiz geçmişini görüntüleme.
- Tarihsel analizleri karşılaştırma.

**Hasta**

- Hasta hesabıyla giriş yapma.
- Kendisine ait analiz sonuçlarını görüntüleme.
- Önceki analizlerini kronolojik olarak takip etme.

Kullanıcı rolleri Supabase üzerindeki `doctors` ve `patients` tablolarıyla yönetilmektedir.

### 05 · 📈 Patient Timeline & Comparison

- 11 haneli T.C. Kimlik Numarası doğrulaması.
- Hasta kayıtlarının kimlik numarası üzerinden ilişkilendirilmesi.
- Kronolojik analiz geçmişi (Timeline).
- Aynı hastaya ait farklı tarihlerdeki MR görüntülerinin incelenmesi.
- İki farklı tarihe ait MR ve Grad-CAM çıktılarının yan yana karşılaştırılması.

### 06 · 📑 PDF Reporting

- Analiz sonuçlarının raporlanması.
- MR ve Grad-CAM görsellerinin rapora eklenmesi.
- HTML tabanlı içeriklerin PDF formatına dönüştürülmesi.
- `html2pdf.js` ile PDF çıktısı oluşturulması.

---

## 🏗️ Sistem Mimarisi

```mermaid
flowchart TD
    A["🧠 MR Görüntüsü"] --> B["Görüntü Doğrulama"]
    B --> C["Görüntü Ön İşleme"]
    C --> D["ResNet18 Modeli"]
    D --> E["Sınıflandırma Sonucu"]
    D --> F["Grad-CAM"]
    F --> G["Isı Haritası"]
    E --> H["FastAPI Backend"]
    G --> H
    H --> I["Supabase"]
    H --> J["Web Arayüzü"]
    I --> K["Hasta Geçmişi"]
    J --> L["Analiz Sonuçları"]
    J --> M["MR Karşılaştırma"]
    J --> N["PDF Raporlama"]
```

### Teknolojik Mimari

| Katman | Teknoloji |
|---|---|
| Deep Learning | PyTorch, Torchvision |
| Model | ResNet18 |
| Image Processing | OpenCV, NumPy |
| Explainable AI | Grad-CAM |
| Backend | FastAPI, Uvicorn |
| Frontend | HTML5, CSS3, JavaScript |
| Visualization | Matplotlib |
| Database | Supabase |
| PDF Generation | html2pdf.js |
| Evaluation | Scikit-learn |

---

## 📊 Model Performansı

Model, 7. hafta kapsamında 720 test görüntüsü üzerinden değerlendirilmiştir.

<p align="center">
  <img src="https://img.shields.io/badge/Accuracy-92.64%25-2E9D65?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Inference%20Time-28.25%20ms-3478C8?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Grad--CAM%20Focus-60.17%25-8855CC?style=for-the-badge" />
</p>

| Metrik | Sonuç |
|---|---:|
| Test Görüntüsü | 720 |
| Genel Doğruluk (Accuracy) | **%92,64** |
| Ortalama Çıkarım Süresi | **28,25 ms** |
| Grad-CAM Merkez Beyin Dokusu Odak Tutarlılığı | **%60,17** |

### Kullanılan Değerlendirme Metrikleri

- **Accuracy:** Genel sınıflandırma doğruluğu.
- **Precision:** Pozitif tahminlerin doğruluğu.
- **Recall:** Gerçek pozitif örneklerin tespit oranı.
- **F1-Score:** Precision ve Recall arasındaki harmonik ortalama.
- **Confusion Matrix:** Sınıflandırma hatalarının dağılımı.

📁 Performans grafikleri `docs/sunum_grafikleri/` klasöründe bulunmaktadır. Grafikler 300 DPI çözünürlükte hazırlanmıştır.

> Not: Grad-CAM odak tutarlılığı, proje kapsamında kullanılan merkez beyin dokusu odak ölçümüne ait deneysel bir değerdir; klinik doğruluk veya tanısal güvenilirlik göstergesi değildir.

---

## 🛠️ Kullanılan Teknolojiler

<p align="center">
  <img src="https://skillicons.dev/icons?i=python,pytorch,opencv,fastapi,html,css,js" />
</p>

| Teknoloji | Kullanım Alanı |
|---|---|
| Python | Ana programlama dili |
| PyTorch | Derin öğrenme ve model eğitimi |
| Torchvision | ResNet18 ve görüntü dönüşümleri |
| OpenCV | Görüntü işleme |
| NumPy | Sayısal işlemler |
| Scikit-learn | Model değerlendirme |
| FastAPI | Backend API |
| Supabase | Veritabanı ve kayıt yönetimi |
| Matplotlib | Grafik ve görselleştirme |
| html2pdf.js | PDF raporlama |

### 📚 Veri Seti

**Brain Tumor MRI Dataset**

- Kaynak: Masoud Nickparvar
- Platform: Kaggle
- Görüntü sayısı: Yaklaşık 7.200
- Sınıf sayısı: 4

---

## 📂 Proje Dosya Yapısı

```text
N3uro/
│
├── backend/
│   ├── main.py
│   ├── xai.py
│   ├── model.pth
│   ├── prepare_week9.py
│   ├── test_week7.py
│   └── test_week8.py
│
├── fronted/
│   ├── login.html
│   ├── index.html
│   ├── timeline.html
│   ├── css/
│   └── js/
│
├── docs/
│   └── sunum_grafikleri/
│
├── notebooks/
│   └── Model eğitim ve veri analizi çalışmaları
│
├── demo_samples/
│   └── Sunum örnekleri
│
├── requirements.txt
└── .gitignore
```

---

## ⚙️ Kurulum ve Çalıştırma

### Gereksinimler

- Python 3.10 veya uyumlu sürüm
- Git
- Supabase hesabı
- Gerekli Python paketleri
- `model.pth` model ağırlıkları

### 1. Repository'yi Klonlayın

```bash
git clone https://github.com/ranaozgul/Beyin-MR-Goruntulerinden-Tumor-Turlerinin-Siniflandirilmasi.git

cd Beyin-MR-Goruntulerinden-Tumor-Turlerinin-Siniflandirilmasi
```

### 2. Sanal Ortam Oluşturun

**Windows**

```bash
python -m venv .venv
.venv\Scripts\activate
```

**Linux / macOS**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Bağımlılıkları Yükleyin

```bash
pip install -r requirements.txt
```

### 4. Backend'i Başlatın

Proje kök dizininde:

```bash
python backend/main.py
```

Alternatif:

```bash
cd backend
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

API dokümantasyonu:

- Swagger: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

### 5. Frontend'i Başlatın

Proje kök dizininde:

```bash
python -m http.server 5500 --directory fronted
```

Frontend:

```text
http://127.0.0.1:5500
```

### 6. Demo Hesapları

| Rol | Kullanıcı | Şifre |
|---|---|---|
| 👨‍⚕️ Yetkili Hekim | `dr.rana` | `1234` |
| 🧑 Hasta | `11111111110` | `123456` |

**Uyarı:** Demo hesapları yalnızca yerel sunum ve test ortamı içindir. Gerçek kullanıcı hesaplarında kullanılmamalıdır.

---

## 🔮 Gelecek Geliştirmeler

N3uro projesinin ilerleyen aşamalarında:

- 🧬 DICOM formatında tıbbi görüntü desteği.
- 🧠 3D NIfTI görüntüleri ve kesit analizi.
- 🔬 CNN ve Vision Transformer (ViT) mimarilerinin karşılaştırılması.
- 🏥 Hastane PACS sistemleriyle entegrasyon.
- 📊 Farklı veri setlerinde genelleme performansı analizi.
- 🔥 Farklı XAI yöntemlerinin karşılaştırılması.

---

## 👥 N3uro Team

| Takım Üyesi | Sorumluluk |
|---|---|
| **Rana ÖZGÜL** | Backend mimarisi, FastAPI, veritabanı entegrasyonu, API geliştirme ve raporlama |
| **Firdevs KARA** | Veri seti analizi, görüntü ön işleme, veri artırma, CNN model eğitimi ve Grad-CAM |
| **Esma AÇARLAR** | Frontend tasarımı, API-arayüz entegrasyonu ve sistem entegrasyonu |

<p align="center">
  **Fırat Üniversitesi**
  <br/>
  Bilgisayar Mühendisliği Bölümü
  <br/>
  Akademik Tasarım Dersi Projesi
</p>

---

## ⚠️ Akademik ve Tıbbi Kullanım Uyarısı

N3uro, eğitim ve araştırma amacıyla geliştirilmiş akademik bir projedir. Klinik olarak doğrulanmış bir tıbbi cihaz değildir.

Sistem sonuçları deneysel niteliktedir ve doktor değerlendirmesinin, tıbbi teşhisin veya profesyonel sağlık hizmetlerinin yerine kullanılamaz. Grad-CAM görselleri modelin dikkat bölgelerini gösterir; tek başına tümörün varlığını, konumunu veya türünü kesin olarak kanıtlamaz.

## 📄 Lisans ve Veri Kullanımı

Projede kullanılan veri setinin lisans ve kullanım koşulları, veri kaynağının belirlediği şartlara tabidir. Yazılımın açık kaynak dağıtımı için uygun lisans ayrıca belirtilmelidir.

---

<p align="center">
  **🧠 N3uro — Making AI Decisions More Explainable.**
  <br/>
  Made with 💜 by N3uro Team
</p>
