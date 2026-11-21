import os
import io
import time
import cv2
import torch
import numpy as np
from PIL import Image
from fastapi.testclient import TestClient

from main import app, model, grad_cam, transform, CLASSES

client = TestClient(app)
TEST_DIR = r"C:\Users\rnanz\OneDrive\Masaüstü\N3uro_Beyin_MR_Projesi\dataset\test"
OUTPUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "week7_xai_samples")

FOLDER_MAP = {
    "glioma": 0,
    "meningioma": 1,
    "notumor": 2,
    "no_tumor": 2,
    "no tumor": 2,
    "pituitary": 3
}


def get_sample_per_class(test_dir):
    samples = {}
    for folder_name in os.listdir(test_dir):
        key = folder_name.lower().strip()
        if key not in FOLDER_MAP:
            continue
        cls_idx = FOLDER_MAP[key]
        cls_dir = os.path.join(test_dir, folder_name)
        for fname in sorted(os.listdir(cls_dir)):
            if fname.lower().endswith((".jpg", ".jpeg", ".png")):
                samples[CLASSES[cls_idx]] = (fname, os.path.join(cls_dir, fname))
                break
    return samples


def test_consecutive_requests_and_supabase():
    print("\n================ 1. ARDIŞIK İSTEK & SUPABASE BÜTÜNLÜK TESTİ ================")
    samples = get_sample_per_class(TEST_DIR)
    sent_files = []
    response_times = []

    for expected_cls, (fname, fpath) in samples.items():
        with open(fpath, "rb") as f:
            img_bytes = f.read()

        t0 = time.perf_counter()
        res = client.post("/predict", files={"file": (fname, io.BytesIO(img_bytes), "image/jpeg")})
        elapsed_ms = (time.perf_counter() - t0) * 1000
        response_times.append(elapsed_ms)

        assert res.status_code == 200, f"{fname} için HTTP 200 bekleniyordu, {res.status_code} döndü."
        data = res.json()
        assert data.get("gradcam_url", "").startswith("data:image/jpeg;base64,")

        sent_files.append(fname)
        print(
            f"[POST /predict] Dosya: {fname:<18} | Gerçek: {expected_cls:<10} | "
            f"Tahmin: {data['tahmin']:<10} | Güven: %{data['guven_orani']*100:.2f} | "
            f"Uçtan Uca Süre: {elapsed_ms:.2f} ms"
        )

    print(f"\nOrtalama Uçtan Uca API Yanıt Süresi (4 Ardışık İstek): {np.mean(response_times):.2f} ms")

    hist_res = client.get("/history")
    assert hist_res.status_code == 200
    history_data = hist_res.json()

    if isinstance(history_data, list):
        recent_filenames = [item.get("dosya_adi") for item in history_data[:len(sent_files)]]
        matched = sum(1 for f in sent_files if f in recent_filenames)
        print(f"[GET /history] Toplam Kayıt: {len(history_data)} | Son Ardışık Kayıt Doğrulaması: {matched}/{len(sent_files)}")
    else:
        print(f"[GET /history] Veritabanı bağlantı uyarısı: {history_data}")


def analyze_gradcam_consistency_and_edge_cases(max_per_class=40):
    print("\n================ 2. GRAD-CAM ODAK TUTARLILIĞI & EDGE-CASE ANALİZİ ================")
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    model.eval()

    correct_center_ratios = []
    misclassified_cases = []

    for folder_name in os.listdir(TEST_DIR):
        key = folder_name.lower().strip()
        if key not in FOLDER_MAP:
            continue
        true_idx = FOLDER_MAP[key]
        cls_dir = os.path.join(TEST_DIR, folder_name)
        files = [f for f in sorted(os.listdir(cls_dir)) if f.lower().endswith((".jpg", ".jpeg", ".png"))][:max_per_class]

        for fname in files:
            fpath = os.path.join(cls_dir, fname)
            pil_img = Image.open(fpath).convert("RGB")
            tensor_img = transform(pil_img).unsqueeze(0)

            with torch.no_grad():
                outputs = model(tensor_img)
                probs = torch.nn.functional.softmax(outputs[0], dim=0)
                conf, pred_idx = torch.max(probs, 0)

            heatmap = grad_cam.generate_heatmap(tensor_img, pred_idx.item())
            h, w = heatmap.shape
            center_region = heatmap[int(h * 0.2):int(h * 0.8), int(w * 0.2):int(w * 0.8)]
            total_act = float(np.sum(heatmap)) + 1e-8
            center_ratio = float(np.sum(center_region)) / total_act

            if pred_idx.item() == true_idx:
                correct_center_ratios.append(center_ratio)
            else:
                misclassified_cases.append({
                    "dosya": fname,
                    "gercek": CLASSES[true_idx],
                    "tahmin": CLASSES[pred_idx.item()],
                    "guven": float(conf.item()) * 100,
                    "merkez_odak_orani": center_ratio * 100,
                    "fpath": fpath,
                    "true_idx": true_idx,
                    "pred_idx": pred_idx.item()
                })

    print(f"İncelenen Örnek Sayısı: {len(correct_center_ratios) + len(misclassified_cases)}")
    print(f"Doğru Tahminlerde Merkez Beyin Dokusu Odak Oranı: %{np.mean(correct_center_ratios)*100:.2f}")
    print(f"Tespit Edilen Sınır Durum (Edge-Case / Yanlış Tahmin) Sayısı: {len(misclassified_cases)}")

    for case in misclassified_cases[:3]:
        print(
            f"  -> Edge-Case: {case['dosya']} | Gerçek: {case['gercek']} -> "
            f"Tahmin: {case['tahmin']} (%{case['guven']:.1f}) | Merkez Odak: %{case['merkez_odak_orani']:.1f}"
        )


if __name__ == "__main__":
    test_consecutive_requests_and_supabase()
    analyze_gradcam_consistency_and_edge_cases()