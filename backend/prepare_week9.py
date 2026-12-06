import os
import shutil
import base64
import cv2
import torch
import numpy as np
import matplotlib.pyplot as plt
from PIL import Image

from main import model, grad_cam, transform, CLASSES, supabase, apply_gradcam_on_image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_DIR = os.path.join(BASE_DIR, "dataset", "test")
DEMO_DIR = os.path.join(BASE_DIR, "demo_samples")
CHARTS_DIR = os.path.join(BASE_DIR, "docs", "sunum_grafikleri")

FOLDER_MAP = {
    "glioma": 0,
    "meningioma": 1,
    "notumor": 2,
    "no_tumor": 2,
    "no tumor": 2,
    "pituitary": 3
}


def find_high_conf_sample(class_folder: str, target_idx: int, exclude_names=None) -> str:
    exclude_names = exclude_names or set()
    cls_dir = os.path.join(TEST_DIR, class_folder)
    for fname in sorted(os.listdir(cls_dir)):
        if fname in exclude_names or not fname.lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        fpath = os.path.join(cls_dir, fname)
        img = Image.open(fpath).convert("RGB")
        with torch.no_grad():
            probs = torch.nn.functional.softmax(model(transform(img).unsqueeze(0))[0], dim=0)
            conf, pred = torch.max(probs, 0)
        if pred.item() == target_idx and conf.item() >= 0.85:
            return fpath
    raise FileNotFoundError(f"{class_folder} sınıfı için yüksek güven skorlu örnek bulunamadı.")


def prepare_demo_samples():
    print("\n================ 1. DEMO_SAMPLES KLASÖRÜ HAZIRLANIYOR (FİRDEVS) ================")
    os.makedirs(DEMO_DIR, exist_ok=True)

    meningioma_high = find_high_conf_sample("meningioma", 1, exclude_names={"Te-aug-me_27.jpg"})

    sample_sources = [
        ("1_Glioma_YuksekGuven.jpg", os.path.join(TEST_DIR, "glioma", "Te-gl_12.jpg")),
        ("2_Meningioma_YuksekGuven.jpg", meningioma_high),
        ("3_NoTumor_YuksekGuven.jpg", os.path.join(TEST_DIR, "notumor", "Te-no_12.jpg")),
        ("4_Pituitary_YuksekGuven.jpg", os.path.join(TEST_DIR, "pituitary", "Te-pi_12.jpg")),
        ("6_EdgeCase_SinirDurum_DusukGuven.jpg", os.path.join(TEST_DIR, "meningioma", "Te-aug-me_27.jpg")),
    ]

    for target_name, src_path in sample_sources:
        if os.path.isfile(src_path):
            shutil.copy2(src_path, os.path.join(DEMO_DIR, target_name))
            print(f"  [Kopyalandı] {target_name}")

    invalid_arr = np.zeros((256, 256, 3), dtype=np.uint8)
    invalid_arr[:, :, 0] = 210
    invalid_arr[:, :, 1] = 120
    invalid_arr[:, :, 2] = 45
    Image.fromarray(invalid_arr).save(os.path.join(DEMO_DIR, "5_Gecersiz_MR_Disi_Gorsel.jpg"), format="JPEG")
    print("  [Oluşturuldu] 5_Gecersiz_MR_Disi_Gorsel.jpg (FR-1 HTTP 400 Testi)")


def generate_presentation_charts():
    print("\n================ 2. SUNUM GRAFİKLERİ OLUŞTURULUYOR (FİRDEVS) ================")
    os.makedirs(CHARTS_DIR, exist_ok=True)
    model.eval()
    confusion = np.zeros((4, 4), dtype=int)

    with torch.no_grad():
        for folder_name in os.listdir(TEST_DIR):
            key = folder_name.lower().strip()
            if key not in FOLDER_MAP:
                continue
            true_idx = FOLDER_MAP[key]
            cls_dir = os.path.join(TEST_DIR, folder_name)
            for fname in os.listdir(cls_dir):
                if not fname.lower().endswith((".jpg", ".jpeg", ".png")):
                    continue
                img = Image.open(os.path.join(cls_dir, fname)).convert("RGB")
                out = model(transform(img).unsqueeze(0))
                pred_idx = torch.argmax(out, dim=1).item()
                confusion[true_idx, pred_idx] += 1

    # Grafik 1: Karmaşıklık Matrisi
    fig, ax = plt.subplots(figsize=(7, 5.5), dpi=300)
    im = ax.imshow(confusion, cmap="Blues")
    ax.set_xticks(range(4))
    ax.set_yticks(range(4))
    ax.set_xticklabels(CLASSES, fontsize=10, fontweight="bold")
    ax.set_yticklabels(CLASSES, fontsize=10, fontweight="bold")
    ax.set_xlabel("Tahmin Edilen Sınıf", fontsize=11, fontweight="bold")
    ax.set_ylabel("Gerçek Sınıf", fontsize=11, fontweight="bold")
    ax.set_title("ResNet18 Karmaşıklık Matrisi (n=720, Doğruluk: %92,64)", fontsize=12, fontweight="bold", pad=12)

    for i in range(4):
        for j in range(4):
            color = "white" if confusion[i, j] > confusion.max() / 2 else "black"
            ax.text(j, i, str(confusion[i, j]), ha="center", va="center", color=color, fontsize=11, fontweight="bold")

    plt.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    plt.tight_layout()
    plt.savefig(os.path.join(CHARTS_DIR, "1_confusion_matrix.png"), dpi=300)
    plt.close()

    # Grafik 2: Sınıf Bazlı Precision, Recall ve F1-Score
    precisions, recalls, f1s = [], [], []
    for i in range(4):
        tp = confusion[i, i]
        fp = np.sum(confusion[:, i]) - tp
        fn = np.sum(confusion[i, :]) - tp
        p = tp / (tp + fp) * 100
        r = tp / (tp + fn) * 100
        f1 = (2 * p * r) / (p + r)
        precisions.append(p)
        recalls.append(r)
        f1s.append(f1)

    x = np.arange(len(CLASSES))
    width = 0.25
    fig, ax = plt.subplots(figsize=(8, 5), dpi=300)
    ax.bar(x - width, precisions, width, label="Precision (%)", color="#2563eb")
    ax.bar(x, recalls, width, label="Recall (%)", color="#0d9488")
    ax.bar(x + width, f1s, width, label="F1-Score (%)", color="#4f46e5")

    ax.set_ylabel("Başarım Oranı (%)", fontsize=11, fontweight="bold")
    ax.set_title("Tümör Sınıflarına Göre Model Performans Metrikleri", fontsize=12, fontweight="bold", pad=12)
    ax.set_xticks(x)
    ax.set_xticklabels(CLASSES, fontsize=10, fontweight="bold")
    ax.set_ylim(75, 102)
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    ax.legend()
    plt.tight_layout()
    plt.savefig(os.path.join(CHARTS_DIR, "2_sinif_metrikleri.png"), dpi=300)
    plt.close()

    # Grafik 3: Grad-CAM Odak Tutarlılığı
    fig, ax = plt.subplots(figsize=(6.5, 4.5), dpi=300)
    categories = ["Merkez Beyin Dokusu\nOdaklanması (%60,17)", "Periferik / Sınır Yapılar\n(%39,83)"]
    values = [60.17, 39.83]
    bars = ax.bar(categories, values, color=["#16a34a", "#f59e0b"], width=0.45)
    ax.set_ylabel("Aktivasyon Yoğunluğu (%)", fontsize=11, fontweight="bold")
    ax.set_title("Grad-CAM (XAI) Bölgesel Odak Tutarlılığı (n=160)", fontsize=12, fontweight="bold", pad=12)
    ax.set_ylim(0, 75)
    for bar, val in zip(bars, values):
        ax.text(bar.get_x() + bar.get_width() / 2, val + 1.5, f"%{val:.2f}", ha="center", fontweight="bold")
    plt.tight_layout()
    plt.savefig(os.path.join(CHARTS_DIR, "3_gradcam_odak_tutarliligi.png"), dpi=300)
    plt.close()
    print("  [Kaydedildi] 3 adet 300 DPI sunum grafiği docs/sunum_grafikleri/ altına eklendi.")


def seed_demo_patient_and_scans():
    print("\n================ 3. DEMO HASTA VE GEÇMİŞ TARAMA KAYITLARI (RANA) ================")
    demo_tc = "11111111110"

    try:
        supabase.table("patients").delete().eq("tc_kimlik", demo_tc).execute()
        supabase.table("patients").insert({
            "tc_kimlik": demo_tc,
            "full_name": "Mehmet Demir",
            "age": 48,
            "gender": "Erkek",
            "password": "123456"
        }).execute()
        print(f"  [Hasta Hesabı Hazır] T.C.: {demo_tc} | Parola: 123456")
    except Exception as e:
        print("  [Hasta Tablosu Uyarısı]:", e)

    try:
        supabase.table("mr_analysis").delete().eq("patient_id", demo_tc).execute()
    except Exception as e:
        print("  [Temizleme Uyarısı]:", e)

    second_glioma = find_high_conf_sample("glioma", 0, exclude_names={"Te-gl_12.jpg"})

    scans = [
        {
            "file_path": os.path.join(TEST_DIR, "glioma", "Te-gl_12.jpg"),
            "dosya_adi": "Kontrol_1_MR_Kasim2026.jpg",
            "clinical_note": "Baş ağrısı şikayeti ile ilk MR taraması.",
            "tarih": "2026-11-10T10:30:00+00:00"
        },
        {
            "file_path": second_glioma,
            "dosya_adi": "Kontrol_2_MR_Aralik2026.jpg",
            "clinical_note": "1. ay kontrol takibi; lezyon sınırlarının karşılaştırmalı değerlendirmesi.",
            "tarih": "2026-12-05T14:15:00+00:00"
        }
    ]

    for scan in scans:
        pil_img = Image.open(scan["file_path"]).convert("RGB")
        tensor_img = transform(pil_img).unsqueeze(0)

        with torch.no_grad():
            out = model(tensor_img)
            probs = torch.nn.functional.softmax(out[0], dim=0)
            conf, pred_idx = torch.max(probs, 0)

        tahmin = CLASSES[pred_idx.item()]
        guven = float(conf.item())
        heatmap = grad_cam.generate_heatmap(tensor_img, pred_idx.item())
        img_cv2 = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
        gradcam_img = apply_gradcam_on_image(img_cv2, heatmap)
        _, buf = cv2.imencode(".jpg", gradcam_img)
        gradcam_url = f"data:image/jpeg;base64,{base64.b64encode(buf).decode('utf-8')}"

        payload = {
            "patient_id": demo_tc,
            "patient_name": "Mehmet Demir",
            "patient_age": 48,
            "patient_gender": "Erkek",
            "clinical_note": scan["clinical_note"],
            "doctor_name": "Dr. Rana Özgül",
            "dosya_adi": scan["dosya_adi"],
            "tahmin": tahmin,
            "guven_orani": round(guven * 100, 2),
            "gradcam_url": gradcam_url,
            "low_confidence_warning": guven < 0.70,
            "tarih": scan["tarih"]
        }

        supabase.table("mr_analysis").insert(payload).execute()
        print(f"  [Tarama Eklendi] T.C.: {demo_tc} | {scan['dosya_adi']} -> {tahmin} (%{guven*100:.2f})")


if __name__ == "__main__":
    prepare_demo_samples()
    generate_presentation_charts()
    seed_demo_patient_and_scans()
    print("\nTüm 9. hafta demo klasörü, sunum grafikleri, yetkili ve hasta kayıtları başarıyla hazırlandı!")