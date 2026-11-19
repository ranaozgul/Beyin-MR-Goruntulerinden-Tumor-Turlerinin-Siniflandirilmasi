import os
import io
import time
import numpy as np
import torch
from PIL import Image
from fastapi.testclient import TestClient

from main import app, model, transform, CLASSES

client = TestClient(app)


def create_dummy_image_bytes(color_mode="RGB", size=(224, 224), pattern="color"):
    """Test senaryoları için sentetik görsel üretir."""
    if pattern == "color":
        # Renkli fotoğraf simülasyonu (Beyin MR olmayan girdi - HTTP 400 beklenir)
        arr = np.zeros((size[1], size[0], 3), dtype=np.uint8)
        arr[:, :, 0] = 220  # Yüksek kırmızı kanal
        arr[:, :, 2] = 40   # Düşük mavi kanal
    elif pattern == "blank":
        # Düşük kontrastlı boş/bozuk görsel (HTTP 400 beklenir)
        arr = np.full((size[1], size[0], 3), 128, dtype=np.uint8)
    else:
        # Gri tonlamalı yüksek kontrastlı MR simülasyonu
        gray = np.random.randint(0, 255, (size[1], size[0]), dtype=np.uint8)
        arr = np.stack([gray, gray, gray], axis=-1)

    img = Image.fromarray(arr, mode=color_mode)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)
    return buf


def run_api_and_validation_tests():
    print("\n================ 1. FR-1 & HTTP 400 FİLTRE TESTLERİ ================")

    # Test 1: Renkli (MR olmayan) görsel -> HTTP 400 beklenir
    color_buf = create_dummy_image_bytes(pattern="color")
    res_color = client.post("/predict", files={"file": ("manzara.jpg", color_buf, "image/jpeg")})
    print(f"[TEST-1 Renkli Görsel] Status: {res_color.status_code} | Mesaj: {res_color.json().get('detail')}")
    assert res_color.status_code == 400, "Renkli görsel HTTP 400 döndürmeliydi!"

    # Test 2: Boş/düşük kontrastlı görsel -> HTTP 400 beklenir
    blank_buf = create_dummy_image_bytes(pattern="blank")
    res_blank = client.post("/predict", files={"file": ("bos.jpg", blank_buf, "image/jpeg")})
    print(f"[TEST-2 Düşük Kontrast] Status: {res_blank.status_code} | Mesaj: {res_blank.json().get('detail')}")
    assert res_blank.status_code == 400, "Düşük kontrastlı görsel HTTP 400 döndürmeliydi!"

    # Test 3: Geçersiz dosya uzantısı (.txt) -> HTTP 400 beklenir
    res_ext = client.post("/predict", files={"file": ("rapor.txt", io.BytesIO(b"test"), "text/plain")})
    print(f"[TEST-3 Geçersiz Uzantı] Status: {res_ext.status_code} | Mesaj: {res_ext.json().get('detail')}")
    assert res_ext.status_code == 400, "Geçersiz uzantı HTTP 400 döndürmeliydi!"

    print("\n================ 2. NFR-1 YANIT SÜRESİ & ARDIŞIK İSTEK TESTİ ================")
    res_history = client.get("/history")
    print(f"[GET /history] Status: {res_history.status_code} | Kayıt Sayısı: {len(res_history.json())}")


def evaluate_model_metrics(test_dir):
    """
    NFR-2: Ayrılmış test veri kümesi üzerinde sınıf bazlı Accuracy, Precision, Recall ve F1-Score hesaplar.
    """
    print("\n================ 3. NFR-2 MODEL BAŞARIM METRİKLERİ ================")
    if not os.path.isdir(test_dir):
        print(f"Test veri seti klasörü bulunamadı ({test_dir}).")
        print("Kaggle Brain Tumor MRI Dataset 'Testing' klasör yolunu TEST_DIR değişkenine yazarak metrikleri hesaplayabilirsiniz.")
        return

    model.eval()
    num_classes = len(CLASSES)
    confusion = np.zeros((num_classes, num_classes), dtype=int)
    latencies = []

    folder_map = {
        "glioma": 0,
        "meningioma": 1,
        "notumor": 2,
        "no tumor": 2,
        "pituitary": 3
    }

    with torch.no_grad():
        for folder_name in os.listdir(test_dir):
            key = folder_name.lower().strip()
            if key not in folder_map:
                continue
            true_idx = folder_map[key]
            class_path = os.path.join(test_dir, folder_name)

            for fname in os.listdir(class_path):
                if not fname.lower().endswith((".jpg", ".jpeg", ".png")):
                    continue
                img_path = os.path.join(class_path, fname)
                img = Image.open(img_path).convert("RGB")
                tensor_img = transform(img).unsqueeze(0)

                t0 = time.perf_counter()
                out = model(tensor_img)
                pred_idx = torch.argmax(out, dim=1).item()
                latencies.append((time.perf_counter() - t0) * 1000)

                confusion[true_idx, pred_idx] += 1

    total = np.sum(confusion)
    if total == 0:
        print("Test klasöründe uygun görsel bulunamadı.")
        return

    accuracy = np.trace(confusion) / total * 100
    print(f"Toplam Test Görseli: {total}")
    print(f"Genel Doğruluk (Accuracy): %{accuracy:.2f}")
    print(f"Ortalama Model Çıkarım Süresi (NFR-1): {np.mean(latencies):.2f} ms\n")

    print(f"{'Sınıf':<15} {'Precision':<12} {'Recall':<12} {'F1-Score':<12}")
    print("-" * 52)
    for i, cls_name in enumerate(CLASSES):
        tp = confusion[i, i]
        fp = np.sum(confusion[:, i]) - tp
        fn = np.sum(confusion[i, :]) - tp

        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

        print(f"{cls_name:<15} %{precision*100:<11.2f} %{recall*100:<11.2f} %{f1*100:<11.2f}")


if __name__ == "__main__":
    run_api_and_validation_tests()

    TEST_DATASET_PATH = r"C:\Users\rnanz\OneDrive\Masaüstü\N3uro_Beyin_MR_Projesi\dataset\test"
    evaluate_model_metrics(TEST_DATASET_PATH)