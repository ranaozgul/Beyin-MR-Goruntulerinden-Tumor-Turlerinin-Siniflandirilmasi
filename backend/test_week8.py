import os
import io
from fastapi.testclient import TestClient
from main import app, build_comparative_summary

client = TestClient(app)
TEST_DIR = r"C:\Users\rnanz\OneDrive\Masaüstü\N3uro_Beyin_MR_Projesi\dataset\test"


def run_week8_tests():
    print("\n================ 1. T.C. KİMLİK NO DOĞRULAMA TESTİ ================")
    glioma_img = os.path.join(TEST_DIR, "glioma", "Te-gl_12.jpg")
    with open(glioma_img, "rb") as f:
        res_invalid = client.post(
            "/predict",
            data={"patient_id": "12345"},  # 11 haneden kısa -> HTTP 400 beklenir
            files={"file": ("Te-gl_12.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    print(f"[Eksik Haneli T.C.] Status: {res_invalid.status_code} | Detay: {res_invalid.json().get('detail')}")
    assert res_invalid.status_code == 400

    print("\n================ 2. %70 DÜŞÜK GÜVEN & OPSİYONEL KLİNİK NOT TESTİ ================")
    test_tc = "12345678901"

    # 1. Tarama: clinical_note gönderilmeden (opsiyonel test)
    with open(glioma_img, "rb") as f:
        res_high = client.post(
            "/predict",
            data={
                "patient_id": test_tc,
                "patient_name": "Ahmet Yılmaz",
                "patient_age": "45",
                "patient_gender": "Erkek"
            },
            files={"file": ("Te-gl_12.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    d_high = res_high.json()
    print(f"[1. Tarama - Not Opsiyonel] T.C.: {d_high['patient_id']} | Sınıf: {d_high['tahmin']} | Uyarı: {d_high['low_confidence_warning']}")
    assert res_high.status_code == 200
    assert d_high["low_confidence_warning"] is False

    # 2. Tarama: clinical_note dolu ve <%70 güven skoru
    edge_img = os.path.join(TEST_DIR, "meningioma", "Te-aug-me_27.jpg")
    with open(edge_img, "rb") as f:
        res_low = client.post(
            "/predict",
            data={
                "patient_id": test_tc,
                "patient_name": "Ahmet Yılmaz",
                "patient_age": "45",
                "patient_gender": "Erkek",
                "clinical_note": "2. ay takip MR kesiti"
            },
            files={"file": ("Te-aug-me_27.jpg", io.BytesIO(f.read()), "image/jpeg")}
        )
    d_low = res_low.json()
    print(f"[2. Tarama - Sınır Durum] T.C.: {d_low['patient_id']} | Sınıf: {d_low['tahmin']} | Güven: %{d_low['guven_orani']*100:.2f} | Uyarı: {d_low['low_confidence_warning']}")
    assert d_low["low_confidence_warning"] is True

    print("\n================ 3. T.C. BAZLI /history/{patient_id} & KARŞILAŞTIRMA ================")
    hist_res = client.get(f"/history/{test_tc}")
    records = hist_res.json()
    print(f"[GET /history/{test_tc}] Kayıt Sayısı: {len(records)} | 1. Kayıt Notu: {records[-1].get('clinical_note')}")
    assert len(records) >= 2

    comp = build_comparative_summary(records[1], records[0])
    print(f"[Karşılaştırma Özeti] {comp['ozet_metni']}")


if __name__ == "__main__":
    run_week8_tests()