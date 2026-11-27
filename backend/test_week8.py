import os
import io
from fastapi.testclient import TestClient
from main import app, build_comparative_summary

client = TestClient(app)
TEST_DIR = r"C:\Users\rnanz\OneDrive\Masaüstü\N3uro_Beyin_MR_Projesi\dataset\test"


def run_week8_tests():
    print("\n================ 1. HASTA PROTOKOL NO ZORUNLULUK TESTİ ================")
    glioma_img = os.path.join(TEST_DIR, "glioma", "Te-gl_12.jpg")
    with open(glioma_img, "rb") as f:
        res_missing = client.post(
            "/predict",
            data={"patient_id": "   "},
            files={"file": ("Te-gl_12.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    print(f"[Boş patient_id] Status: {res_missing.status_code} | Detay: {res_missing.json().get('detail')}")
    assert res_missing.status_code == 400

    print("\n================ 2. %70 DÜŞÜK GÜVEN EŞİĞİ (EDGE-CASE) TESTİ ================")
    # Yüksek güven skorlu vaka (Glioma ~%100 -> low_confidence_warning: False)
    with open(glioma_img, "rb") as f:
        res_high = client.post(
            "/predict",
            data={
                "patient_id": "PT-2026-081",
                "patient_name": "Ahmet Yılmaz",
                "patient_age": "45",
                "patient_gender": "Erkek",
                "clinical_note": "İlk kontrol MR taraması"
            },
            files={"file": ("Te-gl_12.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    d_high = res_high.json()
    print(f"[Yüksek Güven] Sınıf: {d_high['tahmin']} | Güven: %{d_high['guven_orani']*100:.2f} | Uyarı: {d_high['low_confidence_warning']}")
    assert d_high["low_confidence_warning"] is False

    # Sınır durum vakası (Meningioma ~%63.31 -> low_confidence_warning: True)
    edge_img = os.path.join(TEST_DIR, "meningioma", "Te-aug-me_27.jpg")
    with open(edge_img, "rb") as f:
        res_low = client.post(
            "/predict",
            data={
                "patient_id": "PT-2026-081",
                "patient_name": "Ahmet Yılmaz",
                "patient_age": "45",
                "patient_gender": "Erkek",
                "clinical_note": "2. ay takip MR kesiti"
            },
            files={"file": ("Te-aug-me_27.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    d_low = res_low.json()
    print(f"[Sınır Durum <70%] Sınıf: {d_low['tahmin']} | Güven: %{d_low['guven_orani']*100:.2f} | Uyarı: {d_low['low_confidence_warning']}")
    assert d_low["low_confidence_warning"] is True

    print("\n================ 3. HASTA BAZLI /history/{patient_id} & KARŞILAŞTIRMA ================")
    hist_res = client.get("/history/PT-2026-081")
    records = hist_res.json()
    print(f"[GET /history/PT-2026-081] Kayıt Sayısı: {len(records)} | Kalıcı Grad-CAM URL Mevcut: {bool(records[0].get('gradcam_url'))}")
    assert len(records) >= 2
    assert all(r["patient_id"] == "PT-2026-081" for r in records)

    # İki tarihli tarama karşılaştırma özeti
    comp = build_comparative_summary(records[1], records[0])
    print(f"[Karşılaştırma Özeti] {comp['ozet_metni']}")


if __name__ == "__main__":
    run_week8_tests()